import { useEffect } from "react";
import Modal from "@/common/components/atom/modal";
import classNames from "@/common/utils/classNames";

const BADGE_VARIANT = {
  compose: "h-8 gap-1.5 border-transparent !bg-white px-3 shadow-[0_1px_3px_rgba(0,0,0,0.14)]",
  pill: "gap-1 px-[7px] py-0.5 [@media(min-width:501px)]:gap-[5px] [@media(min-width:501px)]:px-2.5 [@media(min-width:501px)]:py-[3px] [@media(min-width:769px)]:gap-1 [@media(min-width:769px)]:py-0.5",
  float: "gap-[5px] px-[11px] py-[5px]",
};
const CHECK_VARIANT = {
  compose: "h-4 w-4 text-[10px]",
  pill: "h-3 w-3 text-[8px] [@media(min-width:501px)]:h-3.5 [@media(min-width:501px)]:w-3.5 [@media(min-width:501px)]:text-[9px] [@media(min-width:769px)]:text-[8px]",
  float: "h-[13px] w-[13px] text-[8px]",
};
const TEXT_VARIANT = {
  compose: "!font-medium text-[13px]",
  pill: "text-[10px] [@media(min-width:501px)]:text-[11px] [@media(min-width:769px)]:text-[10px]",
  float: "text-[10px]",
};

export function EasybookPaidBadge({ onClick, variant = "pill", iconOnly = false }) {
  return (
    <button
      type="button"
      className={classNames(
        `easybook-paid-badge easybook-paid-badge--${variant}`,
        "inline-flex shrink-0 cursor-pointer items-center rounded-full border border-green-600/25 bg-green-50 transition [font:inherit] active:scale-[0.98]",
        BADGE_VARIANT[variant] ?? "gap-1 px-[7px] py-0.5"
      )}
      onClick={onClick}
      aria-label="پرداخت شده — نمایش اطلاعات"
      title="اطلاعات پرداخت"
    >
      <span className={classNames("easybook-paid-badge__check inline-flex items-center justify-center rounded-full bg-green-500 font-bold leading-none text-white", CHECK_VARIANT[variant] ?? "h-3 w-3 text-[8px]")} aria-hidden="true">
        ✓
      </span>
      {!iconOnly && (<span className={classNames("easybook-paid-badge__text whitespace-nowrap font-bold leading-[1.2] tracking-tight text-green-800", TEXT_VARIANT[variant] ?? "text-[10px]")}>پرداخت شده</span>)}
    </button>
  );
}

export function EasybookPaidStrip({ onClick }) {
  return (
    <div className="easybook-paid-float pointer-events-none absolute -top-px z-[4] hidden leading-[0] [inset-inline-end:1rem] [@media(max-width:768px)]:block [&_.easybook-paid-badge]:pointer-events-auto">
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
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-green-50 text-[13px] font-black leading-none text-green-600"
            aria-hidden="true"
          >
            ✓
          </span>
          <span id="easybook-paid-modal-title" className="text-[0.9375rem] font-medium text-green-800">
            پرداخت شده
          </span>
        </span>
      }
    >
      <div dir="rtl" role="dialog" aria-modal="true" aria-labelledby="easybook-paid-modal-title">
        <p className="m-0 text-start text-sm leading-[1.65] text-slate-800">
          این گفت‌وگو در قالب ویزیت آنلاین پذیرش ۲۴ انجام می‌شود و هزینه آن پرداخت شده است. برای این گفت‌وگو نیاز به
          پرداخت هیچ مبلغی خارج از پذیرش ۲۴ نیست.
        </p>
        <button
          type="button"
          className="mt-4 block w-full cursor-pointer rounded-xl border-0 bg-green-600 px-3.5 py-3 text-sm font-medium text-white transition active:opacity-90"
          onClick={onClose}
        >
          متوجه شدم
        </button>
      </div>
    </Modal>
  );
}
