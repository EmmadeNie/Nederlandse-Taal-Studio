import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../auth/context";
import { useI18n } from "../i18n/context";
import { navigate } from "../hooks/useRoute";
import { pathFor } from "../routes";
import { supabase } from "../lib/supabase";
import { labelName, useLabels } from "../leerpad/labelStore";
import { Check, ICONS, Plus } from "../icons";
import { cardOf, deckTitle, itemsOf, lessonTitle, PARTS } from "./cards";
import { addDeck } from "./store";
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
export default function ProgressTab({ decks }) {
  const { t, lang } = useI18n();
  const { profile, role } = useAuth();
  const isStudent = role === "leerling";
  const labels = useLabels();
  const [program, setProgram] = useState(null);
  const [error, setError] = useState(null);
  const [level, setLevel] = useState(null);
  const [filter, setFilter] = useState("all");
  const [onlyLeerpad, setOnlyLeerpad] = useState(false);
  const [busy, setBusy] = useState(null);

  useEffect(() => {
    loadProgram(profile.id, isStudent)
      .then(setProgram)
      .catch((e) => setError(e.message));
  }, [profile.id, isStudent]);

  const lessonMap = useMemo(() => new Map((program?.lessons || []).map((l) => [l.id, l])), [program]);
  const allRows = useMemo(
    () => (program && decks ? progressRows(program.lessons, decks, program.leerpad) : null),
    [program, decks]
  );

  if (error) return <div className="lp-error">{error}</div>;
  if (!allRows) return <p className="dim">{t("common.loading")}</p>;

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
            {t("pg.onlyLeerpad")}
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
                            <LeerpadIcon aria-hidden="true" /> {t("pg.onLeerpad")}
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
function Cell({ cell, name, busy, onAdd, cardsOf, t }) {
  if (!cell) return <span className="pg-none" aria-label={t("pg.legend.none")}>—</span>;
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
