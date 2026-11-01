import { Share } from "lucide-react";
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
          <Share size={18} strokeWidth={2} />
        </span>
        <p className="min-w-0 flex-1 text-[13.5px] leading-[22px] text-slate-800">
          {summary
            ? `${summary} برای ارسال آماده است — یک گفت‌وگو انتخاب کنید.`
            : "محتوای اشتراک‌گذاری‌شده آماده ارسال است — یک گفت‌وگو انتخاب کنید."}
        </p>
        <button
          type="button"
          className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-black/[0.08] text-[18px] leading-none text-slate-600 before:absolute before:-inset-1.5 active:bg-black/[0.14]"
          onClick={handleDismiss}
          aria-label="لغو اشتراک‌گذاری"
        >
          ×
        </button>
      </div>
    </div>
  );
}
