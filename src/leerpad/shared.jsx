import { useEffect, useRef, useState } from "react";
import { LevelBadge, Tag } from "../components/Badges";

import { LEVELS } from "./util";
import { translate, useI18n } from "../i18n/context";
import { ArrowSquareOut, CaretDown, ICONS, X } from "../icons";
import { LabelChips, LabelFilter } from "./Labels";
import { HoverAlt, otherLang } from "./HoverAlt";
import { knownTopics } from "./grammarTopics";
import { topicText } from "../components/topicLang";

/** Icon + text in a card's meta row (links, files, note). Renders nothing without text. */
export function MetaItem({ icon: Icon, children }) {
  if (children == null || children === false || children === "") return null;
  return (
    <span className="board-meta-item">
      <Icon aria-hidden="true" /> {children}
    </span>
  );
}

/** Level + labels (+ optional kind, e.g. "Zijpad"). Zijpaden may still carry free-text categories. */
export function Chips({ level, labelIds = [], categories = [], kind }) {
  const { t, lang } = useI18n();
  return (
    <div className="board-card-chips">
      {level ? (
        <LevelBadge level={level} />
      ) : (
        <span className="tag dim">
          <HoverAlt main={t("level.noneTag")} alt={translate(otherLang(lang), "level.noneTag")} />
        </span>
      )}
      <LabelChips ids={labelIds} />
      {categories.map((c) => (
        <Tag key={c}>{c}</Tag>
      ))}
      {kind && (
        <span className="board-kind">
          {kind === t("kind.zijpad") && <ICONS.zijpad aria-hidden="true" />}{" "}
          <HoverAlt main={kind} alt={translate(otherLang(lang), kind === t("kind.zijpad") ? "kind.zijpad" : "kind.stap")} />
        </span>
      )}
    </div>
  );
}

/** Title + labels, shared by lesson and step cards. */
export function CardBody({ title, altTitle, level, labelIds, categories, kind, meta }) {
  return (
    <>
      <div className="board-card-title">
        <HoverAlt main={title} alt={altTitle} />
      </div>
      <Chips level={level} labelIds={labelIds} categories={categories} kind={kind} />
      {meta && <div className="board-card-meta">{meta}</div>}
    </>
  );
}

// Open dialogs, newest last: Escape closes only the top one (a topic opened from a lesson).
const openDialogs = [];

