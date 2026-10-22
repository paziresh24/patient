import Paziresh24Logo from "./icons/Paziresh24Logo";
import P24Collapsible from "./P24Collapsible";
import { betaP24SenderEnabled } from "../utils/betaP24Sender";
import { useNarrowScreen } from "../utils/betaCompactTop";

/**
 * نوار راهنمای بالای گفتگو (فیلد tip گفتگو، مثل پیام خوش‌آمد ویزیت آنلاین).
 * همان قالب پیام‌های پذیرش۲۴، با نشان و اسم در خط اول.
 */
export default function ChatTipBanner({ text, onDismiss, p24 = betaP24SenderEnabled, hideClose = false }) {
  const narrowScreen = useNarrowScreen();
  if (!text) return null;
  // متن بلند سه خط اول، با «جزئیات بیشتر»
  const collapsible = hideClose && narrowScreen;
  return (
    <div
      className={`chat-page__tip-banner${p24 ? " chat-page__tip-banner--p24" : ""}${hideClose ? " chat-page__tip-banner--inline" : ""}`}
      role="note"
      aria-live="polite"
    >
      {p24 ? (
        <span className="chat-page__tip-banner-text">
          <span className="chat-page__tip-banner-p24">
            <Paziresh24Logo size={16} />
            <b>پذیرش۲۴</b>
          </span>
          {collapsible ? <P24Collapsible as="span">{text}</P24Collapsible> : text}
        </span>
      ) : (
        <span className="chat-page__tip-banner-text">{text}</span>
      )}
      {hideClose ? null : (
      <button
        type="button"
        className="chat-page__tip-banner-close"
        onClick={onDismiss}
        aria-label="بستن راهنما"
        title="بستن"
      >
        <svg
          viewBox="0 0 20 20"
          width="14"
          height="14"
          aria-hidden="true"
          focusable="false"
        >
          <path
            d="M5 5l10 10M15 5L5 15"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      </button>
      )}
    </div>
  );
}
