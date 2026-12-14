import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useI18n } from "../i18n/context";
import { track } from "../lib/activity";
import { isUpright, videoTitle, youtubeUrl } from "../data/videos";
import { CaretLeft, CaretRight, X, YoutubeLogo } from "../icons";
import { NOCOOKIE_HOST, loadYouTubeApi, plainEmbedUrl } from "./youtubeApi";
import "./videos.css";

const ENDED = 0;
const SWIPE_PX = 50;

/**
 * Plays a list of videos, starting at `start`: Shorts and teasers in an upright
 * 9:16 frame, lessons in 16:9. Phone: full screen, swipe up (or left) for the
 * next, down (or right) for the previous; desktop: centred with arrows, and the
 * arrow keys. When a video ends the next one starts by itself.
 *
 * `from` says where it was opened (topic, level feed) for the activity log.
 */
export default function VideoPlayer({ list, start = 0, onClose, from }) {
  const { t, lang } = useI18n();
  const [index, setIndex] = useState(() => Math.min(Math.max(start, 0), list.length - 1));
  const [mode, setMode] = useState("api"); // api | plain (the API did not load)
  const video = list[index];
  const hostRef = useRef(null);
  const playerRef = useRef(null);
  const indexRef = useRef(index);
  indexRef.current = index;
  const dialogRef = useRef(null);

  const go = useCallback(
    (step) => setIndex((i) => Math.min(Math.max(i + step, 0), list.length - 1)),
    [list.length]
  );

  // One player for the whole list; a new video is loaded into it.
  useEffect(() => {
    let cancelled = false;
    const box = hostRef.current;
    loadYouTubeApi()
      .then((YT) => {
        if (cancelled || !box) return;
        const el = document.createElement("div"); // YouTube replaces it with its iframe
        box.append(el);
        playerRef.current = new YT.Player(el, {
          host: NOCOOKIE_HOST,
          videoId: list[indexRef.current].youtubeId,
          width: "100%",
          height: "100%",
          playerVars: { autoplay: 1, playsinline: 1, rel: 0 },
          events: {
            onStateChange: (e) => {
              if (e.data === ENDED && indexRef.current < list.length - 1) setIndex(indexRef.current + 1);
            },
          },
        });
      })
      .catch(() => !cancelled && setMode("plain"));
    return () => {
      cancelled = true;
      playerRef.current?.destroy?.();
      playerRef.current = null;
      if (box) box.textContent = "";
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- created once; videos change via loadVideoById
  }, []);

  const shownId = useRef(list[index]?.youtubeId);
  useEffect(() => {
    if (!video) return;
    track("video_play", { targetType: "video", targetId: video.id, data: { from, index } });
    if (shownId.current === video.youtubeId) return;
    shownId.current = video.youtubeId;
    playerRef.current?.loadVideoById?.(video.youtubeId);
  }, [video, from, index]);

  // Keys, no page scroll behind it, focus back where it was.
  useEffect(() => {
    const before = document.activeElement;
    dialogRef.current?.focus();
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight" || e.key === "ArrowDown") go(1);
      else if (e.key === "ArrowLeft" || e.key === "ArrowUp") go(-1);
      else return;
      // First and only: a lesson window behind the player must not close on this Escape too.
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      document.body.style.overflow = overflow;
      before?.focus?.();
    };
  }, [go, onClose]);

  // Swipes on everything around the video (the video itself keeps its own touches).
  const touch = useRef(null);
  const onTouchStart = (e) => {
    const p = e.touches[0];
    touch.current = { x: p.clientX, y: p.clientY };
  };
  const onTouchEnd = (e) => {
    if (!touch.current) return;
    const p = e.changedTouches[0];
    const dx = p.clientX - touch.current.x;
    const dy = p.clientY - touch.current.y;
    touch.current = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_PX) return;
    if (Math.abs(dy) > Math.abs(dx)) go(dy < 0 ? 1 : -1);
    else go(dx < 0 ? 1 : -1);
  };

  if (!video) return null;
  const title = videoTitle(video, lang);
  const upright = isUpright(video);
  const hasPrev = index > 0;
  const hasNext = index < list.length - 1;

  return createPortal(
    <div
      className={`vp ${upright ? "is-upright" : "is-wide"}`}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      ref={dialogRef}
      tabIndex={-1}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      <button type="button" className="vp-close" onClick={onClose} aria-label={t("videos.close")}>
        <X />
      </button>
      <div className="vp-stage">
        <button
          type="button"
          className="vp-arrow vp-prev"
          onClick={() => go(-1)}
          disabled={!hasPrev}
          aria-label={t("videos.prev")}
        >
          <CaretLeft />
        </button>
        <div className="vp-frame">
          <div ref={hostRef} className="vp-host" hidden={mode !== "api"} />
          {mode === "plain" && (
            <iframe
              key={video.youtubeId}
              src={plainEmbedUrl(video.youtubeId)}
              title={title}
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
            />
          )}
        </div>
        <button
          type="button"
          className="vp-arrow vp-next"
          onClick={() => go(1)}
          disabled={!hasNext}
          aria-label={t("videos.next")}
        >
          <CaretRight />
        </button>
      </div>
      <div className="vp-info">
        <div className="vp-text">
          <strong lang={video.titleEn && lang === "en" ? "en" : undefined}>{title}</strong>
          <span className="vp-sub">
            {t(`video.kind.${video.kind}`)}
            {video.lang === "nl" && <> · {t("video.lang.nl")}</>}
            {list.length > 1 && <> · {t("videos.position", { i: index + 1, n: list.length })}</>}
            {" · "}
            <a href={youtubeUrl(video)} target="_blank" rel="noopener noreferrer">
              <YoutubeLogo aria-hidden="true" /> {t("videos.onYouTube")}
            </a>
          </span>
        </div>
        {/* Phone: the arrows sit here, under the video. */}
        <div className="vp-mobile-nav">
          <button type="button" onClick={() => go(-1)} disabled={!hasPrev} aria-label={t("videos.prev")}>
            <CaretLeft />
          </button>
          <button type="button" onClick={() => go(1)} disabled={!hasNext} aria-label={t("videos.next")}>
            <CaretRight />
          </button>
          <button type="button" onClick={onClose} aria-label={t("videos.close")}>
            <X />
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
