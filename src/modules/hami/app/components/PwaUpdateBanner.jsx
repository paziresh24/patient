import { useEffect, useState } from "react";
import { applyPwaUpdate, subscribePwaUpdate } from "../pwa/pwaUpdate";
import "./PwaUpdateBanner.css";

export default function PwaUpdateBanner() {
  const [visible, setVisible] = useState(false);
  const [updating, setUpdating] = useState(false);

  useEffect(() => subscribePwaUpdate(setVisible), []);

  if (!visible) return null;

  const handleUpdate = () => {
    setUpdating(true);
    applyPwaUpdate();
  };

  return (
    <div
      className="pwa-update-banner pwa-update-banner--fixed motion-slide-down"
      role="status"
      aria-live="polite"
      aria-label="نسخه جدید برنامه آماده است"
    >
      <div className="pwa-update-banner__content">
        <span className="pwa-update-banner__icon" aria-hidden="true">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" y1="15" x2="12" y2="3" />
          </svg>
        </span>
        <p className="pwa-update-banner__text">
          نسخه جدید حامی آماده است — برای دیدن تغییرات به‌روزرسانی کنید.
        </p>
        <button
          type="button"
          className={`pwa-update-banner__btn${updating ? " pwa-update-banner__btn--loading" : ""}`}
          onClick={handleUpdate}
          disabled={updating}
          aria-busy={updating || undefined}
        >
          {updating ? "در حال به‌روزرسانی..." : "مشاهده نسخه جدید"}
        </button>
      </div>
    </div>
  );
}
