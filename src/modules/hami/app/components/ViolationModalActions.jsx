import "../styles/app-sheet-modal.css";

export default function ViolationModalActions({
  onCancel,
  onSubmit,
  cancelLabel = "انصراف",
  submitLabel,
  submitting = false,
  submitType = "button",
  danger = true,
  formId,
}) {
  const primaryClass = danger ? "asm-btn asm-btn--danger" : "asm-btn asm-btn--primary";

  return (
    <div className="asm-actions">
      <button
        type={submitType}
        className={primaryClass}
        form={submitType === "submit" && formId ? formId : undefined}
        onClick={submitType === "button" ? onSubmit : undefined}
        disabled={submitting}
      >
        {submitting ? "در حال ارسال..." : submitLabel}
      </button>
      <button
        type="button"
        className="asm-btn"
        onClick={onCancel}
        disabled={submitting}
      >
        {cancelLabel}
      </button>
    </div>
  );
}
