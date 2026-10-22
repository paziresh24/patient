import { useCallback, useEffect, useState } from "react";
import {
  clearPendingShare,
  getPendingShare,
  getShareTargetSummary,
  SHARE_TARGET_CHANGED_EVENT,
} from "../utils/shareTarget";

export default function ShareTargetBanner() {
  const [pending, setPending] = useState(() => getPendingShare());

  useEffect(() => {
    const refresh = () => setPending(getPendingShare());
    window.addEventListener(SHARE_TARGET_CHANGED_EVENT, refresh);
    return () => window.removeEventListener(SHARE_TARGET_CHANGED_EVENT, refresh);
  }, []);

  const handleDismiss = useCallback(() => {
    clearPendingShare();
  }, []);

  if (!pending) return null;

  const summary = getShareTargetSummary(pending);

  return (
    <div
      className="share-target-banner motion-slide-down mx-3 mt-2.5 rounded-[14px] bg-primary/10 shadow-card"
      role="status"
      aria-live="polite"
      aria-label="محتوای اشتراک‌گذاری‌شده"
    >
      <div className="flex items-center gap-2.5 px-3.5 py-3">
        <span className="inline-flex shrink-0 text-primary" aria-hidden="true">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
            <polyline points="16 6 12 2 8 6" />
            <line x1="12" y1="2" x2="12" y2="15" />
          </svg>
        </span>
        <p className="min-w-0 flex-1 text-[13.5px] leading-[22px] text-slate-800">
          {summary
            ? `${summary} برای ارسال آماده است — یک گفت‌وگو انتخاب کنید.`
            : "محتوای اشتراک‌گذاری‌شده آماده ارسال است — یک گفت‌وگو انتخاب کنید."}
        </p>
        <button
          type="button"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-black/[0.08] text-[18px] leading-none text-slate-600 active:bg-black/[0.14]"
          onClick={handleDismiss}
          aria-label="لغو اشتراک‌گذاری"
        >
          ×
        </button>
      </div>
    </div>
  );
}
