import { VIOLATION_REASONS } from "../constants/violationReasons";
import "./ViolationActionModal.css";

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
    <div className="violation-action-modal__reasons">
      <span className="violation-action-modal__section-label">{label}</span>
      {reasons.map((reason) => {
        const itemValue = reason[valueKey];
        return (
          <label key={reason.id} className="violation-action-modal__reason-item">
            <input
              type="radio"
              name={name}
              value={itemValue}
              checked={value === itemValue}
              onChange={() => onChange(itemValue)}
              disabled={disabled}
            />
            <span>{reason.label}</span>
          </label>
        );
      })}
    </div>
  );
}
