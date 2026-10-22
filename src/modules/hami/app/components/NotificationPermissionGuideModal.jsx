import { useEffect } from "react";
import { createPortal } from "react-dom";
import "./TicketDataTags.css";
import "./NotificationPermissionGuideModal.css";

function detectBrowserGuide() {
  const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";

  if (/Edg\//.test(ua)) {
    return {
      name: "مایکروسافت اج",
      promptNote:
        "پنجره اجازه معمولاً کنار آیکون قفل، سمت چپ نوار آدرس ظاهر می‌شود.",
      blockedSteps: [
        "روی آیکون قفل یا «i» کنار آدرس سایت کلیک کنید.",
        "بخش «مجوزها برای این سایت» را باز کنید.",
        "«اعلان‌ها» را روی «اجازه دادن» بگذارید.",
        "صفحه را یک‌بار رفرش کنید و دوباره «فعال کردن» را بزنید.",
      ],
    };
  }

  if (/Chrome\//.test(ua) || /Chromium\//.test(ua)) {
    return {
      name: "گوگل کروم",
      promptNote:
        "پنجره اجازه معمولاً کنار آیکون قفل، سمت چپ نوار آدرس ظاهر می‌شود.",
      blockedSteps: [
        "روی آیکون قفل یا «i» کنار آدرس سایت کلیک کنید.",
        "بخش «مجوزها برای این سایت» را باز کنید.",
        "«اعلان‌ها» را روی «اجازه دادن» بگذارید.",
        "صفحه را یک‌بار رفرش کنید و دوباره «فعال کردن» را بزنید.",
      ],
    };
  }

  if (/Firefox\//.test(ua)) {
    return {
      name: "فایرفاکس",
      promptNote:
        "پنجره اجازه معمولاً بالای صفحه یا کنار آیکون قفل کنار آدرس سایت نمایش داده می‌شود.",
      blockedSteps: [
        "روی آیکون قفل کنار آدرس سایت کلیک کنید.",
        "در بخش «مجوزها»، گزینه «دریافت اعلان» را پیدا کنید.",
        "آن را از «مسدود» به «اجازه دادن» تغییر دهید.",
        "صفحه را یک‌بار رفرش کنید و دوباره «فعال کردن» را بزنید.",
      ],
    };
  }

  if (/Safari\//.test(ua) && !/Chrome|Chromium|Edg\//.test(ua)) {
    return {
      name: "سافاری",
      promptNote:
        "در سافاری، پنجره اجازه معمولاً بالای صفحه یا در منوی تنظیمات سایت ظاهر می‌شود.",
      blockedSteps: [
        "از منوی سافاری گزینه «تنظیمات برای این وب‌سایت» را باز کنید.",
        "بخش «اعلان‌ها» را پیدا کنید.",
        "گزینه «اجازه دادن» را انتخاب کنید.",
        "صفحه را یک‌بار رفرش کنید و دوباره «فعال کردن» را بزنید.",
      ],
    };
  }

  return {
    name: "مرورگر شما",
    promptNote:
      "پنجره اجازه معمولاً بالای صفحه یا کنار آیکون قفل کنار آدرس سایت ظاهر می‌شود.",
    blockedSteps: [
      "روی آیکون قفل یا تنظیمات کنار آدرس سایت کلیک کنید.",
      "بخش مجوزها یا اعلان‌ها را باز کنید.",
      "اعلان این سایت را روی «اجازه دادن» بگذارید.",
      "صفحه را یک‌بار رفرش کنید و دوباره «فعال کردن» را بزنید.",
    ],
  };
}

export default function NotificationPermissionGuideModal({
  open,
  variant = "before-prompt",
  onClose,
  onConfirm,
  confirming = false,
}) {
  const browserGuide = detectBrowserGuide();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape" && !confirming) onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose, confirming]);

  if (!open) return null;

  const isBlocked = variant === "blocked";

  return createPortal(
    <div
      className="ticket-data-tags__popover-overlay"
      onClick={confirming ? undefined : onClose}
      aria-hidden="true"
    >
      <div
        className="ticket-data-tags__popover notification-permission-guide"
        role="dialog"
        aria-labelledby="notification-permission-guide-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="ticket-data-tags__popover-header">
          <span
            id="notification-permission-guide-title"
            className="ticket-data-tags__popover-title"
          >
            {isBlocked ? "اعلان‌ها در مرورگر مسدود شده" : "فعال‌سازی اعلان در مرورگر"}
          </span>
          {!confirming && (
            <button
              type="button"
              className="ticket-data-tags__popover-close"
              onClick={onClose}
              aria-label="بستن"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          )}
        </div>
        <div className="ticket-data-tags__popover-body">
          {isBlocked ? (
            <>
              <p className="notification-permission-guide__lead">
                اجازه اعلان برای این سایت رد شده است. برای فعال‌سازی در{" "}
                <strong>{browserGuide.name}</strong> این مراحل را انجام دهید:
              </p>
              <ol className="notification-permission-guide__steps">
                {browserGuide.blockedSteps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
              <button
                type="button"
                className="ticket-data-tags__quick-chat-guest-btn"
                onClick={onClose}
              >
                متوجه شدم
              </button>
            </>
          ) : (
            <>
              <p className="notification-permission-guide__lead">
                برای دریافت اعلان پیام‌های جدید، مرورگر از شما اجازه می‌خواهد.
              </p>
              <ol className="notification-permission-guide__steps">
                <li>روی «ادامه و فعال‌سازی» بزنید.</li>
                <li>
                  در پنجره‌ای که مرورگر نشان می‌دهد، «اجازه دادن» یا «Allow» را
                  انتخاب کنید.
                </li>
                <li>
                  اگر پنجره را نمی‌بینید، نوار آدرس را بررسی کنید؛ ممکن است زیر
                  آیکون قفل یا اعلان باشد.
                </li>
              </ol>
              <p className="notification-permission-guide__note">{browserGuide.promptNote}</p>
              <div className="notification-permission-guide__actions">
                <button
                  type="button"
                  className="notification-permission-guide__confirm-btn"
                  onClick={onConfirm}
                  disabled={confirming}
                >
                  {confirming ? "در حال فعال‌سازی..." : "ادامه و فعال‌سازی"}
                </button>
                <button
                  type="button"
                  className="notification-permission-guide__cancel-btn"
                  onClick={onClose}
                  disabled={confirming}
                >
                  الان نه
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
