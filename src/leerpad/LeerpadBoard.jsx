import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "../auth/context";
import { useI18n } from "../i18n/context";
import { InternalLinkContext, lessonIdFromHref } from "../components/internalLinks";
import { navigate } from "../hooks/useRoute";
import { pathFor } from "../routes";
import { track } from "../lib/activity";
import CopyLinkButton from "../components/CopyLinkButton";
import RichEditor from "../editor/RichEditor";
import SaveStatus from "./SaveStatus";
import { useAutosave } from "./useAutosave";
import Board, { AddCardForm } from "./Board";
import FeedbackButton from "../feedback/FeedbackButton";
import CardPractise from "../flashcards/CardPractise";
import * as api from "./api";
import { planByLevel } from "./byLevel";
import ListHeading from "../flashcards/ListHeading";
import StepStatus, { StatusLegend, StepImportant } from "./StepStatus";
import { BoardFilters, CardBody, Chips, Dialog, LinkList, LinksEditor, MetaItem } from "./shared";
import { ICONS, Plus, Star } from "../icons";
import { LEVELS, lessonFilterFields, linkCount, matchesFilter, stepContent } from "./util";
import { hasEnglishLesson } from "./LessonExplanation";
import LessonContent from "./LessonContent";
import { PlanLocked, usePlan } from "../auth/plan";

/**
 * One student's leerpad. The student and the docent can create, rename and
 * delete lanes and drag steps around; only the docent plans lessons, adds
 * zijpaden, extras and notes. Reviewers only look.
 *
 * `openId`: the open card. It lives in the address (/leerpad/<les>,
 * /leerpaden/<leerling>/<les>), so every card has a link; `setOpenId` goes there.
 */
