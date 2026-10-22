import QuickChatIcon from "./QuickChatIcon";
import "./ChatPageIndicators.css";

export function ChatPageIndicatorsFloat({ children }) {
  if (!children) return null;
  return <div className="chat-page-indicators-float">{children}</div>;
}

export function QuickChatIndicatorBadge({ onClick, variant = "pill" }) {
  return (
    <button
      type="button"
      className={`chat-page-indicator chat-page-indicator--quick-chat chat-page-indicator--${variant}`}
      onClick={onClick}
      aria-label="گفت‌وگوی سریع — نمایش اطلاعات"
      title="گفت‌وگوی سریع"
    >
      <QuickChatIcon className="chat-page-indicator__icon" size={variant === "float" ? 12 : 12} />
      <span className="chat-page-indicator__text">گفتگوی سریع</span>
    </button>
  );
}

export function MarhamIndicatorBadge({ onClick, variant = "pill" }) {
  return (
    <button
      type="button"
      className={`chat-page-indicator chat-page-indicator--marham chat-page-indicator--${variant}`}
      onClick={onClick}
      aria-label="مَرهَم — نمایش اطلاعات"
      title="مَرهَم"
    >
      <span className="chat-page-indicator__marham-icon" aria-hidden>
        ❣
      </span>
      <span className="chat-page-indicator__text">مَرهَم</span>
    </button>
  );
}
