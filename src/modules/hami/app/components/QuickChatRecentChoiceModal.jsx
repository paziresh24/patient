/**
 * QuickChatRecentChoiceModal – ask to continue a recent chat or create a new one.
 */

import { createPortal } from "react-dom";
import QuickChatIcon from "./QuickChatIcon";
import { getQuickChatTicketTitle } from "../utils/quickChatRecent";
import "./QuickChatRecentChoiceModal.css";

function getUserDisplayName(user) {
  return user?.full_name || user?.name || "بدون نام";
}

export default function QuickChatRecentChoiceModal({
  isOpen,
  onClose,
  user,
  recentTicket,
  onContinue,
  onCreateNew,
  creating = false,
}) {
  if (!isOpen || !user?.remote_id || !recentTicket?.id) return null;

  const displayName = getUserDisplayName(user);
  const ticketTitle = getQuickChatTicketTitle(recentTicket);

  return createPortal(
    <>
      <div
        className="quick-chat-choice-overlay motion-overlay-enter"
        onClick={creating ? undefined : onClose}
        aria-hidden="true"
      />
      <div
        className="quick-chat-choice-modal motion-modal-enter"
        dir="rtl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="quick-chat-choice-title"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="quick-chat-choice-modal__header">
          <div className="quick-chat-choice-modal__title-wrap">
            <QuickChatIcon size={18} />
            <h2 id="quick-chat-choice-title" className="quick-chat-choice-modal__title">
              گفت‌وگوی سریع با {displayName}
            </h2>
          </div>
          <button
            type="button"
            className="quick-chat-choice-modal__close"
            onClick={onClose}
            disabled={creating}
            aria-label="بستن"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </header>

        <div className="quick-chat-choice-modal__body">
          <p className="quick-chat-choice-modal__message">
            شما گفتگوی قبلی با عنوان «
            <strong className="quick-chat-choice-modal__ticket-title">{ticketTitle}</strong>
            » دارید. مایلید همان گفتگو را ادامه دهید یا گفتگوی جدید بسازید؟
          </p>
        </div>

        <footer className="quick-chat-choice-modal__actions">
          <button
            type="button"
            className="quick-chat-choice-modal__btn quick-chat-choice-modal__btn--primary"
            onClick={() => onContinue?.(recentTicket.id)}
            disabled={creating}
          >
            ادامه همان گفتگو
          </button>
          <button
            type="button"
            className="quick-chat-choice-modal__btn quick-chat-choice-modal__btn--secondary"
            onClick={onCreateNew}
            disabled={creating}
          >
            {creating ? (
              <>
                <span className="quick-chat-choice-modal__spinner" aria-hidden />
                در حال ایجاد...
              </>
            ) : (
              "گفتگوی جدید"
            )}
          </button>
        </footer>
      </div>
    </>,
    document.body
  );
}
