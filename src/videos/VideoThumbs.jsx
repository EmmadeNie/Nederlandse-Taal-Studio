import { useState } from "react";
import { useI18n } from "../i18n/context";
import { getItem } from "../data";
import { isPublished, isUpright, topicVideos, videoThumb, videoTitle } from "../data/videos";
import { Clock } from "../icons";
import VideoPlayer from "./VideoPlayer";
import { scheduledLabel, useSeesScheduled } from "./util";
import "./videos.css";

/** One thumbnail: upright for Shorts and teasers, 16:9 for lessons. */
export function VideoThumb({ video, onPlay, children }) {
  const { t, lang } = useI18n();
  const title = videoTitle(video, lang);
  const scheduled = !isPublished(video);
  return (
    <div className={`vt ${isUpright(video) ? "is-upright" : "is-wide"} ${scheduled ? "is-scheduled" : ""}`}>
      <button
        type="button"
        className="vt-thumb"
        onClick={(e) => {
          e.stopPropagation(); // a topic card around it folds on a click
          onPlay();
        }}
        aria-label={t("videos.play", { name: title })}
      >
        <img src={videoThumb(video)} alt="" loading="lazy" />
        <span className="yt-play" aria-hidden="true" />
        <span className="vt-kind">
          {t(`video.kind.${video.kind}`)}
          {video.lang === "nl" && <> · NL</>}
        </span>
        {scheduled && (
          <span className="vt-scheduled" title={t("videos.scheduled", { date: scheduledLabel(video, lang) })}>
            <Clock aria-hidden="true" /> {scheduledLabel(video, lang)}
          </span>
        )}
      </button>
      <span className="vt-title">{title}</span>
      {children}
    </div>
  );
}

/**
 * The videos of a grammar topic (its `videoIds`, in order), as a row of
 * thumbnails. A click opens the player; next/previous go through this row.
 */
export default function TopicVideos({ topic }) {
  const { t } = useI18n();
  const all = useSeesScheduled();
  const [playing, setPlaying] = useState(null);
  const list = topicVideos(topic, getItem, { all });
  if (!list.length) return null;
  return (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- keeps clicks in the row from folding the topic card
    <div className="topic-videos" onClick={(e) => e.stopPropagation()}>
      <h4 className="topic-videos-title">{t("videos.onTopic")}</h4>
      <div className="vt-row">
        {list.map((video, i) => (
          <VideoThumb key={video.id} video={video} onPlay={() => setPlaying(i)} />
        ))}
      </div>
      {playing !== null && <VideoPlayer list={list} start={playing} from="topic" onClose={() => setPlaying(null)} />}
    </div>
  );
}
