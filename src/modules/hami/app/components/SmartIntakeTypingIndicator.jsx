/**
 * Typing / “assistant is responding” indicator for smart-intake turns.
 */

import "./SmartIntakeTypingIndicator.css";

export default function SmartIntakeTypingIndicator({
  caption = "دستیار در حال پاسخ…",
  className = "",
}) {
  return (
    <div
      className={`si-typing${className ? ` ${className}` : ""}`}
      role="status"
      aria-live="polite"
      aria-label="دستیار در حال نوشتن پاسخ"
    >
      <div className="si-typing__row">
        <div className="si-typing__avatar" aria-hidden>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path
              d="M12 3l1.8 4.8L19 9.5l-4 3.2L16.2 18 12 15.2 7.8 18 9 12.7 5 9.5l5.2-1.7L12 3z"
              strokeLinejoin="round"
            />
          </svg>
        </div>
        <div className="si-typing__bubble">
          <span className="si-typing__dot" />
          <span className="si-typing__dot" />
          <span className="si-typing__dot" />
        </div>
      </div>
      <p className="si-typing__caption">{caption}</p>
    </div>
  );
}
