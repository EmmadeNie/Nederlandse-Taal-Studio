import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useI18n } from "../i18n/context";
import { navigate } from "../hooks/useRoute";
import { pathFor } from "../routes";
import { Sparkle, X } from "../icons";

/**
 * "Nieuw": a card in the middle of the screen that points students to
 * something new, once. Seen is kept per person on this device. To announce something else,
 * change NEWS (a new id shows again to everyone).
 */
const NEWS = { id: "voortgang-2026-12", page: "flashcards", param: "voortgang" };

/** The preview's levels and how full their bars are. */
const PREVIEW = [
  ["A0", 100],
  ["A1", 70],
  ["A2", 35],
  ["B1", 10],
];

const key = (profileId) => `nts-whats-new:${NEWS.id}:${profileId}`;

function seen(profileId) {
  try {
    return localStorage.getItem(key(profileId)) === "1";
  } catch {
    return true; // no storage: don't nag every visit
  }
}

/** `here`: the student already opened the new page, so it counts as seen. */
export default function WhatsNew({ profileId, here }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(() => !seen(profileId));
  const close = () => {
    try {
      localStorage.setItem(key(profileId), "1");
    } catch {
      /* fine: it just shows again */
    }
    setOpen(false);
  };
  useEffect(() => {
    if (here && open) close();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [here, open]);
  useEffect(() => {
    if (!open || here) return;
    const onKey = (e) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, here]);
  if (!open || here) return null;
  const go = () => {
    close();
    navigate(pathFor(NEWS.page, NEWS.param));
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
        {/* A glimpse of Voortgang: the level cards filling up. */}
        <div className="whats-new-preview" aria-hidden="true">
          {PREVIEW.map(([level, pct]) => (
            <span key={level} className={`whats-new-level lvl-${level}`}>
              <span className={`level-badge ${level}`}>{level}</span>
              <span className="whats-new-bar">
                <span style={{ width: `${pct}%` }} />
              </span>
            </span>
          ))}
          <span className="whats-new-check">✓</span>
        </div>
        <span className="whats-new-tag">{t("wn.tag")}</span>
        <h2 id="whats-new-title">{t(`wn.${NEWS.id}.title`)}</h2>
        <p>{t(`wn.${NEWS.id}.text`)}</p>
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
