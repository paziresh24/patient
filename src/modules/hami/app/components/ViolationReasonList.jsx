import { SettingsRadio, SettingsRow, SettingsSection } from "@/common/components/settings/settingsList";
import { VIOLATION_REASONS } from "../constants/violationReasons";

export default function ViolationReasonList({
  value,
  onChange,
  disabled = false,
  reasons = VIOLATION_REASONS,
  valueKey = "reportCode",
  label = "دلیل تخلف را انتخاب کنید",
  footer,
}) {
  return (
    <SettingsSection title={label} footer={footer} dividers={false}>
      <div role="radiogroup" aria-label={label}>
        {reasons.map((reason) => {
          const itemValue = reason[valueKey];
          return (
            <SettingsRow
              key={reason.id}
              title={reason.label}
              onClick={disabled ? undefined : () => onChange(itemValue)}
              end={<SettingsRadio checked={value === itemValue} />}
            />
          );
        })}
      </div>
    </SettingsSection>
  );
}
