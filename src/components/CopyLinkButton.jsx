import { useState } from "react";
import { useI18n } from "../i18n/context";
import { Check, LinkSimple } from "../icons";

/**
 * Copies a deep link (for use on a Trello card or in a message) to the clipboard.
 *
 * Props:
 *   path   - app path that opens this view, e.g. "/bibliotheek/grammatica/de-het"
 *   label  - optional button text (defaults to "Kopieer link" / "Copy link")
 *   title  - optional tooltip (defaults to the one about topics)
 */
export default function CopyLinkButton({ path, label, title, compact = false }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);

  const handleCopy = async (e) => {
    e.stopPropagation();
    const url = window.location.origin + path;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Fallback for older browsers / insecure contexts
      const ta = document.createElement("textarea");
      ta.value = url;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <button
      type="button"
      className={`copy-link-btn ${copied ? "copied" : ""} ${compact ? "is-compact" : ""}`}
      aria-label={compact ? t("copy.title") : undefined}
      onClick={handleCopy}
      title={title || t("copy.title")}
    >
      {copied ? <Check /> : <LinkSimple />}
      {!compact && <> {copied ? t("copy.done") : label || t("copy.label")}</>}
    </button>
  );
}
