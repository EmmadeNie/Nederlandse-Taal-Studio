/**
 * The YouTube IFrame Player API, loaded once on first use. It lets the player
 * know when a video ends (to go to the next one) and swap videos in the same
 * player, which keeps autoplay working on phones after the first tap.
 * The player itself plays from youtube-nocookie.com (host option).
 */
let loading = null;

export function loadYouTubeApi({ timeoutMs = 8000 } = {}) {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (!loading) {
    loading = new Promise((resolve, reject) => {
      const previous = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        previous?.();
        resolve(window.YT);
      };
      const script = document.createElement("script");
      script.src = "https://www.youtube.com/iframe_api";
      script.async = true;
      script.onerror = () => reject(new Error("YouTube API not loaded"));
      document.head.append(script);
    }).catch((e) => {
      loading = null; // try again next time
      throw e;
    });
  }
  // Blocked (an ad blocker, no network): the caller falls back to a plain embed.
  return Promise.race([
    loading,
    new Promise((_, reject) => setTimeout(() => reject(new Error("YouTube API timeout")), timeoutMs)),
  ]);
}

export const NOCOOKIE_HOST = "https://www.youtube-nocookie.com";

/** Plain embed (no API): autoplay, no related videos from other channels, inline on iOS. */
export const plainEmbedUrl = (youtubeId) =>
  `${NOCOOKIE_HOST}/embed/${youtubeId}?autoplay=1&rel=0&playsinline=1`;
