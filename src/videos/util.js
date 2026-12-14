import { useAuth } from "../auth/context";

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
