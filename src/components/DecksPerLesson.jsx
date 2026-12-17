import { useEffect, useMemo, useState } from "react";
import { useI18n } from "../i18n/context";
import { useContentVersion } from "../data/useContent";
import { supabase } from "../lib/supabase";
import { labelName, useLabels } from "../leerpad/labelStore";
import { lessonTitle } from "../flashcards/cards";
import { LARGE, SMALL, SORTS, inProgramOrder, lessonStats, levelStats } from "../flashcards/progress";
import "../flashcards/flashcards.css";

const LESSON = "id, lane_id, position, title, title_en, level, label_ids, word_list, sentence_list, verb_ids";

function check({ data, error }) {
  if (error) throw new Error(error.message);
  return data;
}

/**
 * The lesprogramma, and anonymous use: which lessons are on leerpaden and in
 * lists. Only lesson ids and done dates are read, never who.
 */
async function loadAll() {
  const [lanes, lessons, steps, decks] = await Promise.all([
    supabase.from("lesson_lanes").select("id, position").then(check),
    supabase.from("lessons").select(LESSON).then(check),
    supabase.from("steps").select("lesson_id").not("lesson_id", "is", null).then(check),
    supabase.from("flashcard_decks").select("source, done_at").then(check),
  ]);
  return { lessons: inProgramOrder(lanes, lessons), steps, decks };
}

/**
 * Dashboard → Decks per les (docent): per level how many decks the
 * lesprogramma has, and per lesson the size of its words, sentences and
 * verbs, how many sentences only AI checked, and how much it is used.
 */
