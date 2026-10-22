import { useCallback, useEffect, useState } from "react";
import {
  clearPendingShare,
  getPendingShare,
  getShareTargetSummary,
  SHARE_TARGET_CHANGED_EVENT,
} from "../utils/shareTarget";
import "./ShareTargetBanner.css";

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
      className="share-target-banner motion-slide-down"
      role="status"
      aria-live="polite"
      aria-label="محتوای اشتراک‌گذاری‌شده"
    >
      <div className="share-target-banner__content">
        <span className="share-target-banner__icon" aria-hidden="true">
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
        <p className="share-target-banner__text">
          {summary
            ? `${summary} برای ارسال آماده است — یک گفت‌وگو انتخاب کنید.`
            : "محتوای اشتراک‌گذاری‌شده آماده ارسال است — یک گفت‌وگو انتخاب کنید."}
        </p>
        <button
          type="button"
          className="share-target-banner__dismiss"
          onClick={handleDismiss}
          aria-label="لغو اشتراک‌گذاری"
        >
          ×
        </button>
      </div>
    </div>
  );
}
