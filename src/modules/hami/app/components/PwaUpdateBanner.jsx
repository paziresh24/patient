import { useEffect, useState } from "react";
import { applyPwaUpdate, subscribePwaUpdate } from "../pwa/pwaUpdate";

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
      className="pwa-update-banner pwa-update-banner--fixed motion-slide-down pointer-events-auto fixed inset-x-2.5 top-[max(10px,env(safe-area-inset-top))] z-[100190] mx-auto w-fit max-w-[calc(100%-20px)] min-[481px]:inset-x-3 min-[481px]:max-w-[min(560px,calc(100%-24px))]"
      role="status"
      aria-live="polite"
      aria-label="نسخه جدید برنامه آماده است"
    >
      <div className="pwa-update-banner__content flex min-h-[40px] flex-wrap items-start gap-2 rounded-2xl border border-slate-200 bg-white/95 px-2.5 py-2 text-slate-900 shadow-card backdrop-blur-[14px] min-[521px]:flex-nowrap min-[521px]:items-center min-[521px]:py-1.5">
        <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[9px] bg-primary/10 text-primary" aria-hidden="true">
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
        <p className="min-w-0 flex-1 text-start text-[12px] font-semibold leading-[1.35]">
          نسخه جدید حامی آماده است — برای دیدن تغییرات به‌روزرسانی کنید.
        </p>
        <button
          type="button"
          className="pwa-update-banner__btn mt-0.5 w-full shrink-0 whitespace-nowrap rounded-full bg-primary px-3 py-[7px] text-center text-[11.5px] font-bold text-white transition-opacity active:opacity-85 disabled:cursor-default disabled:opacity-85 min-[521px]:mt-0 min-[521px]:w-auto min-[521px]:py-[5px]"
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
