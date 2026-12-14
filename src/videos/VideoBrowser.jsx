import { useEffect, useState } from "react";
import { useI18n } from "../i18n/context";
import { useAuth } from "../auth/context";
import { useContentVersion } from "../data/useContent";
import { LEVELS, getItem, topics, videos } from "../data";
import { isPublished, levelFeed, programTopicOrder, videoLevel } from "../data/videos";
import { supabase } from "../lib/supabase";
import { youTubeId } from "../editor/videoCards";
import { useUrlParams } from "../hooks/useUrlParams";
import { navigate } from "../hooks/useRoute";
import { PATHS } from "../routes";
import { EditItemButton } from "../library/ItemEditing";
import ItemDialog from "../library/ItemDialog";
import { newItem } from "../library/fields";
import { topicText } from "../components/topicLang";
import { Play, Plus } from "../icons";
import VideoPlayer from "./VideoPlayer";
import { VideoThumb } from "./VideoThumbs";
import { useSeesScheduled } from "./util";
import "./videos.css";

/** The topics in lesprogramma order (lanes, then lessons, then their topics). */
async function loadTopicOrder() {
  const [lanes, lessons] = await Promise.all([
    supabase.from("lesson_lanes").select("id, position"),
    supabase.from("lessons").select("lane_id, position, topic_ids"),
  ]);
  if (lanes.error || lessons.error) return [];
  return programTopicOrder(lanes.data, lessons.data);
}

const topicById = (id) => getItem(id);

/**
 * The video's title on YouTube, without the " | Dutch grammar A2 | Taal Studio"
 * tail and #hashtags; null when YouTube does not show it (private, scheduled, gone).
 */
async function youTubeTitle(id) {
  try {
    const res = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`);
    if (!res.ok) return null;
    const { title } = await res.json();
    return (title || "").split(" | ")[0].replace(/(\s#[\p{L}\d_]+)+\s*$/u, "").trim() || null;
  } catch {
    return null;
  }
}

/**
 * Bibliotheek → Video's: every video, per level in watching order (the order
 * of the lesprogramma), with "Alles van A1 afspelen". ?level=A1 shows one level.
 * The docent adds a video by pasting a YouTube link.
 */
export default function VideoBrowser() {
  const { t } = useI18n();
  useContentVersion();
  const { level: levelParam } = useUrlParams();
  const level = LEVELS.includes(levelParam) ? levelParam : null;
  const all = useSeesScheduled();
  const [topicOrder, setTopicOrder] = useState([]);
  const [playing, setPlaying] = useState(null); // { list, start }

  useEffect(() => {
    loadTopicOrder().then(setTopicOrder);
  }, []);

  const shown = videos.filter((v) => all || isPublished(v));
  const grouped = new Map([...LEVELS, null].map((l) => [l, []]));
  shown.forEach((v) => grouped.get(videoLevel(v, topicById))?.push(v));
  const byLevel = new Map([...grouped].map(([l, list]) => [l, levelFeed(list, topics, topicOrder)]));

  const setLevel = (l) => navigate(PATHS.videos, { replace: true, search: l ? `?level=${l}` : "" });
  const sections = level ? [level] : [...LEVELS, null].filter((l) => byLevel.get(l).length);

  return (
    <div className="video-browser">
      <h2>{t("nav.videos")}</h2>
      <p className="dim">{t("videos.intro")}</p>
      <div className="topic-cats" role="group" aria-label={t("filter.level")}>
        {[null, ...LEVELS].map((l) => (
          <button key={l || "all"} type="button" aria-pressed={level === l} onClick={() => setLevel(l)}>
            {l || t("level.all")} <span className="dim">{l ? byLevel.get(l).length : shown.length}</span>
          </button>
        ))}
      </div>
      <AddVideo level={level} />
      {sections.length === 0 && <p className="dim">{t("videos.none")}</p>}
      {sections.map((l) => {
        const list = byLevel.get(l);
        return (
          <section key={l ?? "none"} className="video-level">
            <div className="video-level-head">
              <h3 className="topic-group-title">{l ?? t("level.none")}</h3>
              {list.length > 0 && (
                <button type="button" className="fb-btn-primary" onClick={() => setPlaying({ list, start: 0, from: `level:${l}` })}>
                  <Play weight="fill" aria-hidden="true" /> {l ? t("videos.playAll", { level: l }) : t("videos.playAllAny")}
                </button>
              )}
            </div>
            {list.length === 0 ? (
              <p className="dim">{t("videos.none")}</p>
            ) : (
              <div className="vt-grid">
                {list.map((video, i) => (
                  <VideoThumb key={video.id} video={video} onPlay={() => setPlaying({ list, start: i, from: `level:${l}` })}>
                    <VideoMeta video={video} />
                  </VideoThumb>
                ))}
              </div>
            )}
          </section>
        );
      })}
      {playing && <VideoPlayer list={playing.list} start={playing.start} from={playing.from} onClose={() => setPlaying(null)} />}
    </div>
  );
}

/** Under a thumbnail: its topics, and the docent's edit button. */
function VideoMeta({ video }) {
  const { t, lang } = useI18n();
  const names = (video.topicIds || []).map((id) => getItem(id)).filter(Boolean).map((tp) => topicText(tp, lang).title);
  return (
    <span className="vt-meta">
      <span className="dim">{names.length ? names.join(", ") : t("videos.noTopic")}</span>
      <EditItemButton item={video} />
    </span>
  );
}

/** Docent: paste a YouTube link (any form) → a new video, kind and level filled in. */
function AddVideo({ level }) {
  const { t } = useI18n();
  const isDocent = useAuth().role === "docent";
  const [text, setText] = useState("");
  const [error, setError] = useState(null);
  const [draft, setDraft] = useState(null);
  const [note, setNote] = useState(null);
  if (!isDocent) return null;

  const add = async (e) => {
    e.preventDefault();
    const value = text.trim();
    const id = youTubeId(value) || (/^[\w-]{11}$/.test(value) ? value : null);
    if (!id) {
      setError(t("videos.pasteBad"));
      return;
    }
    const existing = videos.find((v) => v.youtubeId === id);
    if (existing) {
      setError(t("videos.exists", { name: existing.title || existing.id }));
      return;
    }
    setError(null);
    setNote(null);
    setText("");
    const found = await youTubeTitle(id);
    if (!found) setNote(t("videos.notPublic"));
    // A /shorts/ link is a Short; a watch link most likely a full lesson. The docent can change it.
    const kind = /[?&]v=/.test(value) ? "lesson" : "short";
    setDraft(newItem("video", { youtubeId: id, kind, title: found || "", ...(level ? { level } : {}) }));
  };

  return (
    <>
      <form className="video-add" onSubmit={add}>
        <input
          type="url"
          inputMode="url"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={t("videos.paste")}
          aria-label={t("videos.paste")}
        />
        <button type="submit" className="fb-btn-secondary">
          <Plus aria-hidden="true" /> {t("videos.pasteButton")}
        </button>
      </form>
      {error && <p className="auth-error">{error}</p>}
      {note && <p className="dim">{note}</p>}
      {draft && <ItemDialog item={draft} type="video" onClose={() => setDraft(null)} />}
    </>
  );
}
