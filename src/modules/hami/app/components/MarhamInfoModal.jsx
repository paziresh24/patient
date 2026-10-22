import { useEffect } from "react";
import { createPortal } from "react-dom";
import {
  MARHAM_DOCTOR_URL,
  MARHAM_LIST_GUEST_INFO,
  MARHAM_TICKET_CONTEXT,
} from "../constants/marhamCopy";
import "./TicketDataTags.css";

export function MarhamInfoModal({ open, onClose }) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div className="ticket-data-tags__popover-overlay" onClick={onClose} aria-hidden="true">
      <div
        className="ticket-data-tags__popover ticket-data-tags__popover--marham"
        role="dialog"
        aria-label="اطلاعات مَرهَم"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="ticket-data-tags__popover-header">
          <span className="ticket-data-tags__popover-title ticket-data-tags__marham-title">
            <span className="ticket-data-tags__marham-modal-icon" aria-hidden>
              ❣
            </span>
            <span>مَرهَم</span>
          </span>
          <button type="button" className="ticket-data-tags__popover-close" onClick={onClose} aria-label="بستن">
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>
        <div className="ticket-data-tags__popover-body">
          <p className="ticket-data-tags__popover-value">{MARHAM_TICKET_CONTEXT}</p>
          <a
            href={MARHAM_DOCTOR_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="ticket-data-tags__marham-link"
          >
            ورود به صفحه مَرهَم
          </a>
        </div>
      </div>
    </div>,
    document.body
  );
}

export function MarhamGuestInfoModal({ open, onClose }) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div className="ticket-data-tags__popover-overlay" onClick={onClose} aria-hidden="true">
      <div
        className="ticket-data-tags__popover ticket-data-tags__popover--marham"
        role="dialog"
        aria-label="اطلاعات مَرهَم"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="ticket-data-tags__popover-header">
          <span className="ticket-data-tags__popover-title ticket-data-tags__marham-title">
            <span className="ticket-data-tags__marham-modal-icon" aria-hidden>
              ❣
            </span>
            <span>مَرهَم</span>
          </span>
          <button type="button" className="ticket-data-tags__popover-close" onClick={onClose} aria-label="بستن">
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>
        <div className="ticket-data-tags__popover-body">
          <p className="ticket-data-tags__popover-value">{MARHAM_LIST_GUEST_INFO}</p>
          <button type="button" className="ticket-data-tags__marham-guest-btn" onClick={onClose}>
            متوجه شدم
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
