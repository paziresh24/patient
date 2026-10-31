import { SettingsButton } from "@/common/components/settings/settingsList";

/** The sheet's one action; the header's × cancels. */
export default function ViolationModalActions({
  onSubmit,
  submitLabel,
  submitting = false,
  submitType = "button",
  danger = true,
  formId,
}) {
  return (
    <div className="shrink-0 pb-[max(14px,env(safe-area-inset-bottom,0px))] pt-3">
      <SettingsButton
        type={submitType}
        form={submitType === "submit" && formId ? formId : undefined}
        onClick={submitType === "button" ? onSubmit : undefined}
        loading={submitting}
        className={danger ? "!bg-red-500" : undefined}
      >
        {submitLabel}
      </SettingsButton>
    </div>
  );
}
