import { VIOLATION_REASONS, getViolationLabelByBlockCode } from "./violationReasons";

export const BLOCK_REASONS = VIOLATION_REASONS.map((reason) => ({
  code: reason.blockCode,
  label: reason.label,
}));

export const BLOCK_DURATION_PRESETS = [
  { id: "day", label: "۱ روز", days: 1 },
  { id: "week", label: "۱ هفته", days: 7 },
  { id: "month", label: "۱ ماه", days: 30 },
  { id: "year", label: "۱ سال", days: 365 },
];

export const DEFAULT_BLOCK_DURATION_PRESET_ID = "week";

export const DEFAULT_BLOCK_DURATION_DAYS =
  BLOCK_DURATION_PRESETS.find((p) => p.id === DEFAULT_BLOCK_DURATION_PRESET_ID)?.days ?? 7;

export function getBlockReasonLabel(code) {
  return getViolationLabelByBlockCode(code);
}
