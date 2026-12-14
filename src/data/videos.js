/**
 * Videos: content items of type "video" (see *_video_items.sql). Pure helpers,
 * no imports of the content arrays, so they can be checked in node.
 *
 *   { id: "video.huis-or-thuis", youtubeId, kind, level?, title, titleEn?, topicIds, publishedAt?, lang? }
 *
 * lang: the language spoken in it, "en" (the default, since Nov 2026) or "nl".
 *
 * A topic's `videoIds` is the ordered selection shown on that topic.
 */
import { LEVELS } from "./schema.js";

export const VIDEO_KINDS = ["short", "teaser", "lesson"];
export const YOUTUBE_ID = /^[\w-]{11}$/;
export const VIDEO_LANGS = ["en", "nl"];

/** Shorts and teasers are upright (9:16); full lessons are 16:9. */
export const isUpright = (video) => video?.kind !== "lesson";

/** The video's level: its own, else the level of its first topic. */
export function videoLevel(video, topicById) {
  if (LEVELS.includes(video?.level)) return video.level;
  const first = (video?.topicIds || []).map((id) => topicById(id)).find(Boolean);
  return LEVELS.includes(first?.introducedAtLevel) ? first.introducedAtLevel : null;
}

/** Is the video out (no publishedAt, or that time has passed)? */
export const isPublished = (video, now = Date.now()) => !video?.publishedAt || Date.parse(video.publishedAt) <= now;

/** The title in the UI language: English when there is one. */
export const videoTitle = (video, lang) => (lang === "en" && video?.titleEn) || video?.title || "";

/**
 * The videos shown on a topic: its `videoIds` in that order (unknown ids and,
 * unless `all`, videos not out yet skipped).
 */
export function topicVideos(topic, videoById, { all = false, now = Date.now() } = {}) {
  return (topic?.videoIds || []).map(videoById).filter((v) => v && (all || isPublished(v, now)));
}

/**
 * The order of the topics in the lesprogramma: lanes by position, lessons by
 * position within their lane, topics in the order of each lesson. Each topic
 * once, where it first comes up.
 */
export function programTopicOrder(lanes, lessons) {
  const laneIndex = new Map([...lanes].sort((a, b) => a.position - b.position).map((l, i) => [l.id, i]));
  const ordered = [...lessons]
    .filter((l) => laneIndex.has(l.lane_id))
    .sort((a, b) => laneIndex.get(a.lane_id) - laneIndex.get(b.lane_id) || a.position - b.position);
  const seen = new Set();
  const out = [];
  ordered.forEach((l) =>
    (l.topic_ids || []).forEach((id) => {
      if (!seen.has(id)) {
        seen.add(id);
        out.push(id);
      }
    })
  );
  return out;
}

/**
 * All videos of a level in watching order ("play all A1"): topics in the order
 * of the lesprogramma (`topicOrder`, then the other topics by level and title),
 * per topic first its `videoIds`, then the rest of its videos; videos without a
 * topic at the end. Each video once, under its first topic.
 *
 * videos: the candidates (already filtered on level and published).
 */
export function levelFeed(videos, topics, topicOrder = []) {
  const rank = new Map(topicOrder.map((id, i) => [id, i]));
  const sortedTopics = [...topics].sort((a, b) => {
    const ra = rank.has(a.id) ? rank.get(a.id) : Infinity;
    const rb = rank.has(b.id) ? rank.get(b.id) : Infinity;
    if (ra !== rb) return ra - rb;
    return (
      LEVELS.indexOf(a.introducedAtLevel) - LEVELS.indexOf(b.introducedAtLevel) ||
      (a.title || "").localeCompare(b.title || "", "nl")
    );
  });
  const pool = new Map(videos.map((v) => [v.id, v]));
  const out = [];
  const take = (v) => {
    if (v && pool.has(v.id)) {
      out.push(v);
      pool.delete(v.id);
    }
  };
  sortedTopics.forEach((topic) => {
    (topic.videoIds || []).forEach((id) => take(pool.get(id)));
    videos.filter((v) => (v.topicIds || []).includes(topic.id)).forEach(take);
  });
  // Videos without a (known) topic, in their own order.
  videos.forEach(take);
  return out;
}

/** Thumbnail of a YouTube video. Shorts' hqdefault is letterboxed; CSS crops it to 9:16. */
export const videoThumb = (video) => `https://i.ytimg.com/vi/${video.youtubeId}/hqdefault.jpg`;

/** Watch it on YouTube (Shorts open in the Shorts player). */
export const youtubeUrl = (video) =>
  video.kind === "lesson" ? `https://www.youtube.com/watch?v=${video.youtubeId}` : `https://www.youtube.com/shorts/${video.youtubeId}`;
