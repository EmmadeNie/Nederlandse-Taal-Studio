import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useI18n } from "../i18n/context";
import { navigate } from "../hooks/useRoute";
import { pathFor } from "../routes";
import { loadLeerpad } from "../leerpad/api";
import { stepContent } from "../leerpad/util";
import { topicsVideos } from "../videos/util";
import { ICONS, Sparkle, X } from "../icons";

/**
 * "Nieuw": a card in the middle of the screen that points students to
 * something new, once. Seen is kept per person on this device. To announce something else,
 * change NEWS (a new id shows again to everyone) and its wn.<id>.* texts.
 */
const NEWS = {
  id: "lestabs-2026-12",
  items: ["exercises", "videos"],
};

/** The preview's tabs, named as in a lesson (LessonContent); the new ones light up. */
const PREVIEW = [
  ["uitleg", "lp.explanation"],
  ["videos", "videos.onTopic"],
  ["exercises", "lp.exercises"],
];

const key = (profileId) => `nts-whats-new:${NEWS.id}:${profileId}`;

function seen(profileId) {
  try {
    return localStorage.getItem(key(profileId)) === "1";
  } catch {
    return true; // no storage: don't nag every visit
  }
}

/**
 * A card on the student's own leerpad with both new tabs (exercises and videos, as in
 * LessonContent): in the focus lane when there is one, else the first in board order.
 */
async function exampleStep(profileId) {
  const { lanes, steps } = await loadLeerpad(profileId);
  const laneOrder = new Map([...lanes].sort((a, b) => b.is_focus - a.is_focus || a.position - b.position).map((l, i) => [l.id, i]));
  return steps
    .filter((step) => {
      const { exercises, topicIds } = stepContent(step);
      return exercises?.trim() && topicsVideos(topicIds).length > 0;
    })
    .sort((a, b) => laneOrder.get(a.lane_id) - laneOrder.get(b.lane_id) || a.position - b.position)[0];
}

/** `preview`: show it even when it was closed before (?nieuw in the address). */
export default function WhatsNew({ profileId, preview }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(() => preview || !seen(profileId));
  const [busy, setBusy] = useState(false);
  const [guide, setGuide] = useState(false); // no such lesson: the student opens one, step by step
  const close = () => {
    try {
      localStorage.setItem(key(profileId), "1");
    } catch {
      /* fine: it just shows again */
    }
    setOpen(false);
  };
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  if (guide) return <LessonGuide onClose={() => setGuide(false)} />;
  if (!open) return null;
  const go = async () => {
    setBusy(true);
    const step = await exampleStep(profileId).catch(() => null);
    setBusy(false);
    close();
    if (!step) setGuide(true);
    navigate(pathFor("leerpad", step?.id));
  };
  // On <body>: inside the app a wide table can stretch the box it is centred in.
  return createPortal(
    <div className="whats-new" role="dialog" aria-modal="true" aria-labelledby="whats-new-title">
      <div className="whats-new-dim" onClick={close} />
      <div className="whats-new-card">
        <button type="button" className="board-icon-btn whats-new-close" aria-label={t("wn.close")} onClick={close}>
          <X />
        </button>
        <p className="whats-new-eyebrow">
          <Sparkle weight="fill" aria-hidden="true" /> {t("wn.eyebrow")} · {t(`wn.${NEWS.id}.when`)}
        </p>
        {/* A glimpse of a lesson card: its tabs. */}
        <div className="whats-new-preview" aria-hidden="true">
          <div className="whats-new-tabs">
            {PREVIEW.map(([tab, label]) => (
              <span key={tab} className={`whats-new-tab ${NEWS.items.includes(tab) ? "is-new" : ""}`}>
                {t(label)}
              </span>
            ))}
          </div>
          <span className="whats-new-line" />
          <span className="whats-new-line is-short" />
        </div>
        <span className="whats-new-tag">{t("wn.tag")}</span>
        <h2 id="whats-new-title">{t(`wn.${NEWS.id}.title`)}</h2>
        <p>{t(`wn.${NEWS.id}.text`)}</p>
        <ul className="whats-new-items">
          {NEWS.items.map((item) => {
            const Icon = ICONS[item];
            return (
              <li key={item}>
                <Icon aria-hidden="true" />
                <span>
                  <strong>{t(`wn.${NEWS.id}.${item}.title`)}</strong>
                  {t(`wn.${NEWS.id}.${item}.text`)}
                </span>
              </li>
            );
          })}
        </ul>
        <div className="whats-new-actions">
          <button type="button" className="fb-btn-primary" onClick={go} disabled={busy} autoFocus>
            {t(`wn.${NEWS.id}.go`)}
          </button>
          <button type="button" className="fb-link" onClick={close}>
            {t("wn.later")}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

/**
 * A small card at the bottom that stays while the student clicks: first open a
 * lesson, then (once one is open) look at its tabs.
 */
function LessonGuide({ onClose }) {
  const { t } = useI18n();
  const [inLesson, setInLesson] = useState(false);
  useEffect(() => {
    const timer = setInterval(() => setInLesson(Boolean(document.querySelector(".lesson-content"))), 300);
    return () => clearInterval(timer);
  }, []);
  const step = inLesson ? "look" : "open";
  return createPortal(
    <div className="whats-new-guide" role="status">
      <p className="whats-new-eyebrow">{t("wn.guide.step", { n: inLesson ? 2 : 1 })}</p>
      <strong>{t(`wn.guide.${step}.title`)}</strong>
      <p>{t(`wn.guide.${step}.text`)}</p>
      <button type="button" className="fb-link" onClick={onClose}>
        {t(inLesson ? "wn.guide.done" : "wn.close")}
      </button>
    </div>,
    document.body
  );
}