/** Modal dialog in the same style as the feedback dialog. */
export function Dialog({ title, onClose, children, wide }) {
  const { t } = useI18n();
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);
  useEffect(() => {
    const me = {};
    openDialogs.push(me);
    const onKey = (e) => e.key === "Escape" && openDialogs.at(-1) === me && closeRef.current();
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      openDialogs.splice(openDialogs.indexOf(me), 1);
    };
  }, []);
  return (
    <div className="fb-overlay" onClick={onClose}>
      <div
        className={`fb-dialog lp-dialog ${wide ? "is-wide" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="fb-dialog-header">
          <h3>{title}</h3>
          <button className="fb-close" onClick={onClose} aria-label={t("common.close")}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** Read-only list of links; extras are marked as "only for this student". */
export function LinkList({ links = [], extras = [] }) {
  const { t } = useI18n();
  if (!links.length && !extras.length) {
    return <p className="dim lp-empty">{t("lp.noLinks")}</p>;
  }
  return (
    <ul className="lp-links">
      {links.map((l, i) => (
        <li key={"l" + i}>
          <a href={l.url} target="_blank" rel="noopener noreferrer">
            <ArrowSquareOut aria-hidden="true" /> {l.label || l.url}
          </a>
        </li>
      ))}
      {extras.map((l, i) => (
        <li key={"e" + i} className="is-extra">
          <a href={l.url} target="_blank" rel="noopener noreferrer">
            <ArrowSquareOut aria-hidden="true" /> {l.label || l.url}
          </a>
          <span className="dim">{t("lp.extraOnly")}</span>
        </li>
      ))}
    </ul>
  );
}

/** Editable list of { label, url } links. */
export function LinksEditor({ value, onChange, addLabel }) {
  const { t } = useI18n();
  const [label, setLabel] = useState("");
  const [url, setUrl] = useState("");
  const [error, setError] = useState(null);

  const add = () => {
    const u = url.trim();
    if (!/^https?:\/\/\S+$/.test(u)) {
      setError(t("links.invalid"));
      return;
    }
    onChange([...value, { label: label.trim() || u, url: u }]);
    setLabel("");
    setUrl("");
    setError(null);
  };

  return (
    <div className="lp-links-editor">
      {value.length > 0 && (
        <ul className="lp-links">
          {value.map((l, i) => (
            <li key={i}>
              <a href={l.url} target="_blank" rel="noopener noreferrer">
                <ArrowSquareOut aria-hidden="true" /> {l.label || l.url}
              </a>
              <button
                type="button"
                className="board-icon-btn"
                aria-label={t("links.remove", { name: l.label })}
                onClick={() => onChange(value.filter((_, j) => j !== i))}
              >
                <X />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="lp-row">
        <input
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder={t("links.labelPh")}
          aria-label={t("links.labelAria")}
        />
        <input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://…"
          aria-label={t("links.urlAria")}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
        />
        <button type="button" className="fb-btn-secondary" onClick={add}>
          {addLabel || t("links.add")}
        </button>
      </div>
      {error && <div className="auth-error">{error}</div>}
    </div>
  );
}

/** Search + level (+ label, + grammar topic) filter used above both boards. */
export function BoardFilters({ search, setSearch, level, setLevel, label, setLabel, topic, setTopic, topicIds, placeholder }) {
  const { t } = useI18n();
  return (
    <div className="filters lp-filters">
      <input
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder={placeholder}
        aria-label={t("common.search")}
      />
      <select value={level} onChange={(e) => setLevel(e.target.value)} aria-label={t("lp.level")}>
        <option value="">{t("level.all")}</option>
        {LEVELS.map((l) => (
          <option key={l} value={l}>
            {l}
          </option>
        ))}
        <option value="none">{t("level.none")}</option>
      </select>
      {setLabel && <LabelFilter value={label} onChange={setLabel} />}
      {setTopic && <TopicFilter value={topic} onChange={setTopic} ids={topicIds} />}
    </div>
  );
}

/** Pick grammar topics (of those in ids) from a searchable list; a card shows when it has any of them. */
function TopicFilter({ value, onChange, ids }) {
  const { t, lang } = useI18n();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [alignRight, setAlignRight] = useState(false); // open leftwards when the list would run off screen
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e) => !ref.current?.contains(e.target) && setOpen(false);
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const options = knownTopics(ids)
    .map((topic) => ({ id: topic.id, title: topicText(topic, lang).title }))
    .sort((a, b) => a.title.localeCompare(b.title, lang));
  if (!options.length) return null;

  const q = query.trim().toLowerCase();
  const shown = q ? options.filter((o) => o.title.toLowerCase().includes(q)) : options;
  const toggle = (id) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);
  const summary =
    value.length === 0
      ? t("topics.all")
      : value.length === 1
        ? options.find((o) => o.id === value[0])?.title || t("topics.count", { n: 1 })
        : t("topics.count", { n: value.length });

  return (
    <div className="topic-filter" ref={ref}>
      <button
        type="button"
        className={`topic-filter-btn ${value.length ? "is-on" : ""}`}
        aria-haspopup="true"
        aria-expanded={open}
        title={t("lp.topicShort")}
        onClick={() => {
          const box = ref.current?.getBoundingClientRect();
          setAlignRight(Boolean(box && box.left + 300 > window.innerWidth - 8));
          setOpen((o) => !o);
        }}
      >
        <span>{summary}</span>
        <CaretDown size={12} />
      </button>
      {open && (
        <div className={`topic-filter-pop ${alignRight ? "is-right" : ""}`}>
          <input
            type="search"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("topics.search")}
            aria-label={t("topics.search")}
          />
          <ul>
            {shown.map((o) => (
              <li key={o.id}>
                <label>
                  <input type="checkbox" checked={value.includes(o.id)} onChange={() => toggle(o.id)} />
                  <span>{o.title}</span>
                </label>
              </li>
            ))}
            {!shown.length && <li className="dim">{t("topics.noMatch")}</li>}
          </ul>
          {value.length > 0 && (
            <button type="button" className="topic-filter-clear" onClick={() => onChange([])}>
              {t("topics.clear")}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

