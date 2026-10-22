import ReportViolationIcon from "./icons/ReportViolationIcon";
import BlockUserIcon from "./icons/BlockUserIcon";
import "./ViolationActionModal.css";
import "./ViolationCompanionAction.css";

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
    <section className="violation-companion" aria-label="اقدام تکمیلی اختیاری">
      <div className="violation-companion__head">
        <span className="violation-action-modal__section-label">اقدام تکمیلی</span>
        <span className="violation-companion__badge">اختیاری</span>
      </div>

      <button
        type="button"
        className={`violation-companion__card violation-companion__card--${config.tone}${
          enabled ? " violation-companion__card--active" : ""
        }`}
        onClick={() => onEnabledChange(!enabled)}
        disabled={disabled}
        aria-pressed={enabled}
      >
        <span className={`violation-companion__icon violation-companion__icon--${config.tone}`}>
          <Icon size={18} />
        </span>
        <span className="violation-companion__content">
          <span className="violation-companion__title">{config.title}</span>
          <span className="violation-companion__description">{config.description}</span>
        </span>
        <span className="violation-companion__switch" aria-hidden>
          <span className={`violation-companion__switch-track${enabled ? " violation-companion__switch-track--on" : ""}`}>
            <span className="violation-companion__switch-thumb" />
          </span>
        </span>
      </button>

      {enabled && (
        <div className="violation-companion__panel">
          {variant === "report" && previewText && (
            <div className="violation-action-modal__preview">
              <div className="violation-action-modal__preview-label">{config.previewLabel}</div>
              <div className="violation-action-modal__preview-body">
                {previewText.slice(0, 180)}
                {previewText.length > 180 ? "…" : ""}
              </div>
            </div>
          )}
          {children ? <div className="violation-companion__panel-body">{children}</div> : null}
        </div>
      )}
    </section>
  );
}
