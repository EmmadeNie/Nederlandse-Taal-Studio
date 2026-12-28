import { useContext, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { navigate } from "../hooks/useRoute";
import { useI18n } from "../i18n/context";
import { InternalLinkContext } from "./internalLinks";
import { sanitize, toHtml } from "../editor/richText";
import { playVideoCard, withVideoCards } from "../editor/videoCards";
import { withQuizzes } from "../editor/quizBlocks";
import VerbPatterns from "./VerbPatterns";
import "../editor/rich.css";

/**
 * Shows an explanation: HTML from the rich editor, or older Markdown (GitHub
 * flavoured, converted). Always sanitized, see src/editor/richText.js.
 * Links to other pages of the app ("/lesprogramma/…") open in place;
 * other links open in a new tab. A <div data-verbs> becomes the overview of
 * strong verbs (VerbPatterns), drawn into the div.
 */
export default function Markdown({ children, className }) {
  const { lang, t } = useI18n();
  const handle = useContext(InternalLinkContext);
  const playLabel = t("video.play");
  const answerLabel = t("re.quizShow");
  const html = useMemo(
    () => withQuizzes(withVideoCards(sanitize(toHtml(children || "")), { playLabel }), { answerLabel }),
    [children, playLabel, answerLabel]
  );
  // The blocks that React draws into the HTML: found again whenever the HTML changes.
  const ref = useRef(null);
  const [blocks, setBlocks] = useState([]);
  useLayoutEffect(() => {
    const found = html.includes("data-verbs") && ref.current ? [...ref.current.querySelectorAll("div[data-verbs]")] : [];
    setBlocks((old) => (old.length || found.length ? found : old));
  }, [html]);
  if (!html) return null;

  const onClick = (e) => {
    if (playVideoCard(e.target)) {
      e.preventDefault();
      e.stopPropagation(); // don't fold the box it sits in
      return;
    }
    if (e.target.closest?.("details.quiz-answer")) {
      e.stopPropagation(); // opening the answer doesn't fold the card around it
      return;
    }
    const a = e.target.closest?.("a");
    const href = a?.getAttribute("href") || "";
    if (!href.startsWith("/") || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    if (handle) handle(href);
    else navigate(href);
  };

  return (
    <>
      {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- clicks on the links inside; links are keyboard-reachable themselves */}
      <div ref={ref} className={`rich ${className || ""}`} data-lang={lang} onClick={onClick} dangerouslySetInnerHTML={{ __html: html }} />
      {blocks.map((el, i) => createPortal(<VerbPatterns only={el.getAttribute("data-verbs")} />, el, `verbs-${i}`))}
    </>
  );
}
