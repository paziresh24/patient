import { buildStarterMessageContent } from "../utils/starterMessage";
import "./EmptyChatStarter.css";

export default function EmptyChatStarter({
  displayName = "کاربر",
  onSend,
  sending = false,
  disabled = false,
  error = null,
}) {
  const previewText = buildStarterMessageContent(displayName);
  const isDisabled = disabled || sending || typeof onSend !== "function";

  return (
    <div className="empty-chat-starter" dir="rtl">
      <div className="empty-chat-starter__header">
        <span className="empty-chat-starter__icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
          </svg>
        </span>
        <p className="empty-chat-starter__status">هنوز پیامی در این گفتگو نیست</p>
      </div>

      {error ? (
        <p className="empty-chat-starter__error" role="alert">
          {error}
        </p>
      ) : null}

      <div className="empty-chat-starter__card">
        <div className="empty-chat-starter__preview" aria-hidden="true">
          <span className="empty-chat-starter__label">پیش‌نویس</span>
          <span className="empty-chat-starter__text">
            {previewText.split("\n").map((line, index) => (
              <span key={index} className="empty-chat-starter__line">
                {line}
              </span>
            ))}
          </span>
        </div>

        <button
          type="button"
          className="empty-chat-starter__send-btn"
          onClick={onSend}
          disabled={isDisabled}
          aria-label="ارسال پیام پیشنهادی برای شروع گفتگو"
        >
          {sending ? (
            <>
              <span className="empty-chat-starter__spinner" aria-hidden="true" />
              در حال ارسال...
            </>
          ) : (
            <>
              <span className="empty-chat-starter__send-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor">
                  <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" />
                </svg>
              </span>
              ارسال این پیام
            </>
          )}
        </button>
      </div>
    </div>
  );
}
