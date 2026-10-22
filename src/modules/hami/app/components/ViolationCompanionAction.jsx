import classNames from "@/common/utils/classNames";
import ReportViolationIcon from "./icons/ReportViolationIcon";
import BlockUserIcon from "./icons/BlockUserIcon";

const COPY = {
  report: {
    title: "گزارش تخلف به تیم حامی",
    description:
      "پیام مرتبط به‌صورت محرمانه برای بررسی ثبت می‌شود. طرف مقابل از گزارش مطلع نمی‌شود.",
    previewLabel: "پیام ثبت‌شده در گزارش",
    icon: ReportViolationIcon,
    tone: "report",
  },
  block: {
    title: "مسدود کردن این کاربر",
    description:
      "از ارسال پیام در تمام گفتگوهای مشترک جلوگیری می‌شود. دلیل مسدودیت به کاربر نشان داده می‌شود.",
    icon: BlockUserIcon,
    tone: "block",
  },
};

const ICON_TONE = {
  report: "bg-red-400/[0.14] text-red-600",
  block: "bg-red-500/[0.12] text-red-500",
};

export default function ViolationCompanionAction({
  variant,
  enabled,
  onEnabledChange,
  disabled = false,
  messagePreview = "",
  children = null,
}) {
  const config = COPY[variant];
  if (!config) return null;

  const Icon = config.icon;
  const previewText = (messagePreview || "").toString().trim();

  return (
    <section className="flex flex-col gap-2" aria-label="اقدام تکمیلی اختیاری">
      <div className="flex items-center justify-between gap-2">
        <span className="mb-[0.1rem] text-xs font-bold text-slate-500">اقدام تکمیلی</span>
        <span className="inline-flex items-center rounded-full border border-slate-400/[0.18] bg-slate-400/[0.12] px-[0.45rem] py-[0.15rem] text-[0.6875rem] font-semibold text-slate-400">
          اختیاری
        </span>
      </div>

      <button
        type="button"
        className={classNames(
          "grid w-full cursor-pointer grid-cols-[auto_1fr_auto] items-center gap-[0.7rem] rounded-[10px] border-[1.5px] px-3 py-[0.7rem] text-start transition-colors enabled:active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60",
          enabled
            ? "border-red-500/35 bg-red-50/75"
            : "border-black/[0.08] bg-white/80 hover:enabled:border-black/[0.14]"
        )}
        onClick={() => onEnabledChange(!enabled)}
        disabled={disabled}
        aria-pressed={enabled}
      >
        <span className={classNames("flex h-[2.35rem] w-[2.35rem] shrink-0 items-center justify-center rounded-[11px]", ICON_TONE[config.tone])}>
          <Icon size={18} />
        </span>
        <span className="flex min-w-0 flex-col gap-[0.2rem]">
          <span className="text-[0.8125rem] font-bold leading-[1.35] text-slate-900">{config.title}</span>
          <span className="text-xs leading-[1.55] text-slate-500">{config.description}</span>
        </span>
        <span className="shrink-0" aria-hidden>
          <span
            className={classNames(
              "relative block h-[1.35rem] w-[2.35rem] rounded-full transition-colors",
              enabled ? (config.tone === "report" ? "bg-red-600/85" : "bg-red-500/90") : "bg-slate-400/35"
            )}
          >
            <span
              className={classNames(
                "absolute top-0.5 block h-[1.05rem] w-[1.05rem] rounded-full bg-white shadow-[0_1px_3px_rgba(15,23,42,0.18)] transition-transform start-0.5",
                enabled && "rtl:-translate-x-4 ltr:translate-x-4"
              )}
            />
          </span>
        </span>
      </button>

      {enabled && (
        <div className="flex animate-doctor-content-in flex-col gap-[0.65rem] px-[0.1rem] pb-0 pt-[0.15rem]">
          {variant === "report" && previewText && (
            <div className="rounded-xl border border-black/[0.08] bg-white/80 px-[0.65rem] py-2">
              <div className="mb-[0.2rem] text-[0.6875rem] font-bold text-slate-500">{config.previewLabel}</div>
              <div className="max-h-[4.4em] overflow-hidden text-[0.8rem] leading-[1.45] text-slate-900">
                {previewText.slice(0, 180)}
                {previewText.length > 180 ? "…" : ""}
              </div>
            </div>
          )}
          {children ? <div>{children}</div> : null}
        </div>
      )}
    </section>
  );
}
