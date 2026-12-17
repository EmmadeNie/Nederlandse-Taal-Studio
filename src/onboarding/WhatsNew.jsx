import { useEffect, useState } from "react";
import { useI18n } from "../i18n/context";
import { navigate } from "../hooks/useRoute";
import { pathFor } from "../routes";
import { X } from "../icons";

/**
 * "Nieuw": a small card bottom right that points students to something new,
 * once. Seen is kept per person on this device. To announce something else,
 * change NEWS (a new id shows again to everyone).
 */
const NEWS = { id: "voortgang-2026-12", page: "flashcards", param: "voortgang" };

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
  if (!open || here) return null;
  return (
    <aside className="whats-new" role="dialog" aria-labelledby="whats-new-title">
      <button type="button" className="board-icon-btn whats-new-close" aria-label={t("wn.close")} onClick={close}>
        <X />
      </button>
      <span className="whats-new-tag">{t("wn.tag")}</span>
      <h3 id="whats-new-title">{t(`wn.${NEWS.id}.title`)}</h3>
      <p>{t(`wn.${NEWS.id}.text`)}</p>
      <button
        type="button"
        className="fb-btn-primary"
        onClick={() => {
          close();
          navigate(pathFor(NEWS.page, NEWS.param));
        }}
      >
        {t(`wn.${NEWS.id}.go`)}
      </button>
    </aside>
  );
}
