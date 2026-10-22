import { useEffect } from "react";
import { createPortal } from "react-dom";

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
      className="fixed inset-0 z-[10000] flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm"
      onClick={confirming ? undefined : onClose}
      aria-hidden="true"
    >
      <div
        className="notification-permission-guide w-full max-w-[360px] overflow-hidden rounded-[14px] bg-white shadow-card sm:max-w-[420px]"
        dir="rtl"
        role="dialog"
        aria-labelledby="notification-permission-guide-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 px-4 pb-2 pt-4">
          <span
            id="notification-permission-guide-title"
            className="min-w-0 flex-1 text-[16px] font-semibold leading-7 text-[#222]"
          >
            {isBlocked ? "اعلان‌ها در مرورگر مسدود شده" : "فعال‌سازی اعلان در مرورگر"}
          </span>
          {!confirming && (
            <button
              type="button"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#6d7883] active:bg-black/[0.06]"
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
        <div className="px-4 pb-4">
          {isBlocked ? (
            <>
              <p className="mb-3 text-[14px] leading-7 text-[#222]">
                اجازه اعلان برای این سایت رد شده است. برای فعال‌سازی در{" "}
                <strong>{browserGuide.name}</strong> این مراحل را انجام دهید:
              </p>
              <ol className="mb-3 list-decimal ps-5 text-[13.5px] leading-7 text-[#767c86] [&>li+li]:mt-1.5">
                {browserGuide.blockedSteps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
              <button
                type="button"
                className="mt-4 flex h-12 w-full items-center justify-center rounded-[12px] bg-primary text-[15px] font-medium text-white active:opacity-85"
                onClick={onClose}
              >
                متوجه شدم
              </button>
            </>
          ) : (
            <>
              <p className="mb-3 text-[14px] leading-7 text-[#222]">
                برای دریافت اعلان پیام‌های جدید، مرورگر از شما اجازه می‌خواهد.
              </p>
              <ol className="mb-3 list-decimal ps-5 text-[13.5px] leading-7 text-[#767c86] [&>li+li]:mt-1.5">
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
              <p className="mb-4 rounded-xl bg-primary/5 px-3 py-2 text-[12.5px] leading-[22px] text-[#767c86]">
                {browserGuide.promptNote}
              </p>
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  className="flex h-12 w-full items-center justify-center rounded-[12px] bg-primary text-[15px] font-medium text-white transition-opacity active:opacity-85 disabled:cursor-wait disabled:opacity-60"
                  onClick={onConfirm}
                  disabled={confirming}
                >
                  {confirming ? "در حال فعال‌سازی..." : "ادامه و فعال‌سازی"}
                </button>
                <button
                  type="button"
                  className="flex h-11 w-full items-center justify-center rounded-[12px] text-[15px] font-medium text-primary active:bg-black/[0.06] disabled:opacity-50"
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
