import { useAuth } from "../auth/context";
import { getItem } from "../data";
import { topicVideos } from "../data/videos";

/** Staff see scheduled videos too (marked); students only what is out. */
export const useSeesScheduled = () => useAuth().role !== "leerling";

/** "15 dec 19:30" in the UI language. */
export function scheduledLabel(video, lang) {
  const d = new Date(video.publishedAt);
  const locale = lang === "en" ? "en-GB" : "nl-NL";
  const day = d.toLocaleDateString(locale, { day: "numeric", month: "short" }).replace(".", "");
  const time = d.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
  return `${day} ${time}`;
}

/** The visible videos of these topics, in topic order, each video once. */
export const useTopicsVideos = (topicIds) => topicsVideos(topicIds, { all: useSeesScheduled() });

/** The same outside a component; `all`: also the videos that are not out yet. */
export function topicsVideos(topicIds, { all = false } = {}) {
  const seen = new Set();
  return topicIds
    .flatMap((id) => {
      const topic = getItem(id);
      return topic ? topicVideos(topic, getItem, { all }) : [];
    })
    .filter((v) => !seen.has(v.id) && seen.add(v.id));
}
