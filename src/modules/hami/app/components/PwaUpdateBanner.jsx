import { Download } from "lucide-react";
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
      className="pwa-update-banner pwa-update-banner--fixed motion-slide-down pointer-events-auto fixed inset-x-2.5 top-[max(10px,env(safe-area-inset-top))] z-[100190] mx-auto w-fit max-w-[calc(100%-20px)] [@media(min-width:481px)]:inset-x-3 [@media(min-width:481px)]:max-w-[min(560px,calc(100%-24px))]"
      role="status"
      aria-live="polite"
      aria-label="نسخه جدید برنامه آماده است"
    >
      <div className="pwa-update-banner__content flex min-h-[40px] flex-wrap items-start gap-2 rounded-2xl border border-slate-200 bg-white px-2.5 py-2 text-slate-900 shadow-card [@media(min-width:521px)]:flex-nowrap [@media(min-width:521px)]:items-center [@media(min-width:521px)]:py-1.5">
        <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[9px] bg-primary/10 text-primary" aria-hidden="true">
          <Download size={16} strokeWidth={2} />
        </span>
        <p className="min-w-0 flex-1 text-start text-[12px] font-semibold leading-[1.35]">
          نسخه جدید پذیرش۲۴ آماده است — برای دیدن تغییرات به‌روزرسانی کنید.
        </p>
        <button
          type="button"
          className="pwa-update-banner__btn mt-0.5 w-full shrink-0 whitespace-nowrap rounded-full bg-primary px-3 py-[7px] text-center text-[11.5px] font-bold text-white transition-opacity active:opacity-85 disabled:cursor-default disabled:opacity-85 [@media(min-width:521px)]:mt-0 [@media(min-width:521px)]:w-auto [@media(min-width:521px)]:py-[5px]"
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
