import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "../auth/context";
import { translate, useI18n } from "../i18n/context";
import { HoverAlt, otherLang } from "./HoverAlt";
import Markdown from "../components/Markdown";
import { InternalLinkContext } from "../components/internalLinks";
import { navigate, useRoute } from "../hooks/useRoute";
import { PATHS, pathFor } from "../routes";
import { track } from "../lib/activity";
import RichEditor from "../editor/RichEditor";
import LessonFiles from "./LessonFiles";
import { WordListEditor, WordListsView } from "./WordList";
import ListsEditor from "./ListsEditor";
import { LabelPicker } from "./Labels";
import { GrammarPicker, GrammarView } from "./LessonGrammar";
import { VerbsPicker, VerbsView } from "./LessonVerbs";
import SaveStatus from "./SaveStatus";
import { useAutosave } from "./useAutosave";
import { hasWordList } from "./wordLists";
import { SentenceListEditor, SentenceListsView } from "./SentenceList";
import { hasSentenceList } from "./sentenceLists";
import SelectionBar from "./SelectionBar";
import DeleteLessonDialog from "./DeleteLessonDialog";
import ListHeading from "../flashcards/ListHeading";
import FeedbackButton from "../feedback/FeedbackButton";
import CardPractise from "../flashcards/CardPractise";
import Board, { AddCardForm } from "./Board";
import * as api from "./api";
import { BoardFilters, CardBody, Chips, Dialog, MetaItem } from "./shared";
import { CheckSquare, Eye, ICONS } from "../icons";
import { LEVELS, lessonFilterFields, matchesFilter } from "./util";
import { hasEnglishLesson } from "./LessonExplanation";
import LessonContent, { Tabs } from "./LessonContent";
import { wordsForLists } from "./wordLists";
import { sentencesForLists } from "./sentenceLists";
import { LessonVideos } from "../videos/VideoThumbs";
import { useTopicsVideos } from "../videos/util";
import { PlanLocked, usePlan } from "../auth/plan";

/**
 * Lesprogramma: the master board. Lanes are free (like Trello); the CEFR
 * level is a label on each les. Docent edits, reviewers read.
 */