export default function DecksPerLesson() {
  const { t, lang } = useI18n();
  const version = useContentVersion();
  const labels = useLabels();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [level, setLevel] = useState("A1");
  const [sort, setSort] = useState("program");

  useEffect(() => {
    loadAll()
      .then(setData)
      .catch((e) => setError(e.message));
  }, []);

  const rows = useMemo(
    () => (data ? lessonStats(data.lessons, data.steps, data.decks) : null),
    // Content (sets, sentences) can load after the lessons: recount then.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, version]
  );

  if (error) return <div className="lp-error">{error}</div>;
  if (!rows) return <p className="dim">{t("common.loading")}</p>;

  const fmt = (n, digits = 0) => n.toLocaleString(lang === "en" ? "en-GB" : "nl-NL", { maximumFractionDigits: digits, minimumFractionDigits: digits });
  const withDecks = rows.filter((r) => r.decks > 0);
  const deckTotal = withDecks.reduce((n, r) => n + r.decks, 0);
  const levels = levelStats(rows);
  const shown = rows.filter((r) => (r.lesson.level || null) === level).sort(SORTS[sort]);
  const labelOf = (lesson) => labels.find((l) => (lesson.label_ids || []).includes(l.id));
  const sentenceTotal = rows.reduce((n, r) => n + r.sentences, 0);
  const checkedTotal = rows.reduce((n, r) => n + r.review.checked, 0);

  return (
    <div className="dl">
      <p className="dl-intro">
        {t("dl.intro", {
          with: withDecks.length,
          lessons: rows.length,
          decks: deckTotal,
          avg: fmt(withDecks.length ? deckTotal / withDecks.length : 0, 1),
        })}
      </p>

      <div className="pg-levels">
        {levels.map((lv) => (
          <button
            key={lv.level || "none"}
            type="button"
            className={`pg-level ${lv.level ? `lvl-${lv.level}` : ""} ${lv.level === level ? "is-on" : ""}`}
            aria-pressed={lv.level === level}
            onClick={() => setLevel(lv.level)}
          >
            <span className="pg-level-head">
              {lv.level ? <span className={`level-badge ${lv.level}`}>{lv.level}</span> : <span className="dim">{t("dl.noLevel")}</span>}
            </span>
            <span className="pg-level-line">{t("dl.decks", { n: lv.decks })}</span>
            <span className="pg-level-sub dim">{t("dl.lessonsWith", { with: lv.withDecks, lessons: lv.lessons })}</span>
            {lv.withDecks > 0 && <span className="pg-level-sub dim">{t("dl.avg", { avg: fmt(lv.decks / lv.withDecks, 1) })}</span>}
            <span className="pg-level-sub dim">{t("dl.checked", { checked: lv.checked, total: lv.sentences })}</span>
          </button>
        ))}
      </div>

      <div className="pg-controls">
        <label className="dl-sort">
          {t("dl.sort")}{" "}
          <select value={sort} onChange={(e) => setSort(e.target.value)}>
            {Object.keys(SORTS).map((s) => (
              <option key={s} value={s}>
                {t(`dl.sort.${s}`)}
              </option>
            ))}
          </select>
        </label>
        <div className="pg-legend dim">
          <span>
            <span className="dl-chip is-small">{t("dl.small")}</span> {t("dl.smallHint", { n: SMALL })}
          </span>
          <span>
            <span className="dl-chip is-large">{t("dl.large")}</span> {t("dl.largeHint", { n: LARGE })}
          </span>
          <span>
            <span className="dl-chip is-ai">{t("dl.aiOnly")}</span> {t("dl.aiHint")}
          </span>
        </div>
      </div>

      {shown.length === 0 ? (
        <div className="pg-empty">{t("dl.empty")}</div>
      ) : (
        <div className="pg-scroll">
          <table className="pg-table dl-table">
            <thead>
              <tr>
                <th>{t("pg.col.lesson")}</th>
                <th className="num">{t("fc.part.words")}</th>
                <th className="num">{t("fc.part.sentences")}</th>
                <th className="num">{t("fc.part.verbs")}</th>
                <th className="num">{t("dl.col.decks")}</th>
                <th className="num" title={t("dl.col.leerpadHint")}>{t("dl.col.leerpad")}</th>
                <th className="num" title={t("dl.col.listsHint")}>{t("dl.col.lists")}</th>
                <th className="num" title={t("dl.col.doneHint")}>{t("dl.col.done")}</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => {
                const label = labelOf(r.lesson);
                return (
                  <tr key={r.lesson.id} className={r.decks ? "" : "is-empty"}>
                    <td>
                      <span className={`dl-lesson ${label ? `label-${label.color}` : ""}`}>
                        <span className="pg-dot" aria-hidden="true" title={label ? labelName(label, lang) : undefined} />
                        {lessonTitle(r.lesson, lang)}
                      </span>
                    </td>
                    <Size n={r.words} t={t} />
                    <td className="num">
                      <SizeChip n={r.sentences} t={t} />
                      {r.sentences > 0 &&
                        (r.review.aiOnly === 0 ? (
                          <span className="dl-review is-checked">{t("dl.allChecked")}</span>
                        ) : (
                          <span className="dl-chip is-ai">
                            {r.review.aiOnly === r.sentences ? t("dl.aiOnly") : t("dl.nAiOnly", { n: r.review.aiOnly })}
                          </span>
                        ))}
                    </td>
                    <Size n={r.verbs} t={t} />
                    <td className="num">{r.decks || <span className="dim">—</span>}</td>
                    <td className="num">{r.onLeerpad || <span className="dim">0</span>}</td>
                    <td className="num">{r.inLists || <span className="dim">0</span>}</td>
                    <td className="num">{r.done || <span className="dim">0</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <p className="dim dl-foot">{t("dl.foot", { checked: checkedTotal, total: sentenceTotal })}</p>
    </div>
  );
}

function SizeChip({ n, t }) {
  if (!n) return <span className="dim">—</span>;
  return (
    <>
      {n}
      {n < SMALL && <span className="dl-chip is-small">{t("dl.small")}</span>}
      {n > LARGE && <span className="dl-chip is-large">{t("dl.large")}</span>}
    </>
  );
}

const Size = ({ n, t }) => (
  <td className="num">
    <SizeChip n={n} t={t} />
  </td>
);
