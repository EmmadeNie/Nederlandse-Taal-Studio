import { useState } from "react";
import { useI18n } from "../i18n/context";
import { getItem } from "../data";
import { topicText } from "../components/topicLang";
import { EditItemButton } from "../library/ItemEditing";
import { isPublished, isUpright, videoThumb, videoTitle } from "../data/videos";
import { Clock, Play } from "../icons";
import VideoPlayer from "./VideoPlayer";
import { scheduledLabel, useTopicsVideos } from "./util";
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
 * "▶ 4 video's" on a topic card: opens the player on the topic's videos
 * (its `videoIds`, in order), so the explanation itself stays text only.
 */
export function TopicVideoButton({ topic }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const list = useTopicsVideos([topic.id]);
  if (!list.length) return null;
  return (
    <>
      <button
        type="button"
        className="topic-video-button"
        onClick={(e) => {
          e.stopPropagation(); // the topic card folds on a click
          setOpen(true);
        }}
      >
        <Play weight="fill" aria-hidden="true" /> {list.length === 1 ? t("videos.one") : t("videos.count", { n: list.length })}
      </button>
      {open && <VideoPlayer list={list} start={0} from="topic" onClose={() => setOpen(false)} />}
    </>
  );
}

/** The Video's tab of a lesson: the videos of its grammar topics as thumbnails. */
export function LessonVideos({ list, topicIds = [] }) {
  const { t, lang } = useI18n();
  const [playing, setPlaying] = useState(null);
  const topics = topicIds.map(getItem).filter(Boolean);
  return (
    <>
      {/* Docent: change a topic's videos (which, in what order) right from the lesson. */}
      {topics.length > 0 && (
        <div className="lesson-videos-edit">
          {topics.map((topic) => (
            <EditItemButton
              key={topic.id}
              item={topic}
              focusField="videoIds"
              label={topics.length > 1 ? t("videos.editOf", { topic: topicText(topic, lang).title }) : t("videos.edit")}
            />
          ))}
        </div>
      )}
      <div className="vt-grid lesson-videos">
        {list.map((video, i) => (
          <VideoThumb key={video.id} video={video} onPlay={() => setPlaying(i)} />
        ))}
      </div>
      {playing !== null && <VideoPlayer list={list} start={playing} from="lesson" onClose={() => setPlaying(null)} />}
    </>
  );
}
