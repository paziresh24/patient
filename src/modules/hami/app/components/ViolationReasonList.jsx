import { VIOLATION_REASONS } from "../constants/violationReasons";

export default function ViolationReasonList({
  name,
  value,
  onChange,
  disabled = false,
  reasons = VIOLATION_REASONS,
  valueKey = "reportCode",
  label = "دلیل تخلف را انتخاب کنید",
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="mb-[0.1rem] text-xs font-medium text-primary">{label}</span>
      {reasons.map((reason) => {
        const itemValue = reason[valueKey];
        return (
          <label
            key={reason.id}
            className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-slate-900 transition-colors hover:bg-red-600/[0.04] has-[:checked]:border-red-600/40 has-[:checked]:bg-red-50/75"
          >
            <input
              type="radio"
              name={name}
              value={itemValue}
              checked={value === itemValue}
              onChange={() => onChange(itemValue)}
              disabled={disabled}
              className="m-0 shrink-0 accent-red-600"
            />
            <span className="text-[0.84rem] font-semibold leading-[1.35]">{reason.label}</span>
          </label>
        );
      })}
    </div>
  );
}
