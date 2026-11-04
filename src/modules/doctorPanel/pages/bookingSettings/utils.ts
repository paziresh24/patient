import type { NelsonSettingRecord } from '../../apis/bookingSettings';
import { bsT } from './messages';

export const ONLINE_VISIT_CENTER_ID = '5532';

export const BOOKING_DEFAULTS = { fromDays: 0, toDays: 60, refundHours: 5 } as const;

export type BookingCenter = {
  id: string | number;
  user_center_id: string | number;
  name: string;
  center_type?: number;
  type_id?: number;
  disable_booking?: boolean;
  is_active_booking?: boolean;
  address?: string;
};

export type BookingSectionId = 'dateRange' | 'cancellation' | 'chatAutoClose' | 'chatAfterClose';

const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

export const toEnglishDigits = (value: string) =>
  String(value)
    .replace(/[۰-۹]/g, d => String(PERSIAN_DIGITS.indexOf(d)))
    .replace(/[٠-٩]/g, d => String(ARABIC_DIGITS.indexOf(d)));

export const toFaDigits = (value: string | number) => toEnglishDigits(String(value)).replace(/\d/g, d => PERSIAN_DIGITS[Number(d)]);

const isRecord = (value: unknown): value is Record<string, unknown> => value != null && typeof value === 'object' && !Array.isArray(value);

export const getCenterType = (center: BookingCenter): number | undefined => center.center_type ?? center.type_id;

/** مطب فیزیکی (type 1) + ویزیت آنلاین ۵۵۳۲ (type 3). */
export const normalizeBookingCenters = (raw: unknown): BookingCenter[] => {
  const list: unknown[] = Array.isArray(raw) ? raw : isRecord(raw) ? ((raw.data || raw.centers || []) as unknown[]) : [];
  const mapped: BookingCenter[] = [];
  (Array.isArray(list) ? list : []).forEach(item => {
    if (!isRecord(item) || item.id == null) return;
    const typeId = item.center_type ?? item.type_id ?? item.typeId;
    const center: BookingCenter = {
      id: item.id as string | number,
      user_center_id: (item.user_center_id ?? item.userCenterId ?? item.user_centerId ?? item.id) as string | number,
      name: String(item.name ?? item.title ?? ''),
      center_type: typeId != null ? Number(typeId) : undefined,
      type_id: typeId != null ? Number(typeId) : undefined,
      disable_booking: item.disable_booking === true,
      is_active_booking: item.is_active_booking === true,
      address: item.address != null ? String(item.address) : undefined,
    };
    if (center.name.length > 0) mapped.push(center);
  });
  return mapped.filter(center => {
    const typeId = getCenterType(center);
    if (String(center.id) === ONLINE_VISIT_CENTER_ID && typeId === 3) return true;
    return typeId === 1;
  });
};

export const isOnlineVisitBookingCenter = (center: BookingCenter | null | undefined) =>
  center != null && String(center.id) === ONLINE_VISIT_CENTER_ID;

export const isActiveOfficeBookingCenter = (center: BookingCenter) =>
  String(center.id) !== ONLINE_VISIT_CENTER_ID && getCenterType(center) === 1 && center.disable_booking !== true;

const settingNotFound = (records: NelsonSettingRecord[]) => records.some(record => record.message === 'این تنظیم برای کاربر وجود ندارد');

export const parseBookingDateRange = (records: NelsonSettingRecord[]) => {
  const fallback = { from: String(BOOKING_DEFAULTS.fromDays), to: String(BOOKING_DEFAULTS.toDays) };
  if (settingNotFound(records) || records.length === 0 || !records[0]?.value) return fallback;
  try {
    const parsed = JSON.parse(records[0].value) as { from?: unknown; to?: unknown };
    return {
      from: toEnglishDigits(String(parsed.from ?? BOOKING_DEFAULTS.fromDays)),
      to: toEnglishDigits(String(parsed.to ?? BOOKING_DEFAULTS.toDays)),
    };
  } catch {
    return fallback;
  }
};

export const parseRefundHours = (records: NelsonSettingRecord[]): string => {
  if (settingNotFound(records) || records.length === 0 || records[0]?.value == null) return String(BOOKING_DEFAULTS.refundHours);
  return toEnglishDigits(String(records[0].value));
};

