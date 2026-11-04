/** API روز را 1–7 برمی‌گرداند: 6=شنبه، 7=یکشنبه، 1=دوشنبه، …، 5=جمعه */
export const API_DAY_TO_JALALI_INDEX: Record<number, number> = { 1: 2, 2: 3, 3: 4, 4: 5, 5: 6, 6: 0, 7: 1 };
export const DISPLAY_ORDER = [6, 7, 1, 2, 3, 4, 5] as const;

const DAY_NAMES = ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنج‌شنبه', 'جمعه'];

/** حداکثر زمان مجاز: ۲۳:۵۹ (وب‌سرویس ۲۴:۰۰ را پشتیبانی نمی‌کند) */
export const MAX_TIME_MINUTES = 23 * 60 + 59;
export const LONG_HOURS_THRESHOLD_HOURS = 10;
/** گزینه‌های مدت ویزیت دلخواه: ۵ تا ۱۲۰ دقیقه (ضرایب ۵) */
export const CUSTOM_DURATION_OPTIONS = Array.from({ length: 24 }, (_, i) => (i + 1) * 5);

export interface EditableSlot {
  day: number;
  from: string;
  to: string;
}

export interface DurationMismatchSlot {
  index: number;
  day: number;
  from: string;
  to: string;
  suggestedTo: string;
}

export function getDayName(apiDay: number): string {
  const idx = API_DAY_TO_JALALI_INDEX[apiDay];
  return idx === undefined ? '' : DAY_NAMES[idx];
}