export default function LeerpadBoard({ studentId, openId, setOpenId }) {
  const { role, profile } = useAuth();
  const { canOpenLessons } = usePlan(); // Gratis / Onderweg: a card doesn't open
  const { t, lang } = useI18n();
  const isDocent = role === "docent";
  const isOwner = profile.id === studentId;
  const canArrange = isDocent || isOwner;

  const [lanes, setLanes] = useState([]);
  const [steps, setSteps] = useState([]);
  const [notes, setNotes] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState("");
  const [level, setLevel] = useState("");
  const [label, setLabel] = useState("");
  const [topic, setTopic] = useState([]); // grammar topic ids; a card shows with any of them
  const [pickerLaneId, setPickerLaneId] = useState(null); // the lesson picker adds to this lane

  const load = useCallback(async () => {
    try {
      if (canArrange) await api.ensureLeerpad(studentId);
      const data = await api.loadLeerpad(studentId, { withNotes: isDocent });
      setLanes(data.lanes);
      setSteps(data.steps);
      setNotes(data.notes);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [studentId, canArrange, isDocent]);

  useEffect(() => {
    setLoading(true);
    setError(null);
    load();
  }, [load]);

  // Lessons put on this leerpad from elsewhere (the tour's "Zet op mijn leerpad"): show them.
  useEffect(() => {
    const onChange = (e) => {
      if (!e.detail?.studentId || e.detail.studentId === studentId) load();
    };
    window.addEventListener(api.LEERPAD_CHANGED, onChange);
    return () => window.removeEventListener(api.LEERPAD_CHANGED, onChange);
  }, [load, studentId]);

  const run = async (fn) => {
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(t(e.message));
      load();
    }
  };

  const moveStep = (step, laneId, position) => {
    setSteps((ss) => ss.map((s) => (s.id === step.id ? { ...s, lane_id: laneId, position } : s)));
    run(() => api.moveStep(step.id, laneId, position));
  };

  const nextPos = (laneId) => {
    const inLane = steps.filter((s) => s.lane_id === laneId);
    return inLane.length ? Math.max(...inLane.map((s) => s.position)) + 1 : 1;
  };

  const addStep = (fields) =>
    run(async () => {
      const created = await api.createStep({ student_id: studentId, ...fields });
      setSteps((ss) => [...ss, created]);
    });

  // Docent: one lane per level, every step with a level in its lane (asks first).
  const organiseByLevel = () =>
    run(async () => {
      const plan = planByLevel(lanes, steps, (s) => stepContent(s).level || null);
      if (!plan.moves.length && !plan.newLanes.length) {
        window.alert(t("byLevel.nothing"));
        return;
      }
      const question = [
        t("byLevel.confirm", { n: plan.moves.length, lanes: plan.levels.join(", ") }),
        plan.newLanes.length ? t("byLevel.newLanes", { lanes: plan.newLanes.join(", ") }) : "",
        plan.noLevel ? t("byLevel.noLevel", { n: plan.noLevel }) : "",
      ]
        .filter(Boolean)
        .join("\n\n");
      if (!window.confirm(question)) return;
      let current = [...lanes];
      for (const name of plan.newLanes) current = [...current, await api.createLeerpadLane(studentId, name, current)];
      const laneId = (name) => current.find((l) => l.name.trim().toUpperCase() === name).id;
      for (const m of plan.moves) await api.moveStep(m.step.id, laneId(m.lane), m.position);
      await load();
    });

  // ⭐ Belangrijk, and the filter that shows only those.
  const [onlyImportant, setOnlyImportant] = useState(false);
  const changeImportant = (step, important) => {
    setSteps((ss) => ss.map((s) => (s.id === step.id ? { ...s, important } : s)));
    run(() => api.setStepImportant(step.id, important));
  };

  const changeStatus = (step, status) => {
    setSteps((ss) => ss.map((s) => (s.id === step.id ? { ...s, status } : s)));
    run(() => api.setStepStatus(step.id, status));
  };

  const openStep = steps.find((s) => s.id === openId);

  // Activity log: which lesson is opened from a leerpad (also when the plan locks it).
  useEffect(() => {
    if (!openStep) return;
    track("lesson_open", {
      targetType: openStep.lesson_id ? "lesson" : "step",
      targetId: openStep.lesson_id || openStep.id,
      data: { from: "leerpad", step_id: openStep.id, locked: !canOpenLessons || undefined, student_id: isOwner ? undefined : studentId },
    });
    // Once per opened card, not on every edit of it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openStep?.id]);

  if (loading) return <p className="dim">{t("common.loading")}</p>;

  return (
    <>
      {openId && !openStep && !error && (
        <div className="lp-error">
          {t("step.gone")}{" "}
          <button type="button" className="fb-link" onClick={() => setOpenId(null)}>
            {t("common.close")}
          </button>
        </div>
      )}
      <BoardFilters
        search={search}
        setSearch={setSearch}
        level={level}
        setLevel={setLevel}
        label={label}
        setLabel={setLabel}
        topic={topic}
        setTopic={setTopic}
        topicIds={[...new Set(steps.flatMap((s) => stepContent(s).topicIds))]}
        placeholder={t("lp.searchStep")}
      />
      {(steps.length > 0 || (canArrange && lanes.length > 0)) && (
        <div className="lp-board-tools">
          {steps.length > 0 && <StatusLegend canChange={canArrange} />}
          {steps.some((s) => s.important) && (
            <button
              type="button"
              className={`important-filter ${onlyImportant ? "is-on" : ""}`}
              aria-pressed={onlyImportant}
              onClick={() => setOnlyImportant((x) => !x)}
            >
              <Star weight={onlyImportant ? "fill" : "regular"} /> {t("important.filter")}
            </button>
          )}
          {isDocent && steps.length > 0 && (
            <button type="button" className="fb-btn-secondary" onClick={organiseByLevel}>
              {t("byLevel.button")}
            </button>
          )}
          {/* Adding a lesson during class: one button in view, not at the bottom of a lane. */}
          {canArrange && lanes.length > 0 && (
            <button
              type="button"
              className="fb-btn-primary lp-add-lesson"
              onClick={() => setPickerLaneId((lanes.find((l) => l.is_focus) || lanes[0]).id)}
            >
              <Plus aria-hidden="true" /> {t("lp.addFromProgram")}
            </button>
          )}
        </div>
      )}
      {error && <div className="lp-error">{error}</div>}
      {lanes.length === 0 ? (
        <p className="dim">{t("lp.notCreated")}</p>
      ) : (
        <Board
          lanes={lanes}
          cards={steps}
          isCardVisible={(s) => (!onlyImportant || s.important) && matchesFilter(stepContent(s), search, level, label, topic)}
          cardClass={(s) => (s.lesson_id ? "" : "is-zijpad")}
          renderCard={(s) => {
            const c = stepContent(s);
            return (
              <>
              <StepStatus status={s.status} onChange={canArrange ? (status) => changeStatus(s, status) : undefined} />
              <StepImportant important={s.important} onChange={canArrange ? (v) => changeImportant(s, v) : undefined} />
              <CardBody
                title={(lang === "en" && c.titleEn) || c.title}
                altTitle={lang === "en" ? c.titleEn && c.title : c.titleEn}
                level={c.level}
                labelIds={c.labelIds}
                categories={c.categories}
                kind={s.lesson_id ? null : t("kind.zijpad")}
                meta={
                  <>
                    <MetaItem icon={ICONS.link}>{linkCount(t, s.extras.length)}</MetaItem>
                    <MetaItem icon={ICONS.bestand}>
                      {c.attachments.length > 0 && t("files.count", { n: c.attachments.length })}
                    </MetaItem>
                    <MetaItem icon={ICONS.notitie}>{isDocent && notes[s.id] && t("lp.hasNote")}</MetaItem>
                    <CardPractise lesson={s.lesson} />
                    <StepFeedback step={s} title={c.title} />
                  </>
                }
              />
              </>
            );
          }}
          onOpenCard={(s) => setOpenId(s.id)}
          onMoveCard={canArrange ? moveStep : undefined}
          onAddLane={
            canArrange &&
            ((name) =>
              run(async () => {
                const lane = await api.createLeerpadLane(studentId, name, lanes);
                setLanes((ls) => [...ls, lane]);
              }))
          }
          onRenameLane={
            canArrange &&
            ((lane, name) => {
              setLanes((ls) => ls.map((l) => (l.id === lane.id ? { ...l, name } : l)));
              run(() => api.renameLeerpadLane(lane.id, name));
            })
          }
          onMoveLane={
            canArrange &&
            ((lane, position) => {
              setLanes((ls) =>
                ls
                  .map((l) => (l.id === lane.id ? { ...l, position } : l))
                  .sort((a, b) => a.position - b.position)
              );
              run(() => api.moveLeerpadLane(lane.id, position));
            })
          }
          focusLaneId={lanes.find((l) => l.is_focus)?.id}
          onFocusLane={
            canArrange
              ? (lane) => {
                  setLanes((ls) => ls.map((l) => ({ ...l, is_focus: l.id === lane?.id })));
                  run(() => api.setFocusLeerpadLane(studentId, lane?.id ?? null));
                }
              : undefined
          }
          onDeleteLane={
            canArrange &&
            lanes.length > 1 &&
            ((lane) => {
              setLanes((ls) => ls.filter((l) => l.id !== lane.id));
              run(() => api.deleteLeerpadLane(lane.id));
            })
          }
          laneFooter={
            // Lessons are added with "Les toevoegen" above the board; zijpaden per lane, by the docent.
            isDocent &&
            ((lane) => (
              <AddCardForm
                label={t("lp.addZijpad")}
                placeholder={t("lp.zijpadTitle")}
                onAdd={(title) => addStep({ lane_id: lane.id, title, position: nextPos(lane.id) })}
              />
            ))
          }
          emptyLaneText={canArrange ? t("board.dropHere") : t("board.empty")}
        />
      )}

      {pickerLaneId && (
        <LessonPicker
          lanes={lanes}
          laneId={pickerLaneId}
          onLaneChange={setPickerLaneId}
          plannedIds={new Set(steps.map((s) => s.lesson_id).filter(Boolean))}
          onClose={() => setPickerLaneId(null)}
          onPick={(lesson) =>
            addStep({ lane_id: pickerLaneId, lesson_id: lesson.id, position: nextPos(pickerLaneId) })
          }
        />
      )}

      {openStep && !canOpenLessons && <PlanLocked onClose={() => setOpenId(null)} />}
      {openStep && canOpenLessons && (
        <StepDialog
          key={openStep.id}
          step={openStep}
          lanes={lanes}
          note={notes[openStep.id] || ""}
          isDocent={isDocent}
          canArrange={canArrange}
          nextPos={nextPos}
          onClose={() => setOpenId(null)}
          onLessonLink={(href) => {
            // A lesson that is on this leerpad opens as its step; others in the lesprogramma.
            const lessonId = lessonIdFromHref(href);
            const target = lessonId && steps.find((s) => s.lesson_id === lessonId);
            if (target) setOpenId(target.id);
            else navigate(href);
          }}
          onChanged={(patch, note) => {
            setSteps((ss) => ss.map((s) => (s.id === openStep.id ? { ...s, ...patch } : s)));
            if (note !== undefined) setNotes((n) => ({ ...n, [openStep.id]: note }));
          }}
          onRemoved={() => {
            setSteps((ss) => ss.filter((s) => s.id !== openStep.id));
            setOpenId(null);
          }}
        />
      )}
    </>
  );
}

function LessonPicker({ lanes, laneId, onLaneChange, plannedIds, onClose, onPick }) {
  const { t } = useI18n();
  const [lessons, setLessons] = useState(null);
  const [search, setSearch] = useState("");
  const [level, setLevel] = useState("");
  const [label, setLabel] = useState("");
  const [topic, setTopic] = useState([]); // grammar topic ids; a card shows with any of them

  useEffect(() => {
    api.loadProgram().then((d) => setLessons(d.lessons)).catch(() => setLessons([]));
  }, []);

  const shown = (lessons || []).filter((l) => matchesFilter(lessonFilterFields(l), search, level, label, topic)).slice(0, 60);

  return (
    <Dialog title={t("picker.titleAny")} onClose={onClose} wide>
      <label className="lp-picker-lane">
        {t("picker.toLane")}
        <select value={laneId} onChange={(e) => onLaneChange(e.target.value)}>
          {lanes.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </select>
      </label>
      <BoardFilters
        search={search}
        setSearch={setSearch}
        level={level}
        setLevel={setLevel}
        label={label}
        setLabel={setLabel}
        topic={topic}
        setTopic={setTopic}
        topicIds={[...new Set((lessons || []).flatMap((l) => l.topic_ids || []))]}
        placeholder={t("picker.search")}
      />
      {lessons === null ? (
        <p className="dim">{t("common.loading")}</p>
      ) : (
        <div className="lp-picker">
          {shown.map((l) => (
            <button
              key={l.id}
              disabled={plannedIds.has(l.id)}
              onClick={() => {
                onPick(l);
                onClose();
              }}
            >
              <CardBody
                title={l.title}
                level={l.level}
                labelIds={l.label_ids}
                kind={plannedIds.has(l.id) ? t("kind.alreadyOn") : null}
              />
            </button>
          ))}
          {shown.length === 0 && <p className="dim lp-empty">{t("picker.none")}</p>}
        </div>
      )}
    </Dialog>
  );
}

function StepDialog({ step, lanes, note, isDocent, canArrange, nextPos, onClose, onLessonLink, onChanged, onRemoved }) {
  // English (switch top right, visible above the open lesson) when the lesson has it.
  const { t, lang } = useI18n();
  const content = stepContent(step);
  const hasEn = hasEnglishLesson(content);
  const shownTitle = hasEn && lang === "en" && content.titleEn ? content.titleEn : content.title;
  const isZijpad = !step.lesson_id;
  const [laneId, setLaneId] = useState(step.lane_id);
  const [extras, setExtras] = useState(step.extras);
  const [noteText, setNoteText] = useState(note);
  const [zijpad, setZijpad] = useState({
    title: step.title || "",
    level: step.level || "",
    explanation: step.explanation || "",
  });
  const [error, setError] = useState(null);
  const autosave = useAutosave();
  // Text as last sent to the database, so blur + close don't save twice.
  const sent = useRef({ title: zijpad.title, explanation: zijpad.explanation, note });

  const saveFields = (fields) =>
    autosave.save(async () => {
      await api.updateStep(step.id, fields);
      onChanged(fields);
    });

  const moveTo = (lane) => {
    setLaneId(lane);
    const position = nextPos(lane);
    autosave.save(async () => {
      await api.moveStep(step.id, lane, position);
      onChanged({ lane_id: lane, position });
    });
  };

  const changeExtras = (next) => {
    setExtras(next);
    saveFields({ extras: next });
  };

  const changeLevel = (level) => {
    setZijpad((z) => ({ ...z, level }));
    saveFields({ level: level || null });
  };

  /** Text fields save when you leave them (or close the dialog). */
  const saveText = () => {
    const saves = [];
    if (isDocent && isZijpad) {
      const fields = {};
      const title = zijpad.title.trim();
      if (!title) setZijpad((z) => ({ ...z, title: sent.current.title })); // an empty title is not saved
      else if (title !== sent.current.title) fields.title = title;
      if (zijpad.explanation !== sent.current.explanation) fields.explanation = zijpad.explanation;
      if (Object.keys(fields).length) {
        Object.assign(sent.current, fields);
        saves.push(saveFields(fields));
      }
    }
    if (isDocent && noteText !== sent.current.note) {
      const text = noteText;
      sent.current.note = text;
      saves.push(
        autosave.save(async () => {
          await api.saveStepNote(step.id, text);
          onChanged({}, text);
        })
      );
    }
    return saves.length ? saves[saves.length - 1] : autosave.settled();
  };

  const close = async () => {
    if (!(await saveText())) return; // keep the dialog open to show the error
    onClose();
  };

  // The lesson itself (title, explanation, lists) is edited in the lesprogramma.
  const editLesson = async () => {
    if (!(await saveText())) return;
    navigate(pathFor("lesprogramma", step.lesson_id));
  };

  const followLink = async (href) => {
    if (!(await saveText())) return;
    onLessonLink(href);
  };


  const remove = async () => {
    if (!window.confirm(t("step.confirmRemove", { title: content.title }))) return;
    try {
      await api.deleteStep(step.id);
      onRemoved();
    } catch (e) {
      setError(t(e.message));
    }
  };

  return (
    <InternalLinkContext.Provider value={followLink}>
    <Dialog title={shownTitle} onClose={close} wide>
      <div className="lp-feedback">
        <Chips level={content.level} labelIds={content.labelIds} categories={content.categories} kind={isZijpad ? t("kind.zijpad") : t("kind.stap")} />
        <StepFeedback step={step} title={content.title} />
        {/* The student's own address of this card, to send them. */}
        {isDocent && <CopyLinkButton path={pathFor("leerpad", step.id)} title={t("step.copyLinkTitle")} />}
      </div>
      {isDocent && (
        <div className="lp-source">
          {isZijpad ? (
            <>
              <strong>{t("step.zijpadSource")}</strong>
              {t("step.zijpadSourceText")}
            </>
          ) : (
            <>
              <strong>{t("step.stapSource")}</strong>
              {t("step.stapSourceText")}
              <button type="button" className="fb-btn-secondary lp-edit-lesson" onClick={editLesson}>
                <ICONS.lesprogramma aria-hidden="true" /> {t("step.editLesson")}
              </button>
            </>
          )}
        </div>
      )}

      {isZijpad && isDocent ? (
        <>
          <div className="lp-row">
            <label className="fb-field" style={{ flex: "3 1 200px" }}>
              <span>{t("lp.title")}</span>
              <input
                value={zijpad.title}
                onChange={(e) => setZijpad({ ...zijpad, title: e.target.value })}
                onBlur={saveText}
              />
            </label>
            <label className="fb-field" style={{ flex: "1 1 100px" }}>
              <span>{t("lp.level")}</span>
              <select value={zijpad.level} onChange={(e) => changeLevel(e.target.value)}>
                <option value="">{t("step.levelNone")}</option>
                {LEVELS.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="fb-field">
            <span>{t("lp.explanation")}</span>
            <RichEditor
              value={zijpad.explanation}
              onChange={(explanation) => setZijpad((z) => ({ ...z, explanation }))}
              onBlur={saveText}
              label={t("lp.explanation")}
            />
          </div>
        </>
      ) : (
        <LessonContent
          lesson={step.lesson}
          forProfileId={isDocent ? step.student_id : undefined}
          explanation={content.explanation}
          explanationEn={content.explanationEn}
          exercises={content.exercises}
          exercisesEn={content.exercisesEn}
          hasEn={hasEn}
          lang={lang}
          topicIds={content.topicIds}
          verbIds={content.verbIds}
          wordList={content.wordList}
          sentenceList={content.sentenceList}
          attachments={content.attachments}
        />
      )}

      {/* Extra links for this one student (the lesson's own links live in the uitleg). */}
      {(isDocent || step.extras.length > 0) && (
        <div className="lp-section">
          <h4>{t("step.extras")}</h4>
          {isDocent ? (
            <LinksEditor value={extras} onChange={changeExtras} addLabel={t("links.addExtra")} />
          ) : (
            <LinkList extras={step.extras} />
          )}
        </div>
      )}

      {canArrange && (
        <label className="fb-field">
          <span>{t("lp.lane")}</span>
          <select value={laneId} onChange={(e) => moveTo(e.target.value)}>
            {lanes.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </label>
      )}

      {isDocent && (
        <label className="fb-field">
          <span>{t("step.note")}</span>
          <textarea
            rows={3}
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            onBlur={saveText}
            placeholder={t("step.notePh")}
          />
        </label>
      )}

      {error && <div className="auth-error">{error}</div>}

      {canArrange && <SaveStatus status={autosave.status} error={autosave.error} />}

      {isDocent && (
        <div className="lp-actions">
          <button className="lp-danger" onClick={remove}>
            {t("step.remove")}
          </button>
        </div>
      )}
    </Dialog>
    </InternalLinkContext.Provider>
  );
}

/** Feedback on a step: a stap counts for its lesson (so all students' feedback meets), a zijpad for itself. */
function StepFeedback({ step, title }) {
  return step.lesson_id ? (
    <FeedbackButton itemType="lesson" itemId={step.lesson_id} itemLabel={title} />
  ) : (
    <FeedbackButton itemType="zijpad" itemId={step.id} itemLabel={title} />
  );
}
