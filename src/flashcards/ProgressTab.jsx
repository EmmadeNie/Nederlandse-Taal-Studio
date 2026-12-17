import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../auth/context";
import { useI18n } from "../i18n/context";
import { navigate } from "../hooks/useRoute";
import { pathFor } from "../routes";
import { supabase } from "../lib/supabase";
import { labelName, useLabels } from "../leerpad/labelStore";
import { Check, ICONS, Plus } from "../icons";
import { cardOf, deckTitle, itemsOf, lessonTitle, PARTS } from "./cards";
import { addDeck, useDecks } from "./store";
import { listStudents } from "../leerpad/api";
import { deckKinds, filterRows, groupByLabel, inProgramOrder, levelTotals, progressRows } from "./progress";

const LeerpadIcon = ICONS.leerpad;

const LESSON = "id, lane_id, position, title, title_en, level, label_ids, word_list, sentence_list, verb_ids";

function check({ data, error }) {
  if (error) throw new Error(error.message);
  return data;
}

/** The whole lesprogramma in order, and (for a student) the lessons on their leerpad. */
async function loadProgram(profileId, isStudent) {
  const [lanes, lessons, steps] = await Promise.all([
    supabase.from("lesson_lanes").select("id, position").then(check),
    supabase.from("lessons").select(LESSON).then(check),
    isStudent
      ? supabase.from("steps").select("lesson_id").eq("student_id", profileId).not("lesson_id", "is", null).then(check)
      : [],
  ]);
  return { lessons: inProgramOrder(lanes, lessons), leerpad: new Set(steps.map((s) => s.lesson_id)) };
}

/** The level to open on: the first with decks still to do (on the leerpad when there are some there). */
function startLevel(totals) {
  const open = totals.find((l) => l.total > l.done);
  return (open || totals.find((l) => l.total) || totals[0]).level;
}

/**
 * Voortgang in Mijn flashcards: per level how many decks are done, and per
 * lesson (grouped by label) a cell per deck: add it, see how far it is, or
 * a tick. A deck is one part of a lesson and has the lesson's level.
 */