export const isOnlinePaymentActive = (records: NelsonSettingRecord[]): boolean => {
  if (records.length === 0 || records[0]?.value == null) return false;
  return toEnglishDigits(String(records[0].value)) === '1';
};

export const clampNonNegativeInput = (value: string): string => {
  const normalized = toEnglishDigits(value).trim();
  if (normalized === '') return '';
  const numeric = Number(normalized);
  if (!Number.isFinite(numeric)) return value;
  if (numeric < 0) return '0';
  return String(Math.trunc(numeric));
};

/** Digits typed in any script → clean non-negative integer string. */
export const sanitizeDaysInput = (value: string) => clampNonNegativeInput(toEnglishDigits(value).replace(/[^\d]/g, ''));

export const formatDayOffsetLabel = (value: string): string => {
  const normalized = toEnglishDigits(value);
  if (normalized === '0') return bsT('common', 'today');
  if (normalized === '1') return bsT('common', 'tomorrow');
  return toFaDigits(normalized);
};

/* ---- بستن گفتگو ---- */

export const CHAT_IDLE_HOURS_MIN = 0;
export const CHAT_IDLE_HOURS_MAX = 240;
export const CHAT_LIFETIME_DAYS_MIN = 1;
export const CHAT_LIFETIME_DAYS_MAX = 10;
export const CHAT_HOURS_PER_DAY = 24;
export const CHAT_REPLY_DAYS_MIN = 1;
export const CHAT_REPLY_DAYS_MAX = 240;

export const CHAT_CLOSED_MODES = ['DIRECT_REPLY', 'REQUEST_ONLY', 'READ_ONLY'] as const;
export type ChatClosedMode = (typeof CHAT_CLOSED_MODES)[number];

export type ChatLifecycleForm = {
  auto_close_hours: number | null;
  auto_close_idle_hours: number | null;
  closed_chat_mode: ChatClosedMode | null;
  closed_reply_days_limit: number | null;
  require_reopen_reason: boolean | null;
  allow_reopen_after_rejection: boolean | null;
};

export type ChatLifecycleDefaults = Partial<{
  auto_close_hours: number;
  auto_close_idle_hours: number;
  closed_chat_mode: ChatClosedMode;
  closed_reply_days_limit: number;
  require_reopen_reason: boolean;
  allow_reopen_after_rejection: boolean;
}>;

export type ChatLifecycleBundle = { defaults: ChatLifecycleDefaults; global: Partial<ChatLifecycleForm> };

const FIELDS = [
  'auto_close_hours',
  'auto_close_idle_hours',
  'closed_chat_mode',
  'closed_reply_days_limit',
  'require_reopen_reason',
  'allow_reopen_after_rejection',
] as const;

const parseNullableNumber = (value: unknown): number | null => {
  if (value == null) return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? Math.trunc(numeric) : null;
};

const parseNullableBoolean = (value: unknown): boolean | null => {
  if (value == null) return null;
  if (typeof value === 'boolean') return value;
  if (value === 1 || value === '1') return true;
  if (value === 0 || value === '0') return false;
  return null;
};

const parseNullableMode = (value: unknown): ChatClosedMode | null =>
  typeof value === 'string' && (CHAT_CLOSED_MODES as readonly string[]).includes(value) ? (value as ChatClosedMode) : null;

export const emptyChatLifecycleForm = (): ChatLifecycleForm => ({
  auto_close_hours: null,
  auto_close_idle_hours: null,
  closed_chat_mode: null,
  closed_reply_days_limit: null,
  require_reopen_reason: null,
  allow_reopen_after_rejection: null,
});

