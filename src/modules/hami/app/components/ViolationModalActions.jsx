import classNames from "@/common/utils/classNames";

const BTN =
  "w-full min-w-0 cursor-pointer whitespace-nowrap rounded-xl border px-3.5 py-[11px] text-[0.88rem] font-bold [-webkit-tap-highlight-color:transparent] transition disabled:cursor-default disabled:opacity-55";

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
  return (
    <div className="mt-0 grid shrink-0 grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] gap-2 border-t border-black/[0.08] bg-transparent pb-[max(14px,env(safe-area-inset-bottom,0px))] pt-3">
      <button
        type={submitType}
        className={classNames(
          BTN,
          danger
            ? "border-red-600 bg-red-600 text-white hover:enabled:border-red-700 hover:enabled:bg-red-700"
            : "border-primary bg-primary text-white hover:enabled:brightness-95"
        )}
        form={submitType === "submit" && formId ? formId : undefined}
        onClick={submitType === "button" ? onSubmit : undefined}
        disabled={submitting}
      >
        {submitting ? "در حال ارسال..." : submitLabel}
      </button>
      <button
        type="button"
        className={classNames(BTN, "border-black/[0.08] bg-white/70 text-slate-900")}
        onClick={onCancel}
        disabled={submitting}
      >
        {cancelLabel}
      </button>
    </div>
  );
}