export default function LesprogrammaPage() {
  const { role, profile } = useAuth();
  const { canOpenLessons } = usePlan(); // Gratis / Onderweg: look around, a lesson doesn't open
  const { t, lang } = useI18n();
  const canEdit = role === "docent";
  const isStudent = role === "leerling";
  const [lanes, setLanes] = useState([]);
  const [lessons, setLessons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState("");
  const [level, setLevel] = useState("");
  const [label, setLabel] = useState("");
  const [topic, setTopic] = useState([]); // grammar topic ids; a lesson shows with any of them
  // The open lesson lives in the URL (/lesprogramma/<id>), so lessons can link to each other.
  const route = useRoute();
  const openId = route.page === "lesprogramma" ? route.param : null;
  const setOpenId = (id) => navigate(id ? pathFor("lesprogramma", id) : PATHS.lesprogramma);
  // Select mode (docent): pick many lessons and put them on a leerpad at once.
  // Lessons on the leerpad of the student chosen in the selection bar (highlighted).
  const [plannedIds, setPlannedIds] = useState(null);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState(() => new Set());
  const [anchor, setAnchor] = useState(null); // last clicked card, for shift-click ranges

  const load = useCallback(async () => {
    try {
      const data = await api.loadProgram();
      setLanes(data.lanes);
      setLessons(data.lessons);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Run a write; on failure show the error and reload the true state.
  const run = async (fn) => {
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(t(e.message));
      load();
    }
  };

  const moveLesson = (lesson, laneId, position) => {
    setLessons((ls) => ls.map((l) => (l.id === lesson.id ? { ...l, lane_id: laneId, position } : l)));
    run(() => api.updateLesson(lesson.id, { lane_id: laneId, position }));
  };

  const addLesson = (lane, title) =>
    run(async () => {
      const inLane = lessons.filter((l) => l.lane_id === lane.id);
      const created = await api.createLesson({
        lane_id: lane.id,
        title,
        position: inLane.length ? Math.max(...inLane.map((l) => l.position)) + 1 : 1,
      });
      setLessons((ls) => [...ls, created]);
      setOpenId(created.id);
    });

  const openLesson = lessons.find((l) => l.id === openId);

  // Activity log: which lesson is opened from the lesprogramma (also when the plan locks it).
  useEffect(() => {
    if (!openLesson) return;
    track("lesson_open", {
      targetType: "lesson",
      targetId: openLesson.id,
      data: { from: "lesprogramma", locked: !canOpenLessons || undefined },
    });
    // Once per opened lesson, not on every edit of it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openLesson?.id]);

  const toggleCard = (card, e, laneCards) => {
    setSelected((prev) => {
      const next = new Set(prev);
      const ids = laneCards.map((c) => c.id);
      if (e.shiftKey && anchor && ids.includes(anchor)) {
        // Shift-click: select everything between the last clicked card and this one.
        const [a, b] = [ids.indexOf(anchor), ids.indexOf(card.id)].sort((x, y) => x - y);
        ids.slice(a, b + 1).forEach((id) => next.add(id));
      } else if (next.has(card.id)) {
        next.delete(card.id);
      } else {
        next.add(card.id);
      }
      return next;
    });
    setAnchor(card.id);
  };

  const toggleLane = (lane, laneCards) =>
    setSelected((prev) => {
      const next = new Set(prev);
      const all = laneCards.every((c) => next.has(c.id));
      laneCards.forEach((c) => (all ? next.delete(c.id) : next.add(c.id)));
      return next;
    });

  const stopSelecting = () => {
    setSelecting(false);
    setSelected(new Set());
    setAnchor(null);
    if (isStudent) api.plannedLessonIds(profile.id).then(setPlannedIds, () => {});
    else setPlannedIds(null);
  };

  // Selected lessons in board order (lane order, then position in the lane).
  const laneOrder = new Map(lanes.map((l, i) => [l.id, i]));
  // Students: put a whole level on their own leerpad (each lesson in its level lane).
  const [levelBusy, setLevelBusy] = useState(null);
  const [levelMessage, setLevelMessage] = useState(null);
  const inBoardOrder = (list) =>
    [...list].sort((a, b) => laneOrder.get(a.lane_id) - laneOrder.get(b.lane_id) || a.position - b.position);
  const levelsOffered = LEVELS.filter((lv) => lessons.some((l) => l.level === lv));
  const addLevels = async (levels) => {
    setLevelBusy(levels.join("+"));
    setLevelMessage(null);
    try {
      const ids = inBoardOrder(lessons.filter((l) => levels.includes(l.level))).map((l) => l.id);
      const { added, skipped, lanes: used } = await api.planLessons(ids, profile.id, null, {
        levelOf: (id) => lessons.find((l) => l.id === id)?.level || null,
      });
      setPlannedIds(await api.plannedLessonIds(profile.id));
      setLevelMessage({
        text: added
          ? t("lp.levelAdded", { n: added, lane: used.join(", ") }) + (skipped ? " " + t("select.skipped", { n: skipped }) : "")
          : t("lp.levelAlready"),
      });
      return added;
    } catch (e) {
      setLevelMessage({ error: true, text: t(e.message) });
      return null;
    } finally {
      setLevelBusy(null);
    }
  };
  // What is already on the student's own leerpad shows highlighted.
  useEffect(() => {
    if (isStudent && profile?.id) api.plannedLessonIds(profile.id).then(setPlannedIds, () => {});
  }, [isStudent, profile?.id]);

  const selectedInOrder = lessons
    .filter((l) => selected.has(l.id))
    .sort((a, b) => laneOrder.get(a.lane_id) - laneOrder.get(b.lane_id) || a.position - b.position)
    .map((l) => l.id);

  return (
    <>
      <div className="lp-page-head">
        {isStudent && (
          // Not in a student's menu: the way back to their own board.
          <button type="button" className="fb-link lp-back" onClick={() => navigate(pathFor("leerpad"))}>
            ← {t("lp.backToPath")}
          </button>
        )}
        <h2>{t("nav.lesprogramma")}</h2>
        <span className="result-count">{t("lp.lessons", { n: lessons.length })}</span>
        {(canEdit || isStudent) && (
          <button
            data-tour="select"
            className={selecting ? "fb-btn-primary" : "fb-btn-secondary"}
            onClick={() => (selecting ? stopSelecting() : setSelecting(true))}
          >
            {selecting ? t("select.done") : <><CheckSquare /> {t("select.start")}</>}
          </button>
        )}
      </div>
      {isStudent && !selecting && levelsOffered.length > 0 && (
        <div className="lp-add-levels" data-tour="add-levels">
          <span>{t("lp.addLevelLabel")}</span>
          {levelsOffered.map((lv) => (
            <button key={lv} type="button" className="fb-btn-secondary" disabled={!!levelBusy} onClick={() => addLevels([lv])}>
              {levelBusy === lv ? t("common.loading") : t("lp.addLevel", { level: lv })}
            </button>
          ))}
          {levelMessage && (
            <span className={levelMessage.error ? "auth-error" : "note-ok"} role="status">
              {levelMessage.text}
            </span>
          )}
        </div>
      )}
      <p className="lp-intro">
        {selecting ? (
          t("select.hint")
        ) : (
          <>
            {isStudent ? t("lp.studentIntro") : t("lp.programIntro")}
            {isStudent && plannedIds?.size > 0 && (
              <>
                {" "}
                <span className="planned-legend">
                  <span className="planned-swatch" aria-hidden="true" /> {t("lp.plannedLegend")}
                </span>
              </>
            )}
            {canEdit && " " + t("lp.programIntroDrag")}
          </>
        )}
      </p>
      <BoardFilters
        search={search}
        setSearch={setSearch}
        level={level}
        setLevel={setLevel}
        label={label}
        setLabel={setLabel}
        topic={topic}
        setTopic={setTopic}
        topicIds={[...new Set(lessons.flatMap((l) => l.topic_ids || []))]}
        placeholder={t("lp.searchLesson")}
      />
      {error && <div className="lp-error">{error}</div>}
      {loading ? (
        <p className="dim">{t("common.loading")}</p>
      ) : (
        <Board
          lanes={lanes}
          cards={lessons}
          isCardVisible={(l) => matchesFilter(lessonFilterFields(l), search, level, label, topic)}
          renderCard={(l) => (
            <>
            {isStudent && plannedIds?.has(l.id) && <span className="planned-badge">✓ <HoverAlt main={t("lp.onYourPath")} alt={translate(otherLang(lang), "lp.onYourPath")} /></span>}
            <CardBody
              title={(lang === "en" && l.title_en) || l.title}
              altTitle={lang === "en" ? l.title_en && l.title : l.title_en}
              level={l.level}
              labelIds={l.label_ids}
              meta={
                <>
                  <MetaItem icon={ICONS.bestand}>
                    {l.attachments?.length > 0 && t("files.count", { n: l.attachments.length })}
                  </MetaItem>
                  <CardPractise lesson={l} />
                  <FeedbackButton itemType="lesson" itemId={l.id} itemLabel={l.title} />
                </>
              }
            />
            </>
          )}
          cardClass={(l) => ((selecting || isStudent) && plannedIds?.has(l.id) ? "is-planned" : "")}
          onOpenCard={(l) => setOpenId(l.id)}
          onMoveCard={canEdit ? moveLesson : undefined}
          selection={
            selecting
              ? { selectedIds: selected, onToggle: toggleCard, onToggleLane: toggleLane }
              : undefined
          }
          onAddLane={
            canEdit &&
            ((name) =>
              run(async () => {
                const lane = await api.createLessonLane(name, lanes);
                setLanes((ls) => [...ls, lane]);
              }))
          }
          onRenameLane={
            canEdit &&
            ((lane, name) => {
              setLanes((ls) => ls.map((l) => (l.id === lane.id ? { ...l, name } : l)));
              run(() => api.renameLessonLane(lane.id, name));
            })
          }
          onMoveLane={
            canEdit &&
            ((lane, position) => {
              setLanes((ls) =>
                ls
                  .map((l) => (l.id === lane.id ? { ...l, position } : l))
                  .sort((a, b) => a.position - b.position)
              );
              run(() => api.moveLessonLane(lane.id, position));
            })
          }
          onDeleteLane={
            canEdit &&
            ((lane) => {
              setLanes((ls) => ls.filter((l) => l.id !== lane.id));
              run(() => api.deleteLessonLane(lane.id));
            })
          }
          focusLaneId={lanes.find((l) => l.is_focus)?.id}
          onFocusLane={
            canEdit
              ? (lane) => {
                  setLanes((ls) => ls.map((l) => ({ ...l, is_focus: l.id === lane?.id })));
                  run(() => api.setFocusLessonLane(lane?.id ?? null));
                }
              : undefined
          }
          laneFooter={
            canEdit &&
            ((lane) => (
              <AddCardForm
                label={t("lp.addLesson")}
                placeholder={t("lp.lessonTitle")}
                onAdd={(title) => addLesson(lane, title)}
              />
            ))
          }
          emptyLaneText={t("lp.emptyLessons")}
        />
      )}
      {selecting && (
        <SelectionBar
          lessonIds={selectedInOrder}
          onClear={() => setSelected(new Set())}
          onPlanned={setPlannedIds}
          levelOf={(id) => lessons.find((l) => l.id === id)?.level || null}
          selfId={isStudent ? profile.id : undefined}
          onDone={isStudent ? () => setSelected(new Set()) : undefined}
          plannedCount={plannedIds ? lessons.filter((l) => plannedIds.has(l.id)).length : null}
        />
      )}
      {openId && !loading && !openLesson && (
        <div className="lp-error">
          {t("lp.lessonGone")}{" "}
          <button type="button" className="fb-link" onClick={() => setOpenId(null)}>
            {t("common.close")}
          </button>
        </div>
      )}
      {openLesson && !canOpenLessons && <PlanLocked onClose={() => setOpenId(null)} />}
      {openLesson && canOpenLessons && (
        <LessonDialog
          key={openLesson.id}
          lesson={openLesson}
          lessons={lessons}
          lanes={lanes}
          canEdit={canEdit}
          isStudent={isStudent}
          onClose={() => setOpenId(null)}
          onSaved={(updated) => setLessons((ls) => ls.map((l) => (l.id === updated.id ? updated : l)))}
          onDeleted={(id) => {
            setLessons((ls) => ls.filter((l) => l.id !== id));
            setOpenId(null);
          }}
        />
      )}
    </>
  );
}

function LessonDialog({ lesson, lessons, lanes, canEdit, isStudent, onClose, onSaved, onDeleted }) {
  const { t } = useI18n();
  const [form, setForm] = useState({
    title: lesson.title,
    title_en: lesson.title_en || "",
    level: lesson.level || "",
    label_ids: lesson.label_ids,
    explanation: lesson.explanation,
    explanation_en: lesson.explanation_en || "",
    exercises: lesson.exercises || "",
    exercises_en: lesson.exercises_en || "",
    lane_id: lesson.lane_id,
    word_list: lesson.word_list || null,
    sentence_list: lesson.sentence_list || null,
    topic_ids: lesson.topic_ids || [],
    verb_ids: lesson.verb_ids || [],
  });
  const [preview, setPreview] = useState(!canEdit);
  const topicVideos = useTopicsVideos(form.topic_ids); // the Video's tab while editing
  // The switch top right (visible above the open lesson) sets the language; editing in EN edits the English fields.
  const { lang } = useI18n();
  // Docent: see the lesson exactly as a student does (no editors, no staff info).
  const [asStudent, setAsStudent] = useState(false);
  const editing = canEdit && !asStudent;
  const [students, setStudents] = useState(null); // students with this lesson
  const [allStudents, setAllStudents] = useState([]);
  const [planFor, setPlanFor] = useState("");
  const [message, setMessage] = useState(null);
  const [error, setError] = useState(null);
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));
  const autosave = useAutosave();
  // Text as last sent to the database, so blur + close don't save twice.
  const sent = useRef({
    title: lesson.title,
    explanation: lesson.explanation,
    title_en: lesson.title_en || "",
    explanation_en: lesson.explanation_en || "",
    exercises: lesson.exercises || "",
    exercises_en: lesson.exercises_en || "",
  });

  useEffect(() => {
    // Who has this lesson is staff information; students only see the lesson.
    if (isStudent) return;
    api.studentsWithLesson(lesson.id).then(setStudents).catch(() => setStudents([]));
    if (canEdit) api.listStudents().then(setAllStudents).catch(() => {});
  }, [lesson.id, canEdit, isStudent]);

  /** Save fields of this lesson right away. */
  const commit = (patch) =>
    autosave.save(async () => onSaved(await api.updateLesson(lesson.id, patch)));

  /** Choices (selects, labels, lists) save as soon as they change. */
  const choose = (key, toDb = (v) => v) => (value) => {
    set(key)(value);
    commit({ [key]: toDb(value) });
  };

  /** Text fields save when you leave them (or close the dialog). */
  const textPatch = () => {
    const patch = {};
    const title = form.title.trim();
    if (!title) set("title")(sent.current.title); // an empty title is not saved
    else if (title !== sent.current.title) patch.title = title;
    if (form.explanation !== sent.current.explanation) patch.explanation = form.explanation;
    // English: optional, an empty field clears it.
    const titleEn = form.title_en.trim();
    if (titleEn !== (sent.current.title_en || "")) patch.title_en = titleEn || null;
    if (form.explanation_en !== (sent.current.explanation_en || "")) patch.explanation_en = form.explanation_en || null;
    // Exercises: optional in both languages, an empty field clears it.
    for (const key of ["exercises", "exercises_en"]) {
      if (form[key] !== (sent.current[key] || "")) patch[key] = form[key].trim() ? form[key] : null;
    }
    return patch;
  };
  const saveText = () => {
    const patch = textPatch();
    if (!Object.keys(patch).length) return autosave.settled();
    Object.assign(sent.current, patch);
    return commit(patch);
  };

  const close = async () => {
    if (canEdit && !(await saveText())) return; // keep the dialog open to show the error
    onClose();
  };

  // A link to another lesson in the uitleg: save pending text, then open that lesson.
  const followLink = async (href) => {
    if (canEdit && !(await saveText())) return;
    navigate(href);
  };


  // Deleting shows where the lesson still is on leerpaden (to take it off there first).
  const [deleting, setDeleting] = useState(false);
  const remove = () => {
    setError(null);
    setDeleting(true);
  };

  const plan = async () => {
    if (!planFor) return;
    setError(null);
    setMessage(null);
    try {
      await api.planLesson(lesson.id, planFor);
      const s = allStudents.find((x) => x.id === planFor);
      setMessage(t("lp.planned", { name: s?.display_name || s?.email }));
      setPlanFor("");
      setStudents(await api.studentsWithLesson(lesson.id));
    } catch (e) {
      setError(t(e.message));
    }
  };

  const planned = new Set((students || []).map((s) => s.id));
  const hasEn = hasEnglishLesson({ titleEn: form.title_en, explanationEn: form.explanation_en, exercisesEn: form.exercises_en, topicIds: form.topic_ids });
  // Editing in EN: the title and explanation fields are the English ones.
  const editEn = editing && lang === "en";
  const explanationKey = editEn ? "explanation_en" : "explanation";
  const exercisesKey = editEn ? "exercises_en" : "exercises";

  /** A text tab of the editor (Uitleg, Oefeningen): the rich editor, or a preview of the text. */
  const textTab = (key, label, emptyText) => (
    <div className="lp-section">
      <h4>
        {label}{" "}
        <button type="button" className="fb-link" onClick={() => setPreview((p) => !p)}>
          {preview ? t("lp.edit") : t("lp.preview")}
        </button>
      </h4>
      {preview ? (
        form[key].trim() ? (
          <InternalLinkContext.Provider value={followLink}>
            <Markdown className="lp-explanation">{form[key]}</Markdown>
          </InternalLinkContext.Provider>
        ) : (
          <p className="dim lp-empty">{emptyText}</p>
        )
      ) : (
        <RichEditor
          key={key}
          value={form[key]}
          onChange={set(key)}
          onBlur={saveText}
          lessons={lessons}
          excludeLessonId={lesson.id}
          label={label}
        />
      )}
    </div>
  );
  const shownTitle = hasEn && lang === "en" && form.title_en.trim() ? form.title_en : lesson.title;

  return (
    <Dialog title={editing ? t("lp.editLesson") : shownTitle} onClose={close} wide>
      {canEdit && (
        <div className="lp-preview-bar">
          <button type="button" className={asStudent ? "fb-btn-primary" : "fb-btn-secondary"} onClick={() => setAsStudent((v) => !v)}>
            <Eye aria-hidden="true" /> {asStudent ? t("lp.backToEdit") : t("lp.viewAsStudent")}
          </button>
          {asStudent && <span className="dim">{t("lp.viewAsStudentHint")}</span>}
        </div>
      )}
      <div className="lp-feedback">
        {!editing && <Chips level={lesson.level} labelIds={lesson.label_ids} />}
        <FeedbackButton itemType="lesson" itemId={lesson.id} itemLabel={lesson.title} />
      </div>
      {!isStudent && !asStudent && (
        <div className="lp-source">
          <strong>{t("lp.lessonSource")}</strong>
          {students === null
            ? "…"
            : students.length
              ? t("lp.onPaths", { names: students.map((s) => s.name).join(", ") })
              : t("lp.onNoPath")}
        </div>
      )}

      {editing && (
        <>
          {editEn ? (
            <label className="fb-field">
              <span>{t("lp.titleEn")}</span>
              <input value={form.title_en} onChange={(e) => set("title_en")(e.target.value)} onBlur={saveText} lang="en" />
            </label>
          ) : (
            <label className="fb-field">
              <span>{t("lp.title")}</span>
              <input value={form.title} onChange={(e) => set("title")(e.target.value)} onBlur={saveText} />
            </label>
          )}
          <div className="lp-row">
            <label className="fb-field" style={{ flex: "1 1 120px" }}>
              <span>{t("lp.level")}</span>
              <select value={form.level} onChange={(e) => choose("level", (v) => v || null)(e.target.value)}>
                <option value="">{t("level.none")}</option>
                {LEVELS.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
            <label className="fb-field" style={{ flex: "1 1 120px" }}>
              <span>{t("lp.lane")}</span>
              <select value={form.lane_id} onChange={(e) => choose("lane_id")(e.target.value)}>
                {lanes.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="fb-field">
            <span>{t("lp.labels")}</span>
            <LabelPicker value={form.label_ids} onChange={choose("label_ids")} />
          </div>
        </>
      )}

      {!editing ? (
        <InternalLinkContext.Provider value={followLink}>
          <LessonContent
            lesson={lesson}
            explanation={form.explanation}
            explanationEn={form.explanation_en}
            exercises={form.exercises}
            exercisesEn={form.exercises_en}
            hasEn={hasEn}
            lang={lang}
            topicIds={lesson.topic_ids}
            verbIds={lesson.verb_ids}
            wordList={lesson.word_list}
            sentenceList={lesson.sentence_list}
            attachments={lesson.attachments || []}
          />
        </InternalLinkContext.Provider>
      ) : (
        <Tabs
          label={t("lc.tabsLabel")}
          tabs={[
            {
              key: "uitleg",
              label: t(editEn ? "lp.explanationEn" : "lp.explanation"),
              body: () => textTab(explanationKey, t(editEn ? "lp.explanationEn" : "lp.explanation"), t("lp.noExplanation")),
            },
            {
              key: "exercises",
              label: t(editEn ? "lp.exercisesEn" : "lp.exercises"),
              body: () => textTab(exercisesKey, t(editEn ? "lp.exercisesEn" : "lp.exercises"), t("lp.noExercises")),
            },
            {
              key: "grammar",
              label: t("lc.tabGrammar"),
              count: form.topic_ids.length,
              body: () => (
                <div className="lp-section">
                  <h4>{t("lg.title")}</h4>
                  <GrammarPicker value={form.topic_ids} onChange={choose("topic_ids")} />
                  <GrammarView ids={form.topic_ids} />
                </div>
              ),
            },
            form.topic_ids.length > 0 && {
              key: "videos",
              label: t("videos.onTopic"),
              count: topicVideos.length,
              body: () => (
                <div className="lp-section">
                  <LessonVideos list={topicVideos} topicIds={form.topic_ids} />
                </div>
              ),
            },
            {
              key: "verbs",
              label: t("lv.title"),
              count: form.verb_ids.length,
              body: () => (
                <div className="lp-section">
                  <ListHeading lesson={lesson} practiseOnly part="verbs">{t("lv.title")}</ListHeading>
                  <VerbsPicker value={form.verb_ids} onChange={choose("verb_ids")} />
                  <VerbsView ids={form.verb_ids} />
                </div>
              ),
            },
            {
              key: "words",
              label: t("lc.tabWords"),
              count: wordsForLists(form.word_list).length,
              body: () => (
                <div className="lp-section">
                  <ListHeading lesson={lesson} practiseOnly part="words">{t("wl.title")}</ListHeading>
                  <ListsEditor
                    value={form.word_list}
                    onChange={choose("word_list")}
                    Editor={WordListEditor}
                    has={hasWordList}
                    addLabel="wl.add"
                    removeLabel="wl.remove"
                  />
                  <WordListsView value={form.word_list} />
                </div>
              ),
            },
            {
              key: "sentences",
              label: t("sl.title"),
              count: sentencesForLists(form.sentence_list).length,
              body: () => (
                <div className="lp-section">
                  <ListHeading lesson={lesson} practiseOnly part="sentences">{t("sl.title")}</ListHeading>
                  <ListsEditor
                    value={form.sentence_list}
                    onChange={choose("sentence_list")}
                    Editor={SentenceListEditor}
                    has={hasSentenceList}
                    addLabel="sl.add"
                    removeLabel="sl.remove"
                  />
                  <SentenceListsView value={form.sentence_list} />
                </div>
              ),
            },
            {
              key: "files",
              label: t("files.title"),
              count: (lesson.attachments || []).length,
              body: () => (
                <div className="lp-section">
                  <h4>{t("files.title")}</h4>
                  <LessonFiles
                    lessonId={lesson.id}
                    attachments={lesson.attachments}
                    canEdit
                    onChange={(attachments) => onSaved({ ...lesson, attachments })}
                  />
                </div>
              ),
            },
            {
              key: "plan",
              label: t("lc.tabPlan"),
              count: (students || []).length,
              body: () => (
                <div className="lp-section">
                  <h4>{t("lp.plan")}</h4>
                  {allStudents.length ? (
                    <div className="lp-row">
                      <select value={planFor} onChange={(e) => setPlanFor(e.target.value)} aria-label={t("lp.student")}>
                        <option value="">{t("lp.chooseStudent")}</option>
                        {allStudents.map((s) => (
                          <option key={s.id} value={s.id} disabled={planned.has(s.id)}>
                            {s.display_name || s.email}
                            {planned.has(s.id) ? t("lp.alreadyOn") : ""}
                          </option>
                        ))}
                      </select>
                      <button type="button" className="fb-btn-secondary" onClick={plan} disabled={!planFor}>
                        {t("lp.planButton")}
                      </button>
                    </div>
                  ) : (
                    <p className="dim lp-empty">{t("lp.noStudents")}</p>
                  )}
                  {message && <div className="note-ok">{message}</div>}
                </div>
              ),
            },
          ].filter(Boolean)}
        />
      )}

      {error && <div className="auth-error">{error}</div>}

      {editing && <SaveStatus status={autosave.status} error={autosave.error} />}

      {editing && (
        <div className="lp-actions">
          <button className="lp-danger" onClick={remove}>
            {t("lp.deleteLesson")}
          </button>
        </div>
      )}
      {deleting && <DeleteLessonDialog lesson={lesson} onClose={() => setDeleting(false)} onDeleted={onDeleted} />}
    </Dialog>
  );
}
