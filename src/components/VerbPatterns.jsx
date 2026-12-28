import { useMemo, useState } from "react";
import { useI18n } from "../i18n/context";
import data from "../data/strongVerbs.json";

/**
 * The overview of strong verbs by vowel pattern, for <div data-verbs> in an
 * explanation (see Markdown.jsx). data-verbs="" shows every group,
 * data-verbs="ij-ee-e,ie-oo-o" only those. With search and a practice mode
 * that hides the past and the participle until you tap them.
 */

const AUX = { h: "heeft", z: "is", hz: "heeft / is" };

/** "bl[ij]ven" → bl<mark>ij</mark>ven, the part that changes in the house colour. */
function Form({ text }) {
  return text.split(/(\[[^\]]+\])/).map((part, i) =>
    part.startsWith("[") ? (
      <span key={i} className="sw-v">
        {part.slice(1, -1)}
      </span>
    ) : (
      part
    )
  );
}

const plain = (s) => s.replace(/[[\]]/g, "").toLowerCase();

/** The ids in data-verbs, or every group when it is empty or names none we know. */
function verbGroups(only) {
  const ids = (only || "").split(",").map((s) => s.trim()).filter(Boolean);
  const picked = data.groups.filter((g) => ids.includes(g.id));
  return picked.length ? picked : data.groups;
}

export default function VerbPatterns({ only }) {
  const { t, lang } = useI18n();
  const groups = useMemo(() => verbGroups(only), [only]);
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(null); // one group id, or null for all
  const [practise, setPractise] = useState(false);
  const [open, setOpen] = useState(() => new Set());

  const title = (g) => g.title?.[lang] || g.title?.nl || g.pattern.join(" → ");
  const q = query.trim().toLowerCase();
  const visible = groups
    .filter((g) => !shown || g.id === shown)
    .map((g) => ({ ...g, rows: g.verbs.filter((v) => !q || v.some((f) => plain(f).includes(q))) }))
    .filter((g) => g.rows.length);

  const togglePractise = () => {
    setPractise(!practise);
    setOpen(new Set());
  };
  const reveal = (key) => {
    const next = new Set(open);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setOpen(next);
  };

  // A form that practice mode hides until it is tapped.
  const cell = (key, content) => {
    if (!practise) return <td>{content}</td>;
    const on = open.has(key);
    return (
      <td className="sw-hidden">
        <button type="button" className={on ? "sw-reveal on" : "sw-reveal"} aria-expanded={on} aria-label={on ? undefined : t("vp.reveal")} onClick={() => reveal(key)}>
          <span aria-hidden={!on}>{content}</span>
        </button>
      </td>
    );
  };

  return (
    // The topic card around an explanation folds on a click; clicks in here stay here.
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- only stops the click from reaching the card
    <div className="sw" onClick={(e) => e.stopPropagation()}>
      <div className="sw-tools">
        <input
          type="search"
          className="sw-search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("vp.search")}
          aria-label={t("vp.search")}
        />
        <button type="button" className="sw-toggle" aria-pressed={practise} onClick={togglePractise}>
          {practise ? t("vp.showAll") : t("vp.practise")}
        </button>
      </div>

      {groups.length > 1 && (
        <div className="sw-chips" role="group" aria-label={t("vp.patterns")}>
          <button type="button" aria-pressed={!shown} onClick={() => setShown(null)}>
            {t("vp.all")}
          </button>
          {groups.map((g) => (
            <button key={g.id} type="button" aria-pressed={shown === g.id} onClick={() => setShown(shown === g.id ? null : g.id)}>
              {title(g)}
            </button>
          ))}
        </div>
      )}

      {visible.map((g) => (
        <section key={g.id} className="sw-group">
          <div className="sw-hd">
            <h4>{title(g)}</h4>
            <span>{t("vp.count", { n: g.verbs.length })}</span>
          </div>
          <p className="sw-note">{g.note[lang] || g.note.nl}</p>
          <table className="sw-table">
            <thead>
              <tr>
                <th>{t("vp.inf")}</th>
                <th>{t("vp.past")}</th>
                <th>{t("vp.part")}</th>
                <th className="sw-en">{t("vp.en")}</th>
              </tr>
            </thead>
            <tbody>
              {g.rows.map(([inf, past, pastPl, part, en, aux]) => (
                <tr key={inf}>
                  <td className="sw-inf">
                    <Form text={inf} />
                    <small className="sw-en-inline">{en}</small>
                  </td>
                  {cell(`${g.id}/${inf}/past`, (
                    <>
                      <Form text={past} /> <span className="sw-pl">· <Form text={pastPl} /></span>
                    </>
                  ))}
                  {cell(`${g.id}/${inf}/part`, part ? (
                    <>
                      {aux && <span className="sw-aux">{AUX[aux]} </span>}
                      <Form text={part} />
                    </>
                  ) : (
                    "—"
                  ))}
                  <td className="sw-en">{en}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
      {!visible.length && <p className="sw-none">{t("vp.none")}</p>}
    </div>
  );
}
