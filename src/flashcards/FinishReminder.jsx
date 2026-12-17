import { CheckCircle } from "../icons";
import { useI18n } from "../i18n/context";

/**
 * At the end of a list: a reminder to tick it off, with the button that does
 * it. Ticked-off lists count in Voortgang (a lesson is af when its lists are).
 */
export default function FinishReminder({ label, onFinish, primary }) {
  const { t } = useI18n();
  return (
    <div className="fc-finish-reminder">
      <p>
        <CheckCircle weight="fill" aria-hidden="true" /> {t("fc.finishReminder")}
      </p>
      <button type="button" className={primary ? "fb-btn-primary" : "fb-btn-secondary"} onClick={onFinish}>
        {label || t("fc.finish")}
      </button>
    </div>
  );
}