export function timeToMinutes(t: string): number {
  const [h, m] = t.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

export function minutesToTime(totalMinutes: number): string {
  const capped = Math.min(MAX_TIME_MINUTES, Math.max(0, totalMinutes));
  const h = Math.floor(capped / 60);
  const m = Math.floor(capped % 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function isTimeRangeValid(from: string, to: string): boolean {
  const f = timeToMinutes(from);
  const t = timeToMinutes(to);
  return Number.isFinite(f) && Number.isFinite(t) && f < t && f >= 0 && t <= MAX_TIME_MINUTES;
}

export function slotDurationMinutes(from: string, to: string): number {
  const f = timeToMinutes(from);
  const t = timeToMinutes(to);
  return t <= f ? 0 : t - f;
}

/** پارس ورودی کاربر به "HH:mm" یا null اگر نامعتبر؛ ورودی‌های جزئی مثل 12:3 را به 12:30 تبدیل می‌کند */
export function parseTimeInput(raw: string): string | null {
  const s = raw.trim().replace(/٫|,/g, ':');
  const match = s.match(/^(\d{1,2}):?(\d{0,2})$/);
  if (!match) return null;
  const h = Math.min(23, Math.max(0, parseInt(match[1], 10)));
  const mPart = match[2] ?? '';
  const m =
    mPart.length === 0
      ? 0
      : mPart.length === 1
        ? Math.min(59, Math.max(0, parseInt(mPart, 10) * 10))
        : Math.min(59, Math.max(0, parseInt(mPart.slice(0, 2), 10)));
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** گزینه‌های ساعت شروع: هر duration دقیقه از ۰۰:۰۰ تا حداکثر ۲۳:۵۹ */
export function getStartTimeOptions(durationMin: number): string[] {
  const step = Math.max(1, durationMin);
  const options: string[] = [];
  for (let m = 0; m <= MAX_TIME_MINUTES; m += step) options.push(minutesToTime(m));
  return options;
}

/** گزینه‌های ساعت پایان: فقط مضارب duration بعد از شروع، حداکثر ۲۳:۵۹ */
export function getEndTimeOptions(from: string, durationMin: number): string[] {
  const normalized = parseTimeInput(from) ?? from;
  const fromM = timeToMinutes(normalized);
  if (!Number.isFinite(fromM)) return [];
  const step = Math.max(1, durationMin);
  const options: string[] = [];
  for (let m = fromM + step; m <= MAX_TIME_MINUTES; m += step) options.push(minutesToTime(m));
  return options;
}

/** نزدیک‌ترین گزینه به مقدار فعلی */
export function resolveTimeOption(value: string, options: string[]): string {
  if (options.length === 0) return value || '00:00';
  if (options.includes(value)) return value;
  const target = timeToMinutes(value);
  return options.reduce((best, opt) => (Math.abs(timeToMinutes(opt) - target) < Math.abs(timeToMinutes(best) - target) ? opt : best), options[0]);
}

/** آیا بازه با duration سازگار است؟ (بازه ≥ duration و مضرب duration) */
export function isSlotDurationValid(from: string, to: string, durationMin: number): boolean {
  const span = slotDurationMinutes(from, to);
  return span >= durationMin && span % durationMin === 0;
}

/** اگر «تا» با «از» سازگار نیست، حداقل بازهٔ معتبر همان روز را برمی‌گرداند */
export function coerceSlotEnd(from: string, to: string, durationMin: number): string {
  if (isSlotDurationValid(from, to, durationMin)) return to;
  const fromM = timeToMinutes(from);
  const step = Math.max(1, durationMin);
  const ideal = fromM + step;
  if (ideal <= MAX_TIME_MINUTES) return minutesToTime(ideal);
  return minutesToTime(fromM + Math.floor((MAX_TIME_MINUTES - fromM) / step) * step);
}

/** فقط ترتیب همان‌روز را درست می‌کند؛ ناسازگاری duration را برای modal نگه می‌دارد */
export function coerceSameDayEnd(from: string, to: string, durationMin: number): string {
  const fromM = timeToMinutes(from);
  const toM = timeToMinutes(to);
  if (Number.isFinite(fromM) && Number.isFinite(toM) && toM > fromM) return to;
  return coerceSlotEnd(from, to, durationMin);
}

export function patchWorkhourSlot(slot: EditableSlot, patch: Partial<EditableSlot>, durationMin: number): EditableSlot {
  const from = patch.from ?? slot.from;
  const to = coerceSlotEnd(from, patch.to ?? slot.to, durationMin);
  return { ...slot, ...patch, from, to };
}

export function normalizeEditableSlot(slot: EditableSlot, durationMin: number): EditableSlot {
  const from = slot.from || '09:00';
  const fallbackTo = minutesToTime(timeToMinutes(from) + Math.max(1, durationMin));
  const to = coerceSameDayEnd(from, slot.to || fallbackTo, durationMin);
  return { ...slot, from, to };
}

export function normalizeEditableSlots(slots: EditableSlot[], durationMin: number): EditableSlot[] {
  return slots.map(slot => normalizeEditableSlot(slot, durationMin));
}

/** آخرین پایان معتبر همان روز — برای شروع بازهٔ بعدی */
export function getLatestSameDayEndMinutes(daySlots: EditableSlot[], durationMin: number): number {
  return daySlots.reduce((max, slot) => {
    const fromM = timeToMinutes(slot.from || '00:00');
    const rawToM = timeToMinutes(slot.to || '00:00');
    const endM = rawToM > fromM ? rawToM : fromM + Math.max(1, durationMin);
    return endM > max ? endM : max;
  }, 0);
}

export function buildDefaultSlot(day: number, durationMin: number, daySlots: EditableSlot[] = []): EditableSlot {
  const step = Math.max(1, durationMin);
  let fromMin = 9 * 60;
  if (daySlots.length > 0) fromMin = getLatestSameDayEndMinutes(daySlots, durationMin);
  const idealEnd = fromMin + step;
  const endMin = idealEnd <= MAX_TIME_MINUTES ? idealEnd : fromMin + Math.floor((MAX_TIME_MINUTES - fromMin) / step) * step;
  return { day, from: minutesToTime(fromMin), to: minutesToTime(endMin) };
}

/** ایندکس بازه‌هایی که با بازهٔ دیگری همپوشانی دارند و بازهٔ کوچک‌ترند */
export function computeOverlappingSlotIndices(slots: EditableSlot[]): Set<number> {
  const set = new Set<number>();
  const dayToIndices = new Map<number, number[]>();
  slots.forEach((s, i) => {
    const arr = dayToIndices.get(s.day) ?? [];
    arr.push(i);
    dayToIndices.set(s.day, arr);
  });
  dayToIndices.forEach(indices => {
    for (let a = 0; a < indices.length; a++) {
      for (let b = a + 1; b < indices.length; b++) {
        const i = indices[a];
        const j = indices[b];
        const fromA = timeToMinutes(slots[i].from);
        const toA = timeToMinutes(slots[i].to);
        const fromB = timeToMinutes(slots[j].from);
        const toB = timeToMinutes(slots[j].to);
        if (toA <= fromA || toB <= fromB) continue;
        if (!(fromA < toB && fromB < toA)) continue;
        if (toA - fromA <= toB - fromB) set.add(i);
        else set.add(j);
      }
    }
  });
  return set;
}

/** پیشنهاد ساعت پایان: مضرب duration از زمان شروع و حداکثر ۲۳:۵۹ */
export function suggestEndTimeForDuration(from: string, to: string, durationMin: number): string {
  const fromM = timeToMinutes(from);
  const toM = timeToMinutes(to);
  const span = toM - fromM;
  const maxSlots = Math.floor((MAX_TIME_MINUTES - fromM) / durationMin);
  if (maxSlots < 1) return minutesToTime(Math.min(MAX_TIME_MINUTES, fromM + durationMin));
  if (span < durationMin) return minutesToTime(fromM + durationMin);
  const suggestedSlots = Math.min(Math.ceil(span / durationMin), maxSlots);
  return minutesToTime(fromM + suggestedSlots * durationMin);
}

export function collectDurationMismatchSlots(slots: EditableSlot[], durationMin: number): DurationMismatchSlot[] {
  const invalid: DurationMismatchSlot[] = [];
  slots.forEach((s, i) => {
    if (s.from && s.to && isTimeRangeValid(s.from, s.to) && !isSlotDurationValid(s.from, s.to, durationMin)) {
      invalid.push({ index: i, day: s.day, from: s.from, to: s.to, suggestedTo: suggestEndTimeForDuration(s.from, s.to, durationMin) });
    }
  });
  return invalid;
}

/** تعداد نوبت ویزیت اضافه‌شده در صورت اعمال پیشنهاد */
export function addedSlotsCount(invalidSlots: Pick<DurationMismatchSlot, 'from' | 'to' | 'suggestedTo'>[], durationMin: number): number {
  let added = 0;
  invalidSlots.forEach(({ from, to, suggestedTo }) => {
    const fromM = timeToMinutes(from);
    const currentSlots = Math.floor((timeToMinutes(to) - fromM) / durationMin);
    const suggestedSlots = Math.floor((timeToMinutes(suggestedTo) - fromM) / durationMin);
    added += Math.max(0, suggestedSlots - currentSlots);
  });
  return added;
}

function gcd(a: number, b: number): number {
  return b ? gcd(b, a % b) : Math.abs(a) || 1;
}

/** مناسب‌ترین مدت ویزیت که با همهٔ بازه‌های فعلی هماهنگ است */
export function getSuggestedDurationForSlots(slots: EditableSlot[], currentDuration: number): number | null {
  if (slots.length === 0) return null;
  let g = 0;
  for (const s of slots) {
    const len = timeToMinutes(s.to) - timeToMinutes(s.from);
    if (len < 5) return null;
    g = g === 0 ? len : gcd(g, len);
  }
  if (g < 5) return null;
  const valid = CUSTOM_DURATION_OPTIONS.filter(d => g % d === 0 && d >= 5 && d <= 120);
  if (valid.length === 0) return null;
  return valid.reduce((best, d) => (Math.abs(d - currentDuration) < Math.abs(best - currentDuration) ? d : best));
}

export function perDayMinutes(slots: EditableSlot[]): Map<number, number> {
  const map = new Map<number, number>();
  DISPLAY_ORDER.forEach(d => map.set(d, 0));
  slots.forEach(s => {
    if (isTimeRangeValid(s.from, s.to)) map.set(s.day, (map.get(s.day) ?? 0) + slotDurationMinutes(s.from, s.to));
  });
  return map;
}

export function hasLongWorkDay(slots: EditableSlot[]): boolean {
  const threshold = LONG_HOURS_THRESHOLD_HOURS * 60;
  const perDay = perDayMinutes(slots);
  return DISPLAY_ORDER.some(d => (perDay.get(d) ?? 0) >= threshold);
}

export function getLongWorkHoursMessage(centerId?: string | number, typeId?: number): string {
  if (centerId != null && String(centerId) === '5532') {
    return 'آیا از این ساعت کاری برای ویزیت آنلاین خود اطمینان دارید؟ بازهٔ ساعت کاری شما طولانی‌تر از حد معمول است. تاخیر یا عدم پاسخگویی شما در این ساعات نارضایتی و شکایت بیماران را به همراه خواهد داشت.';
  }
  if (typeId === 1) {
    return 'آیا از این ساعت کاری برای مطب خود اطمینان دارید؟ بازهٔ ساعت کاری شما طولانی‌تر از حد معمول است. عدم حضور شما در مطب نارضایتی و شکایت بیماران را به همراه خواهد داشت.';
  }
  return 'آیا از این ساعت کاری اطمینان دارید؟ بازهٔ ساعت کاری شما طولانی‌تر از حد معمول است.';
}

export function getWorkhourFieldValidationErrors(slots: EditableSlot[], toFa: (value: number) => string): string[] {
  const err: string[] = [];
  slots.forEach((s, i) => {
    const count = toFa(i + 1);
    if (!s.from || !s.to) {
      err.push(`بازهٔ ${count}: ساعت شروع و پایان را وارد کنید.`);
    } else if (!isTimeRangeValid(s.from, s.to)) {
      err.push(`بازهٔ ${count} (${getDayName(s.day)}): ساعت شروع باید کوچک‌تر از ساعت پایان باشد.`);
    }
  });
  return err;
}

export function roundToMultipleOf5(n: number): number {
  const v = Math.round(Number(n) / 5) * 5;
  return Math.min(120, Math.max(5, v));
}