export const parseChatLifecycleBundle = (raw: unknown): ChatLifecycleBundle => {
  const root = isRecord(raw) ? raw : {};
  const defaultsRaw = isRecord(root.defaults) ? root.defaults : {};
  const globalRaw = isRecord(root.global) ? root.global : {};

  const defaults: ChatLifecycleDefaults = {
    auto_close_hours: parseNullableNumber(defaultsRaw.auto_close_hours) ?? undefined,
    auto_close_idle_hours: parseNullableNumber(defaultsRaw.auto_close_idle_hours) ?? undefined,
    closed_chat_mode: parseNullableMode(defaultsRaw.closed_chat_mode) ?? undefined,
    closed_reply_days_limit: parseNullableNumber(defaultsRaw.closed_reply_days_limit) ?? undefined,
    require_reopen_reason: parseNullableBoolean(defaultsRaw.require_reopen_reason) ?? undefined,
    allow_reopen_after_rejection: parseNullableBoolean(defaultsRaw.allow_reopen_after_rejection) ?? undefined,
  };

  const global: Partial<ChatLifecycleForm> = {};
  FIELDS.forEach(field => {
    if (!Object.prototype.hasOwnProperty.call(globalRaw, field)) return;
    if (field === 'closed_chat_mode') global[field] = parseNullableMode(globalRaw[field]);
    else if (field === 'require_reopen_reason' || field === 'allow_reopen_after_rejection') global[field] = parseNullableBoolean(globalRaw[field]);
    else global[field] = parseNullableNumber(globalRaw[field]);
  });
  return { defaults, global };
};

export const formFromBundle = (bundle: ChatLifecycleBundle): ChatLifecycleForm => {
  const next = emptyChatLifecycleForm();
  FIELDS.forEach(field => {
    (next as Record<string, unknown>)[field] = Object.prototype.hasOwnProperty.call(bundle.global, field) ? bundle.global[field] : null;
  });
  return next;
};

export const effectiveValue = <T>(formVal: T | null | undefined, defaultVal: T | undefined): T | undefined => (formVal != null ? formVal : defaultVal);

export const clampLifetimeDays = (value: number) => Math.min(CHAT_LIFETIME_DAYS_MAX, Math.max(CHAT_LIFETIME_DAYS_MIN, Math.trunc(value)));
export const lifetimeDaysToHours = (days: number) => clampLifetimeDays(days) * CHAT_HOURS_PER_DAY;
export const lifetimeHoursToDays = (hours: number) =>
  !Number.isFinite(hours) || hours <= 0 ? CHAT_LIFETIME_DAYS_MIN : clampLifetimeDays(Math.round(hours / CHAT_HOURS_PER_DAY));
/** Normalize any hour value onto the day×24 grid used by the UI. */
export const clampLifetimeHours = (value: number) => lifetimeDaysToHours(lifetimeHoursToDays(value));
export const clampIdleHours = (value: number) => Math.min(CHAT_IDLE_HOURS_MAX, Math.max(CHAT_IDLE_HOURS_MIN, Math.trunc(value)));
export const clampReplyDays = (value: number) => Math.min(CHAT_REPLY_DAYS_MAX, Math.max(CHAT_REPLY_DAYS_MIN, Math.trunc(value)));

/** True when the idle delay can prevent closing within the configured lifetime. */
export const isIdleHoursGteLifetimeHours = (lifetimeHours: number | null | undefined, idleHours: number | null | undefined): boolean => {
  if (lifetimeHours == null || idleHours == null || !Number.isFinite(lifetimeHours) || !Number.isFinite(idleHours) || lifetimeHours <= 0) return false;
  return idleHours >= lifetimeHours;
};

export const buildChatLifecycleSavePayload = (form: ChatLifecycleForm): Partial<ChatLifecycleForm> => {
  const payload: Record<string, unknown> = {};
  FIELDS.forEach(field => {
    payload[field] = form[field];
  });
  return payload as Partial<ChatLifecycleForm>;
};

export const isAutoCloseSectionDirty = (form: ChatLifecycleForm, baseline: ChatLifecycleForm) =>
  form.auto_close_hours !== baseline.auto_close_hours || form.auto_close_idle_hours !== baseline.auto_close_idle_hours;

export const isAfterCloseSectionDirty = (form: ChatLifecycleForm, baseline: ChatLifecycleForm) =>
  form.closed_chat_mode !== baseline.closed_chat_mode ||
  form.closed_reply_days_limit !== baseline.closed_reply_days_limit ||
  form.require_reopen_reason !== baseline.require_reopen_reason ||
  form.allow_reopen_after_rejection !== baseline.allow_reopen_after_rejection;

export const rangeOptions = (min: number, max: number): number[] => {
  const start = Math.trunc(min);
  const end = Math.trunc(max);
  return end < start ? [] : Array.from({ length: end - start + 1 }, (_, index) => start + index);
};