export default function ProgressTab() {
  const { t, lang } = useI18n();
  const { profile, role } = useAuth();
  const isDocent = role === "docent";
  // The docent can look at a student's Voortgang (only looking: nothing changes for them).
  const [students, setStudents] = useState([]);
  const [viewId, setViewId] = useState(null);
  const viewed = viewId ? students.find((s) => s.id === viewId) : null;
  const ownerId = viewed ? viewed.id : profile.id;
  const readOnly = !!viewed;
  const isStudent = role === "leerling" || readOnly;
  const decks = useDecks(ownerId);
  const labels = useLabels();
  const [program, setProgram] = useState(null);
  const [error, setError] = useState(null);
  const [level, setLevel] = useState(null);
  const [filter, setFilter] = useState("all");
  const [onlyLeerpad, setOnlyLeerpad] = useState(false);
  const [busy, setBusy] = useState(null);

  useEffect(() => {
    if (isDocent) listStudents().then(setStudents).catch(() => {});
  }, [isDocent]);

  useEffect(() => {
    loadProgram(ownerId, isStudent)
      .then((p) => setProgram({ ...p, ownerId }))
      .catch((e) => setError(e.message));
  }, [ownerId, isStudent]);

  const ready = program && program.ownerId === ownerId ? program : null; // not the previous student's
  const lessonMap = useMemo(() => new Map((program?.lessons || []).map((l) => [l.id, l])), [program]);
  const allRows = useMemo(
    () => (ready && decks ? progressRows(ready.lessons, decks, ready.leerpad) : null),
    [ready, decks]
  );

  // Students the docent teaches first, then the others.
  const picker = isDocent && students.length > 0 && (
    <div className="pg-viewas">
      <label>
        {t("pg.viewAs")}{" "}
        <select value={viewId || ""} onChange={(e) => {
            setViewId(e.target.value || null);
            setLevel(null);
          }}>
          <option value="">{t("pg.viewAsMe")}</option>
          {[true, false].map((inLes) => {
            const list = students.filter((s) => !!s.in_les === inLes);
            return (
              list.length > 0 && (
                <optgroup key={String(inLes)} label={inLes ? t("pg.inLes") : t("pg.otherStudents")}>
                  {list.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.display_name || s.email}
                    </option>
                  ))}
                </optgroup>
              )
            );
          })}
        </select>
      </label>
      {viewed && <p className="pg-viewas-note">{t("pg.viewingNote", { name: viewed.display_name || viewed.email })}</p>}
    </div>
  );

  if (error) return <div className="lp-error">{error}</div>;
  if (!allRows)
    return (
      <div className="pg">
        {picker}
        <p className="dim">{t("common.loading")}</p>
      </div>
    );

  const hasLeerpad = isStudent && program.leerpad.size > 0;
  const rows = onlyLeerpad && hasLeerpad ? allRows.filter((r) => r.onLeerpad) : allRows;
  const totals = levelTotals(rows);
  const current = level || startLevel(totals);
  const atLevel = rows.filter((r) => r.lesson.level === current);
  const shown = filterRows(atLevel, filter);
  const groups = groupByLabel(shown, labels);
  const without = program.lessons.filter(
    (l) => l.level === current && (!onlyLeerpad || program.leerpad.has(l.id)) && !allRows.some((r) => r.lesson === l)
  ).length;

  const cardsOf = (deck) => itemsOf(deck.source, lessonMap).map(cardOf);

  const add = async (lesson, part) => {
    setBusy(`${lesson.id}:${part}`);
    try {
      await addDeck(profile.id, { lesson: lesson.id, part }, deckTitle(lesson, part, t, lang));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="pg">
      {picker}
      <div className="pg-levels">
        {totals.map((lv) => {
          const pct = lv.total ? Math.round((lv.done / lv.total) * 100) : 0;
          return (
            <button
              key={lv.level}
              type="button"
              className={`pg-level lvl-${lv.level} ${lv.level === current ? "is-on" : ""}`}
              aria-pressed={lv.level === current}
              onClick={() => setLevel(lv.level)}
            >
              <span className="pg-level-head">
                <span className={`level-badge ${lv.level}`}>{lv.level}</span>
                {lv.total > 0 && <span className="dim">{pct}%</span>}
              </span>
              <span className="pg-level-line">
                {lv.total ? t("pg.decksDone", { done: lv.done, total: lv.total }) : t("pg.noDecks")}
              </span>
              <span className="pg-bar" aria-hidden="true">
                <span style={{ width: `${pct}%` }} />
              </span>
              <span className="pg-level-sub dim">{lv.added ? t("pg.busy", { n: lv.added }) : " "}</span>
            </button>
          );
        })}
      </div>

      <div className="pg-controls">
        <div className="pg-seg" role="group" aria-label={t("pg.filter")}>
          {["all", "todo", "done"].map((f) => (
            <button key={f} type="button" aria-pressed={filter === f} className={filter === f ? "is-on" : ""} onClick={() => setFilter(f)}>
              {t(`pg.filter.${f}`)}
            </button>
          ))}
        </div>
        {hasLeerpad && (
          <label className="pg-switch">
            <input type="checkbox" checked={onlyLeerpad} onChange={(e) => setOnlyLeerpad(e.target.checked)} />
            <span className="pg-switch-track" aria-hidden="true" />
            {readOnly ? t("pg.onlyTheirLeerpad") : t("pg.onlyLeerpad")}
          </label>
        )}
      </div>

      <div className="pg-legend dim">
        <span>
          <Check weight="bold" className="pg-tick" aria-hidden="true" /> {t("pg.legend.done")}
        </span>
        <span>
          <span className="pg-pip is-on" />
          <span className="pg-pip" /> {t("pg.legend.busy")}
        </span>
        <span>
          <Plus aria-hidden="true" /> {t("pg.legend.new")}
        </span>
        <span>— {t("pg.legend.none")}</span>
      </div>

      {groups.length === 0 ? (
        <div className="pg-empty">{atLevel.length ? t(`pg.empty.${filter}`) : t("pg.empty.level", { level: current })}</div>
      ) : (
        groups.map(({ label, rows: list }) => (
          <section key={label?.id || "none"} className="pg-group">
            <h3 className={`pg-group-head ${label ? `label-${label.color}` : ""}`}>
              <span className="pg-dot" aria-hidden="true" />
              {label ? labelName(label, lang) : t("pg.noLabel")}
              <span className="dim pg-group-count">
                {t("pg.decksDone", {
                  done: list.reduce((n, r) => n + r.done, 0),
                  total: list.reduce((n, r) => n + r.total, 0),
                })}
              </span>
            </h3>
            <div className="pg-scroll">
              <table className="pg-table">
                <thead>
                  <tr>
                    <th>{t("pg.col.lesson")}</th>
                    {PARTS.map((p) => (
                      <th key={p}>{t(`fc.part.${p}`)}</th>
                    ))}
                    <th className="pg-col-done">{t("pg.col.done")}</th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((r) => (
                    <tr key={r.lesson.id}>
                      <td>
                        <span className={`pg-lesson ${r.done === r.total ? "is-done" : ""}`}>{lessonTitle(r.lesson, lang)}</span>
                        {r.onLeerpad && (
                          <span className="pg-on-leerpad dim">
                            <LeerpadIcon aria-hidden="true" /> {readOnly ? t("pg.onTheirLeerpad") : t("pg.onLeerpad")}
                          </span>
                        )}
                      </td>
                      {PARTS.map((part) => (
                        <td key={part}>
                          <Cell
                            cell={r.cells[part]}
                            name={deckTitle(r.lesson, part, t, lang)}
                            busy={busy === `${r.lesson.id}:${part}`}
                            onAdd={() => add(r.lesson, part)}
                            readOnly={readOnly}
                            cardsOf={cardsOf}
                            t={t}
                          />
                        </td>
                      ))}
                      <td className="pg-col-done">
                        {r.done === r.total ? (
                          <span className="pg-lesson-done" role="img" aria-label={t("pg.lessonDone")}>
                            <Check weight="bold" />
                          </span>
                        ) : (
                          <span className="dim">
                            {r.done}/{r.total}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ))
      )}

      {without > 0 && <p className="dim pg-without">{t("pg.without", { n: without, level: current })}</p>}
    </div>
  );
}

/**
 * One deck of a lesson: "—" (the lesson has none), "+ Toevoegen", how far
 * (a pip per kind of practice) or "Af". An added deck opens to practise.
 */
function Cell({ cell, name, busy, onAdd, readOnly, cardsOf, t }) {
  if (!cell) return <span className="pg-none" aria-label={t("pg.legend.none")}>—</span>;
  if (readOnly) return <ReadOnlyCell cell={cell} cardsOf={cardsOf} t={t} />;
  if (cell.state === "new") {
    return (
      <button type="button" className="pg-cell is-new" onClick={onAdd} disabled={busy} title={t("fc.addHint")} aria-label={t("pg.addAria", { name })}>
        <Plus aria-hidden="true" /> {t("pg.add")}
      </button>
    );
  }
  const deck = cell.decks.find((d) => d.source.index == null) || cell.decks[0];
  const open = () => navigate(pathFor("flashcards", deck.id));
  if (cell.state === "done") {
    return (
      <button type="button" className="pg-cell is-done" onClick={open} title={t("pg.practiseAgain")} aria-label={t("pg.doneAria", { name })}>
        <Check weight="bold" aria-hidden="true" /> {t("pg.done")}
      </button>
    );
  }
  const kinds = deckKinds(deck, cardsOf);
  const doneKinds = new Set(deck.done_kinds || []);
  const n = kinds.filter((k) => doneKinds.has(k.kind)).length;
  return (
    <button
      type="button"
      className="pg-cell is-added"
      onClick={open}
      title={t("pg.practise")}
      aria-label={t("pg.busyAria", { name, done: n, total: kinds.length })}
    >
      <span className="pg-pips" aria-hidden="true">
        {kinds.map((k) => (
          <span key={k.kind} className={`pg-pip ${doneKinds.has(k.kind) ? "is-on" : ""}`} />
        ))}
      </span>
      {t("pg.kindsDone", { done: n, total: kinds.length })}
    </button>
  );
}

/** The same cell when the docent looks at a student's Voortgang: nothing to click. */
function ReadOnlyCell({ cell, cardsOf, t }) {
  if (cell.state === "new") {
    return (
      <span className="pg-static-new" role="img" aria-label={t("pg.legend.new")} title={t("pg.legend.new")}>
        <Plus />
      </span>
    );
  }
  if (cell.state === "done") {
    return (
      <span className="pg-cell is-done is-static">
        <Check weight="bold" aria-hidden="true" /> {t("pg.done")}
      </span>
    );
  }
  const deck = cell.decks.find((d) => d.source.index == null) || cell.decks[0];
  const kinds = deckKinds(deck, cardsOf);
  const doneKinds = new Set(deck.done_kinds || []);
  const n = kinds.filter((k) => doneKinds.has(k.kind)).length;
  return (
    <span className="pg-cell is-added is-static">
      <span className="pg-pips" aria-hidden="true">
        {kinds.map((k) => (
          <span key={k.kind} className={`pg-pip ${doneKinds.has(k.kind) ? "is-on" : ""}`} />
        ))}
      </span>
      {t("pg.kindsDone", { done: n, total: kinds.length })}
    </span>
  );
}
