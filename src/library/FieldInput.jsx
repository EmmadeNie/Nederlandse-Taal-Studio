import { useState } from "react";
import { useI18n } from "../i18n/context";
import { getItem, topics, words, sentences, exercises, videos } from "../data";
import { LevelBadge } from "../components/Badges";
import { ArrowDown, ArrowUp, X } from "../icons";
import { thumbnailUrl, youTubeId } from "../editor/videoCards";
import { itemLabel } from "./fields";
import RichEditor from "../editor/RichEditor";

const LISTS = { word: words, sentence: sentences, topic: topics, exercise: exercises, video: videos };

/** A pasted YouTube link (any form) or a bare id → the id; anything else stays as typed. */
const toYouTubeId = (text) => {
  const v = text.trim();
  return youTubeId(v) || youTubeId(`https://youtu.be/${v}`) || v;
};

/** ISO time ↔ the value of <input type="datetime-local"> (local time, minutes). */
const pad = (n) => String(n).padStart(2, "0");
const toLocalInput = (iso) => {
  const d = iso ? new Date(iso) : null;
  if (!d || Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const fromLocalInput = (value) => (value ? new Date(value).toISOString() : "");

/**
 * One field of the item editor. onChange(value) updates the draft; onCommit(value)
 * saves: text fields commit when you leave them, choices right away.
 */
export default function FieldInput({ field, value, onChange, onCommit, errors = [] }) {
  const { t } = useI18n();
  const label = t(field.label);
  const optionText = (v) => (field.optionLabel ? field.optionLabel(t, v) : v);
  const choose = (v) => {
    onChange(v);
    onCommit(v);
  };

  let control;
  switch (field.kind) {
    case "text":
      control = (
        <input value={value ?? ""} onChange={(e) => onChange(e.target.value)} onBlur={() => onCommit()} />
      );
      break;
    case "textarea":
    case "markdown":
      control = (
        <textarea
          rows={field.kind === "markdown" ? 8 : 3}
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value)}
          onBlur={() => onCommit()}
        />
      );
      break;
    case "rich":
      control = <RichEditor value={value} onChange={onChange} onBlur={() => onCommit()} label={label} />;
      break;
    case "number":
      control = (
        <input
          type="number"
          min={field.min}
          max={field.max}
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value === "" ? "" : Number(e.target.value))}
          onBlur={() => onCommit()}
        />
      );
      break;
    case "select":
      // A field with a default (e.g. a topic's category) shows it and has no empty choice.
      control = (
        <select value={value ?? field.default ?? ""} onChange={(e) => choose(e.target.value)}>
          {!field.default && <option value="">—</option>}
          {field.options.map((v) => (
            <option key={v} value={v}>
              {optionText(v)}
            </option>
          ))}
        </select>
      );
      break;
    case "topic":
      control = (
        <select value={value ?? ""} onChange={(e) => choose(e.target.value)}>
          <option value="">—</option>
          {topics.map((tp) => (
            <option key={tp.id} value={tp.id}>
              {tp.introducedAtLevel} · {tp.title}
            </option>
          ))}
        </select>
      );
      break;
    case "multi": {
      const list = value || [];
      control = (
        <div className="ie-chips" role="group" aria-label={label}>
          {field.options.map((v) => (
            <button
              key={v}
              type="button"
              className="ie-chip"
              aria-pressed={list.includes(v)}
              onClick={() => choose(list.includes(v) ? list.filter((x) => x !== v) : [...list, v])}
            >
              {optionText(v)}
            </button>
          ))}
        </div>
      );
      break;
    }
    case "youtube": {
      const id = value || "";
      control = (
        <span className="ie-youtube">
          <input
            value={id}
            spellCheck={false}
            placeholder={t("f.youtubePlaceholder")}
            onChange={(e) => onChange(toYouTubeId(e.target.value))}
            onBlur={() => onCommit()}
          />
          {/^[\w-]{11}$/.test(id) && <img src={thumbnailUrl(id)} alt="" className="ie-youtube-thumb" />}
        </span>
      );
      break;
    }
    case "datetime":
      control = (
        <input
          type="datetime-local"
          value={toLocalInput(value)}
          onChange={(e) => onChange(fromLocalInput(e.target.value))}
          onBlur={() => onCommit()}
        />
      );
      break;
    case "refs": {
      const list = value || [];
      const move = (i, step) => {
        const next = [...list];
        [next[i], next[i + step]] = [next[i + step], next[i]];
        choose(next);
      };
      control = (
        <div className="ie-refs" role="group" aria-label={label}>
          {list.length > 0 && (
            <ul>
              {list.map((id, i) => (
                <li key={id}>
                  {/* A video says what it is: Short, Teaser or Les (and NL for a Dutch one). */}
                  {getItem(id)?.youtubeId && (
                    <span className={`ie-ref-kind is-${getItem(id).kind}`}>
                      {t(`video.kind.${getItem(id).kind}`)}
                      {getItem(id).lang === "nl" && " · NL"}
                    </span>
                  )}
                  <span>{itemLabel(getItem(id)) || id}</span>
                  {field.ordered && (
                    <>
                      <button
                        type="button"
                        className="board-icon-btn"
                        disabled={i === 0}
                        aria-label={t("ie.moveUp", { name: itemLabel(getItem(id)) || id })}
                        onClick={() => move(i, -1)}
                      >
                        <ArrowUp />
                      </button>
                      <button
                        type="button"
                        className="board-icon-btn"
                        disabled={i === list.length - 1}
                        aria-label={t("ie.moveDown", { name: itemLabel(getItem(id)) || id })}
                        onClick={() => move(i, 1)}
                      >
                        <ArrowDown />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    className="board-icon-btn"
                    aria-label={t("ie.removeRef", { name: itemLabel(getItem(id)) || id })}
                    onClick={() => choose(list.filter((x) => x !== id))}
                  >
                    <X />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <ItemPicker type={field.refType} exclude={list} onPick={(item) => choose([...list, item.id])} />
        </div>
      );
      break;
    }
    case "json":
      control = <JsonField value={value} onCommit={choose} empty={field.empty ?? {}} />;
      break;
    default:
      control = null;
  }

  // One control: a real <label> around it. Chip groups and lists name themselves.
  const Wrapper = ["multi", "refs", "rich"].includes(field.kind) ? "div" : "label";
  return (
    <Wrapper className={`fb-field ie-field ie-${field.kind}`}>
      <span>{label}</span>
      {control}
      {field.hint && <span className="dim ie-hint">{t(field.hint)}</span>}
      {errors.map((msg, i) => (
        <span key={i} className="ie-error" role="alert">
          {msg}
        </span>
      ))}
    </Wrapper>
  );
}

/** JSON object as text; saved when valid. */
function JsonField({ value, onCommit, empty = {} }) {
  const { t } = useI18n();
  const [text, setText] = useState(() => JSON.stringify(value ?? empty, null, 2));
  const [bad, setBad] = useState(false);
  return (
    <>
      <textarea
        rows={5}
        className="ie-json"
        value={text}
        spellCheck={false}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => {
          try {
            const parsed = JSON.parse(text || JSON.stringify(empty));
            setBad(false);
            // An empty list means "no parts": leave the field out.
            onCommit(Array.isArray(parsed) && !parsed.length ? null : parsed);
          } catch {
            setBad(true);
          }
        }}
      />
      {bad && <span className="ie-error">{t("val.json")}</span>}
    </>
  );
}

/** Search an item of a type and pick it. */
export function ItemPicker({ type, exclude = [], onPick, label, filter }) {
  const { t } = useI18n();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0); // highlighted result: Enter picks it
  const q = query.trim().toLowerCase();
  const results = q
    ? (LISTS[type] || [])
        .filter((item) => !exclude.includes(item.id) && (!filter || filter(item)))
        .filter((item) =>
          `${itemLabel(item)} ${item.en || ""} ${item.titleEn || ""} ${(item.grammarTags || []).join(" ")} ${item.id}`
            .toLowerCase()
            .includes(q)
        )
        .slice(0, 8)
    : [];
  return (
    <div className="ie-picker">
      <input
        type="search"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            if (!results.length) return;
            e.preventDefault();
            const step = e.key === "ArrowDown" ? 1 : -1;
            setActive((i) => (i + step + results.length) % results.length);
          } else if (e.key === "Enter") {
            // Never submit a surrounding form; pick the highlighted (first) result.
            e.preventDefault();
            const item = results[Math.min(active, results.length - 1)];
            if (!item) return;
            onPick(item);
            setQuery("");
            setActive(0);
          }
        }}
        placeholder={label || t(`ie.search.${type}`)}
        aria-label={label || t(`ie.search.${type}`)}
      />
      {results.length > 0 && (
        <ul className="ll-list">
          {results.map((item, i) => (
            <li key={item.id}>
              <button
                type="button"
                className={i === Math.min(active, results.length - 1) ? "is-active" : undefined}
                onMouseEnter={() => setActive(i)}
                onClick={() => {
                  onPick(item);
                  setQuery("");
                }}
              >
                <span>
                  {itemLabel(item)} {item.en && <span className="dim">· {item.en}</span>}
                </span>
                {item.youtubeId && <span className="dim">{t(`video.kind.${item.kind}`)}</span>}
                {(item.introducedAtLevel || item.level) && <LevelBadge level={item.introducedAtLevel || item.level} />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
