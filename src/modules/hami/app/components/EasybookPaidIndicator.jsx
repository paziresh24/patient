import { useEffect } from "react";
import { createPortal } from "react-dom";
import "./EasybookPaidIndicator.css";

export function EasybookPaidBadge({ onClick, variant = "pill" }) {
  return (
    <button
      type="button"
      className={`easybook-paid-badge easybook-paid-badge--${variant}`}
      onClick={onClick}
      aria-label="پرداخت شده — نمایش اطلاعات"
      title="اطلاعات پرداخت"
    >
      <span className="easybook-paid-badge__check" aria-hidden="true">
        ✓
      </span>
      <span className="easybook-paid-badge__text">پرداخت شده</span>
    </button>
  );
}

export function EasybookPaidStrip({ onClick }) {
  return (
    <div className="easybook-paid-float">
      <EasybookPaidBadge onClick={onClick} variant="float" />
    </div>
  );
}

export function EasybookPaidInfoModal({ open, onClose }) {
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
    <div className="easybook-paid-modal-overlay" onClick={onClose} role="presentation">
      <div
        className="easybook-paid-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="easybook-paid-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="easybook-paid-modal__header">
          <div className="easybook-paid-modal__title-wrap">
            <span className="easybook-paid-modal__icon" aria-hidden="true">
              ✓
            </span>
            <h2 id="easybook-paid-modal-title" className="easybook-paid-modal__title">
              پرداخت شده
            </h2>
          </div>
          <button type="button" className="easybook-paid-modal__close" onClick={onClose} aria-label="بستن">
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>
        <p className="easybook-paid-modal__text">
          این گفتگو در قالب ویزیت آنلاین پذیرش ۲۴ انجام می‌شود و هزینه آن پرداخت شده است. برای این گفتگو نیاز به
          پرداخت هیچ مبلغی خارج از پذیرش ۲۴ نیست.
        </p>
        <button type="button" className="easybook-paid-modal__btn" onClick={onClose}>
          متوجه شدم
        </button>
      </div>
    </div>,
    document.body
  );
}
