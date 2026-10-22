import "./UploadProgressRing.css";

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
        className={`upload-progress-ring__svg${indeterminate ? " upload-progress-ring__svg--spinning" : ""}`.trim()}
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        aria-hidden
      >
        <circle
          className="upload-progress-ring__track"
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
        />
        <circle
          className="upload-progress-ring__fill"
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
      <span className="upload-progress-ring__icon" aria-hidden>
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
        className={`upload-progress-ring ${className}`.trim()}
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
      className={`upload-progress-ring ${className}`.trim()}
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
