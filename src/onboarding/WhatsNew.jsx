import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useI18n } from "../i18n/context";
import { navigate } from "../hooks/useRoute";
import { pathFor } from "../routes";
import { ICONS, Sparkle, X } from "../icons";

/**
 * "Nieuw": a card in the middle of the screen that points students to
 * something new, once. Seen is kept per person on this device. To announce something else,
 * change NEWS (a new id shows again to everyone) and its wn.<id>.* texts.
 */
const NEWS = {
  id: "lestabs-2026-12",
  // The example the button opens: "Korte en lange klinkers" (A0), a lesson with both new tabs.
  lessonId: "43dbe862-c688-4a1b-aa59-8a4267a9c97f",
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

/** `preview`: show it even when it was closed before (?nieuw in the address). */
export default function WhatsNew({ profileId, preview }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(() => preview || !seen(profileId));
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
  if (!open) return null;
  const go = () => {
    close();
    navigate(pathFor("lesprogramma", NEWS.lessonId));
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
          <button type="button" className="fb-btn-primary" onClick={go} autoFocus>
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
