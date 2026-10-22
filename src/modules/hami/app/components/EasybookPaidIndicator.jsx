import { useEffect } from "react";
import Modal from "@/common/components/atom/modal";
import classNames from "@/common/utils/classNames";

const BADGE_VARIANT = {
  pill: "gap-1 px-[7px] py-0.5 min-[501px]:gap-[5px] min-[501px]:px-2.5 min-[501px]:py-[3px] min-[769px]:gap-1 min-[769px]:py-0.5",
  float: "gap-[5px] border-green-500/[0.28] bg-gradient-to-br from-green-50/95 to-green-100/90 px-[11px] py-[5px] shadow-[0_2px_10px_rgba(34,197,94,0.12)] hover:border-green-500/40 hover:shadow-[0_3px_12px_rgba(34,197,94,0.16)]",
};
const CHECK_VARIANT = {
  pill: "h-3 w-3 text-[8px] min-[501px]:h-3.5 min-[501px]:w-3.5 min-[501px]:text-[9px] min-[769px]:text-[8px]",
  float: "h-[13px] w-[13px] text-[8px]",
};
const TEXT_VARIANT = {
  pill: "text-[10px] min-[501px]:text-[11px] min-[769px]:text-[10px]",
  float: "text-[10px]",
};

export function EasybookPaidBadge({ onClick, variant = "pill" }) {
  return (
    <button
      type="button"
      className={classNames(
        `easybook-paid-badge easybook-paid-badge--${variant}`,
        "inline-flex shrink-0 cursor-pointer items-center rounded-full border border-green-500/[0.24] bg-gradient-to-br from-green-50 to-green-100 shadow-[0_0_0_1px_rgba(255,255,255,0.95),0_1px_5px_rgba(34,197,94,0.14)] transition [font:inherit] hover:border-green-500/[0.38] active:scale-[0.98]",
        BADGE_VARIANT[variant] ?? "gap-1 px-[7px] py-0.5"
      )}
      onClick={onClick}
      aria-label="پرداخت شده — نمایش اطلاعات"
      title="اطلاعات پرداخت"
    >
      <span className={classNames("easybook-paid-badge__check inline-flex items-center justify-center rounded-full bg-green-500 font-black leading-none text-white shadow-[0_1px_3px_rgba(34,197,94,0.2)]", CHECK_VARIANT[variant] ?? "h-3 w-3 text-[8px]")} aria-hidden="true">
        ✓
      </span>
      <span className={classNames("easybook-paid-badge__text whitespace-nowrap font-bold leading-[1.2] tracking-tight text-green-800", TEXT_VARIANT[variant] ?? "text-[10px]")}>پرداخت شده</span>
    </button>
  );
}

export function EasybookPaidStrip({ onClick }) {
  return (
    <div className="easybook-paid-float pointer-events-none absolute -top-px z-[4] hidden leading-[0] [inset-inline-end:1rem] max-[768px]:block [&_.easybook-paid-badge]:pointer-events-auto">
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

  return (
    <Modal
      isOpen={!!open}
      onClose={onClose}
      title={
        <span className="flex min-w-0 items-center gap-2">
          <span
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[10px] border border-green-200 bg-green-50 text-[13px] font-black leading-none text-green-600"
            aria-hidden="true"
          >
            ✓
          </span>
          <span id="easybook-paid-modal-title" className="text-[0.9375rem] font-extrabold text-green-800">
            پرداخت شده
          </span>
        </span>
      }
    >
      <div dir="rtl" role="dialog" aria-modal="true" aria-labelledby="easybook-paid-modal-title">
        <p className="m-0 text-start text-sm leading-[1.65] text-slate-800">
          این گفتگو در قالب ویزیت آنلاین پذیرش ۲۴ انجام می‌شود و هزینه آن پرداخت شده است. برای این گفتگو نیاز به
          پرداخت هیچ مبلغی خارج از پذیرش ۲۴ نیست.
        </p>
        <button
          type="button"
          className="mt-4 block w-full cursor-pointer rounded-[14px] border border-white/20 bg-gradient-to-br from-green-500 to-green-700 px-3.5 py-[11px] text-sm font-bold text-white shadow-[0_2px_10px_rgba(22,163,74,0.22)] transition hover:brightness-[1.03] active:scale-[0.98]"
          onClick={onClose}
        >
          متوجه شدم
        </button>
      </div>
    </Modal>
  );
}
