import classNames from "@/common/utils/classNames";
// فقط قاعده‌های مشترک با AudioWaveformPlayer و MessageAttachments (voice-track*, attachment-upload-overlay)
import "./UploadProgressRing.css";

const RING_CLASS = classNames(
  "upload-progress-ring relative inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full border-none p-0 text-white",
  "bg-slate-900/40 backdrop-blur-[6px] shadow-[0_2px_10px_rgba(15,23,42,0.18),inset_0_0_0_1px_rgba(255,255,255,0.12)]",
  "transition-[transform,background-color,box-shadow] duration-150 enabled:hover:scale-[1.04] enabled:hover:bg-slate-900/55 enabled:active:scale-[0.96] disabled:cursor-default disabled:opacity-[0.65]",
  // asDiv: بدون :disabled
  "[&:not(button)]:hover:scale-[1.04] [&:not(button)]:hover:bg-slate-900/55",
  // کوچک، کنار زمان پیام
  "[&.upload-progress-ring--inline]:bg-white/90 [&.upload-progress-ring--inline]:text-slate-500 [&.upload-progress-ring--inline]:shadow-[0_1px_4px_rgba(15,23,42,0.08),inset_0_0_0_1px_rgba(15,23,42,0.06)]",
  "[&.upload-progress-ring--inline:hover]:bg-white/95 [&.upload-progress-ring--inline:hover]:text-red-500",
  "[[data-theme=dark]_&.upload-progress-ring--inline]:bg-slate-800/90 [[data-theme=dark]_&.upload-progress-ring--inline]:text-slate-300 [[data-theme=dark]_&.upload-progress-ring--inline]:shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)]",
  // دکمه‌ی ارسال
  "[&.upload-progress-ring--send]:bg-primary/[0.14] [&.upload-progress-ring--send]:text-primary [&.upload-progress-ring--send]:shadow-none",
  // جای ثابت کنار موج صدا
  "[&.upload-progress-ring--voice-slot]:h-[34px] [&.upload-progress-ring--voice-slot]:w-[34px] [&.upload-progress-ring--voice-slot]:min-w-[34px] [&.upload-progress-ring--voice-slot]:shrink-0"
);
const TRACK_CLASS =
  "upload-progress-ring__track stroke-white/[0.22] [.upload-progress-ring--inline_&]:stroke-slate-500/[0.22] [[data-theme=dark]_.upload-progress-ring--inline_&]:stroke-slate-400/[0.28] [.upload-progress-ring--send_&]:stroke-primary/20";
const FILL_CLASS =
  "upload-progress-ring__fill stroke-white transition-[stroke-dashoffset] duration-[120ms] ease-linear [stroke-linecap:round] [.upload-progress-ring--inline_&]:stroke-primary [.upload-progress-ring--send_&]:stroke-primary";

/**
 * حلقه پیشرفت دایره‌ای با ضربدر وسط — برای لغو آپلود (مشابه تلگرام/واتساپ)
 */
export default function UploadProgressRing({
  progress = 0,
  onCancel,
  size = 28,
  strokeWidth = 2.5,
  className = "",
  ariaLabel = "لغو آپلود",
  disabled = false,
  asDiv = false,
}) {
  const clamped = Math.min(100, Math.max(0, Number(progress) || 0));
  const center = size / 2;
  const radius = Math.max(1, (size - strokeWidth) / 2 - 0.5);
  const circumference = 2 * Math.PI * radius;
  // وقتی هنوز پیشرفت واقعی نداریم، یک کمان نامعینِ چرخان نشان بده
  const indeterminate = clamped <= 0;
  const dashArray = indeterminate ? `${circumference * 0.28} ${circumference}` : circumference;
  const dashOffset = indeterminate ? 0 : circumference - (clamped / 100) * circumference;

  const handleClick = (e) => {
    e.stopPropagation();
    if (!disabled) onCancel?.(e);
  };

  const content = (
    <>
      <svg
        className={classNames("upload-progress-ring__svg absolute inset-0 block", indeterminate && "upload-progress-ring__svg--spinning origin-center animate-[spin_1s_linear_infinite]")}
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        aria-hidden
      >
        <circle
          className={TRACK_CLASS}
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
        />
        <circle
          className={FILL_CLASS}
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          strokeDasharray={dashArray}
          strokeDashoffset={dashOffset}
          transform={`rotate(-90 ${center} ${center})`}
        />
      </svg>
      <span className="upload-progress-ring__icon relative z-[1] inline-flex items-center justify-center leading-[0] opacity-95" aria-hidden>
        <svg width={size * 0.38} height={size * 0.38} viewBox="0 0 24 24" fill="none">
          <path
            d="M18 6L6 18M6 6l12 12"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </svg>
      </span>
    </>
  );

  if (asDiv) {
    return (
      <div
        className={classNames(RING_CLASS, className)}
        style={{ width: size, height: size }}
        onClick={handleClick}
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-disabled={disabled || undefined}
        aria-label={ariaLabel}
        title={ariaLabel}
        onKeyDown={(e) => {
          if (disabled) return;
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onCancel?.(e);
          }
        }}
      >
        {content}
      </div>
    );
  }

  return (
    <button
      type="button"
      className={classNames(RING_CLASS, className)}
      style={{ width: size, height: size }}
      onClick={handleClick}
      disabled={disabled}
      aria-label={ariaLabel}
      title={ariaLabel}
    >
      {content}
    </button>
  );
}
