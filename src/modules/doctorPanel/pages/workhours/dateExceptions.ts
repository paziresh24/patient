import moment from 'jalali-moment';
import type { WorkhourItem, WorkhourWebhookAddPayload, WorkhourWebhookDeletePayload } from '../../apis/workhours';
import { JALALI_MONTHS, formatFullDate, jalaliToTimestamp, momentDayToJalaliIndex, toEnglishDigits, toFaNumber } from './jalali';
import { API_DAY_TO_JALALI_INDEX, EditableSlot, getDayName, minutesToTime, timeToMinutes } from './helpers';

/** ساعت کاری «تاریخ خاص» (استثنا) مطب حضوری — نمایش و حذف (همان پارس پنل پزشکان) */
export interface WorkhourDateException {
  day: number;
  from: string;
  to: string;
  from_date: string;
  to_date: string;
  desk_workhour?: string;
  /** شناسه رکورد GET — برای delete webhook */
  workhourId: string | null;
  raw: WorkhourItem;
}

export const resolveWorkhourRecordId = (item: WorkhourItem): string | null => {
  const raw = item.workhour_id ?? item.workhourId ?? item.id;
  if (raw == null || raw === '') return null;
  const s = String(raw).trim();
  return s.length > 0 ? s : null;
};

const jalaliIndexToApiDay = (jalaliIndex: number): number => {
  for (const [apiDay, idx] of Object.entries(API_DAY_TO_JALALI_INDEX)) {
    if (idx === jalaliIndex) return Number(apiDay);
  }
  return 1;
};

export const getApiDayFromTimestamp = (timestamp: number): number =>
  jalaliIndexToApiDay(momentDayToJalaliIndex(moment(timestamp * 1000).day()));

const normalizeJalaliSlashDate = (raw: string): string => {
  const latin = toEnglishDigits(String(raw).trim()).replace(/-/g, '/');
  const parts = latin.split('/');
  if (parts.length !== 3) return latin;
  const [y, m, d] = parts;
  return `${y}/${m.padStart(2, '0')}/${d.padStart(2, '0')}`;
};

const timestampToJalaliSlash = (timestamp: number): string => moment(timestamp * 1000).locale('en').format('jYYYY/jMM/jDD');

const parseJalaliSlashParts = (dateSlash: string): { year: number; month: number; day: number } | null => {
  const chunks = normalizeJalaliSlashDate(dateSlash).split('/');
  if (chunks.length !== 3) return null;
  const year = parseInt(chunks[0], 10);
  const month = parseInt(chunks[1], 10);
  const day = parseInt(chunks[2], 10);
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) return null;
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  if (!moment(`${year}/${month}/${day}`, 'jYYYY/jMM/jDD', true).isValid()) return null;
  return { year, month, day };
};

export const jalaliSlashToTimestamp = (dateSlash: string): number | null => {
  const parts = parseJalaliSlashParts(dateSlash);
  return parts ? jalaliToTimestamp(parts.year, parts.month, parts.day, 0, 0) : null;
};

const normalizeExceptionDateField = (raw: unknown): string => {
  if (raw == null || raw === '') return '';
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return timestampToJalaliSlash(raw > 1e12 ? Math.floor(raw / 1000) : raw);
  }
  const latin = toEnglishDigits(String(raw).trim());
  if (/^\d{9,}$/.test(latin)) {
    const n = Number(latin);
    return timestampToJalaliSlash(n > 1e12 ? Math.floor(n / 1000) : n);
  }
  return normalizeJalaliSlashDate(latin);
};

export const isWorkhourDateException = (item: WorkhourItem): boolean => {
  const fd = item.from_date ?? item.fromDate;
  return fd != null && String(fd).trim() !== '';
};

/** استخراج HH:mm — API گاهی from/to هفتگی + from_time/to_time واقعی استثنا می‌دهد */
const extractTimeHHmm = (raw: unknown): string => {
  if (raw == null || raw === '') return '';
  const latin = toEnglishDigits(String(raw).trim());
  const hmOnly = latin.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  const embedded = hmOnly ?? latin.match(/(?:^|\s|T)(\d{1,2}):(\d{2})(?::\d{2})?/);
  if (embedded) {
    const h = Math.min(23, Math.max(0, parseInt(embedded[1], 10)));
    const m = Math.min(59, Math.max(0, parseInt(embedded[2], 10)));
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }
  if (/^\d{1,4}$/.test(latin)) {
    const mins = parseInt(latin, 10);
    if (Number.isFinite(mins) && mins >= 0 && mins < 24 * 60) return minutesToTime(mins);
  }
  return latin.slice(0, 5);
};

const pickExceptionTime = (item: WorkhourItem, boundary: 'from' | 'to'): string => {
  const fromKeys = ['from_time', 'fromTime', 'start_time', 'start', 'from', 'time_from', 'TimeFrom', 'From'];
  const toKeys = ['to_time', 'toTime', 'end_time', 'end', 'to', 'time_to', 'TimeTo', 'To'];
  for (const key of boundary === 'from' ? fromKeys : toKeys) {
    const val = item[key];
    if (val != null && String(val).trim() !== '') {
      const normalized = extractTimeHHmm(val);
      if (normalized && /^\d{2}:\d{2}$/.test(normalized)) return normalized;
    }
  }
  return '';
};

const parseDateException = (item: WorkhourItem): WorkhourDateException | null => {
  if (!isWorkhourDateException(item)) return null;
  const from_date = normalizeExceptionDateField(item.from_date ?? item.fromDate ?? '');
  const to_date = normalizeExceptionDateField(item.to_date ?? item.toDate ?? from_date);
  const from = pickExceptionTime(item, 'from');
  const to = pickExceptionTime(item, 'to');
  const fromTs = from_date ? jalaliSlashToTimestamp(from_date) : null;
  const rawDay = Number(item.day ?? item.day_of_week ?? 0);
  const dayFallback = rawDay === 0 ? 7 : Math.max(1, Math.min(7, rawDay));
  const day = fromTs != null ? getApiDayFromTimestamp(fromTs) : dayFallback;
  if (!from || !to || !from_date) return null;
  const desk = item.desk_workhour ?? item.deskWorkhour ?? item.Desk;
  return { day, from, to, from_date, to_date, desk_workhour: desk != null ? String(desk) : undefined, workhourId: resolveWorkhourRecordId(item), raw: item };
};

export const splitWorkhoursList = (list: WorkhourItem[]): { weekly: WorkhourItem[]; dateExceptions: WorkhourDateException[] } => {
  const weekly: WorkhourItem[] = [];
  const dateExceptions: WorkhourDateException[] = [];
  for (const item of list) {
    if (isWorkhourDateException(item)) {
      const parsed = parseDateException(item);
      if (parsed) dateExceptions.push(parsed);
    } else {
      weekly.push(item);
    }
  }
  return { weekly, dateExceptions };
};

/** روز نمایش در لیست — از تاریخ استثنا، نه فقط فیلد day در GET */
export const getDateExceptionDisplayDay = (exception: WorkhourDateException): number => {
  const ts = jalaliSlashToTimestamp(exception.from_date);
  return ts != null ? getApiDayFromTimestamp(ts) : exception.day;
};

export const dateExceptionRowKey = (ex: WorkhourDateException): string => {
  const id = ex.workhourId ?? resolveWorkhourRecordId(ex.raw);
  return id ? `wh:${id}` : `${ex.from_date}|${ex.from}|${ex.to}|${ex.day}`;
};

export const compareDateExceptionsForDisplay = (a: WorkhourDateException, b: WorkhourDateException): number => {
  const dateCmp = a.from_date.localeCompare(b.from_date);
  return dateCmp !== 0 ? dateCmp : timeToMinutes(a.from) - timeToMinutes(b.from);
};

/**
 * روزهایی که بعد از بارگذاری بسته نمایش داده می‌شوند:
 * روز با بازهٔ هفتگی یا استثنای تاریخ‌خاص باز می‌ماند.
 */
export const buildDisabledWorkhourDays = (displayOrder: readonly number[], weeklyDays: Iterable<number>, exceptionDisplayDays: Iterable<number>): Set<number> => {
  const withSlots = new Set(weeklyDays);
  const withExceptions = new Set(exceptionDisplayDays);
  return new Set(displayOrder.filter(day => !withSlots.has(day) && !withExceptions.has(day)));
};

const deskLabelFromSlash = (apiDay: number, dateSlash: string): string => {
  const parts = parseJalaliSlashParts(dateSlash);
  if (!parts) return 'ساعت خاص';
  return `استثنا ${getDayName(apiDay)} ${toFaNumber(parts.day)} ${JALALI_MONTHS[parts.month - 1] ?? ''}`;
};

export const formatDateExceptionTitle = (exception: WorkhourDateException): string => {
  const fromSlash = exception.from_date;
  const toSlash = exception.to_date;
  if (!fromSlash) return 'ساعت خاص';
  const fromTs = jalaliSlashToTimestamp(fromSlash);
  const apiDay = fromTs != null ? getApiDayFromTimestamp(fromTs) : exception.day;

  if (toSlash && toSlash !== fromSlash) {
    const toTs = jalaliSlashToTimestamp(toSlash);
    if (toTs != null && fromTs != null) {
      const sameDay = moment(fromTs * 1000).isSame(moment(toTs * 1000), 'day');
      const label = sameDay ? deskLabelFromSlash(apiDay, fromSlash) : `استثنا از ${formatFullDate(fromTs)} تا ${formatFullDate(toTs)}`;
      return `فقط ${label}`;
    }
  }
  return `فقط ${deskLabelFromSlash(apiDay, fromSlash)}`;
};

export const formatDateExceptionTimeRange = (from: string, to: string): string => `ساعت کاری: ${toFaNumber(from)} تا ${toFaNumber(to)}`;

export const buildDeleteDateExceptionPayload = (centerId: string, exception: WorkhourDateException): WorkhourWebhookDeletePayload | null => {
  const workhourId = exception.workhourId ?? resolveWorkhourRecordId(exception.raw);
  return workhourId ? { action: 'delete', center_id: centerId, workhour_id: workhourId } : null;
};

const exceptionRange = (exception: WorkhourDateException) => {
  const fromTs = jalaliSlashToTimestamp(exception.from_date);
  if (fromTs == null) return null;
  const toTs = exception.to_date ? jalaliSlashToTimestamp(exception.to_date) : null;
  const isRange = toTs != null && exception.from_date !== exception.to_date && toTs !== fromTs;
  return { fromTs, toTs: isRange ? (toTs as number) : fromTs, isRange };
};

export const dateExceptionDeleteErrorMessage = (exception: WorkhourDateException): string => {
  const range = exceptionRange(exception);
  if (!range) return `حذف ساعت کاری تاریخ ${exception.from_date || '—'} با خطا مواجه شد.`;
  return range.isRange
    ? `حذف ساعت کاری از تاریخ ${formatFullDate(range.fromTs)} تا ${formatFullDate(range.toTs)} با خطا مواجه شد.`
    : `حذف ساعت کاری تاریخ ${formatFullDate(range.fromTs)} با خطا مواجه شد.`;
};

export const dateExceptionDeleteSuccessMessage = (exception: WorkhourDateException): string => {
  const range = exceptionRange(exception);
  if (!range) return 'ساعت خاص حذف شد.';
  const day = getDayName(exception.day);
  return range.isRange
    ? `ساعت کاری روز ${day} از تاریخ ${formatFullDate(range.fromTs)} تا ${formatFullDate(range.toTs)} حذف شد`
    : `ساعت کاری روز ${day} تاریخ ${formatFullDate(range.fromTs)} حذف شد`;
};

export type DateExceptionTimeRange = { from: string; to: string };
export type DateExceptionAnswer = 'at_office' | 'on_vacation';

export interface DateExceptionPlan {
  /** بازه‌هایی که به‌عنوان ساعت خاص ثبت می‌شوند (پس از ادغام) */
  addRanges: DateExceptionTimeRange[];
  /** بازه‌هایی که به‌عنوان مرخصی ثبت می‌شوند */
  vacationRanges: DateExceptionTimeRange[];
}

const normTime = (raw: string): string => extractTimeHHmm(raw);

const sortRanges = (ranges: DateExceptionTimeRange[]): DateExceptionTimeRange[] =>
  [...ranges].sort((a, b) => timeToMinutes(a.from) - timeToMinutes(b.from) || timeToMinutes(a.to) - timeToMinutes(b.to));

export const sortTimeRanges = sortRanges;

/** ادغام بازه‌های مجاور/هم‌پوشان (۰۶:۴۵–۱۱ + ۱۱–۱۴ → ۰۶:۴۵–۱۴) */
export const mergeContiguousRanges = (ranges: DateExceptionTimeRange[]): DateExceptionTimeRange[] => {
  const sorted = sortRanges(ranges.map(r => ({ from: normTime(r.from), to: normTime(r.to) })));
  if (sorted.length === 0) return [];
  const merged: DateExceptionTimeRange[] = [{ ...sorted[0] }];
  for (let i = 1; i < sorted.length; i += 1) {
    const prev = merged[merged.length - 1];
    const cur = sorted[i];
    if (timeToMinutes(cur.from) <= timeToMinutes(prev.to)) {
      if (timeToMinutes(cur.to) > timeToMinutes(prev.to)) prev.to = cur.to;
    } else {
      merged.push({ ...cur });
    }
  }
  return merged;
};

/** بازهٔ هفتگی منهای بازهٔ کاربر (۰۸–۱۴ و ۱۰–۱۲ → ۰۸–۱۰ و ۱۲–۱۴) */
const splitSlotExcludingUserRange = (slotFrom: string, slotTo: string, userFrom: string, userTo: string): DateExceptionTimeRange[] => {
  const wF = timeToMinutes(normTime(slotFrom));
  const wT = timeToMinutes(normTime(slotTo));
  const uF = timeToMinutes(normTime(userFrom));
  const uT = timeToMinutes(normTime(userTo));
  if (wT <= wF) return [];
  if (uT <= wF || uF >= wT) return [{ from: normTime(slotFrom), to: normTime(slotTo) }];
  const segments: DateExceptionTimeRange[] = [];
  if (wF < uF) segments.push({ from: minutesToTime(wF), to: minutesToTime(Math.min(uF, wT)) });
  if (uT < wT) segments.push({ from: minutesToTime(Math.max(uT, wF)), to: minutesToTime(wT) });
  return segments.filter(s => timeToMinutes(s.to) > timeToMinutes(s.from));
};

export const isUserRangeIdenticalToWeeklySlot = (weeklySlots: EditableSlot[], apiDay: number, userFrom: string, userTo: string): boolean =>
  weeklySlots.some(s => s.day === apiDay && normTime(s.from) === normTime(userFrom) && normTime(s.to) === normTime(userTo));

/** قطعه‌هایی از ساعت هفتگی همان روز که کاربر باید دربارهٔ حضور در آن‌ها جواب بدهد */
export const computeDateExceptionQuestions = (weeklySlots: EditableSlot[], apiDay: number, userFrom: string, userTo: string): DateExceptionTimeRange[] => {
  const segments: DateExceptionTimeRange[] = [];
  for (const slot of weeklySlots) {
    if (slot.day !== apiDay) continue;
    const from = normTime(slot.from);
    const to = normTime(slot.to);
    if (!from || !to) continue;
    segments.push(...splitSlotExcludingUserRange(from, to, userFrom, userTo));
  }
  return mergeContiguousRanges(segments);
};

export const areAnswersComplete = (questions: DateExceptionTimeRange[], answers: ReadonlyArray<DateExceptionAnswer | null | undefined>): boolean =>
  answers.length >= questions.length && questions.every((_, i) => answers[i] === 'at_office' || answers[i] === 'on_vacation');

/** فقط از پاسخ‌های صریح؛ سؤال بی‌پاسخ هرگز به مرخصی تبدیل نمی‌شود */
export const buildDateExceptionPlan = (
  userFrom: string,
  userTo: string,
  questions: DateExceptionTimeRange[],
  answers: DateExceptionAnswer[],
  includeUserRange: boolean,
): DateExceptionPlan => {
  const from = normTime(userFrom);
  const to = normTime(userTo);
  const addCandidates: DateExceptionTimeRange[] = [];
  const vacationRanges: DateExceptionTimeRange[] = [];
  if (includeUserRange && from && to && timeToMinutes(to) > timeToMinutes(from)) addCandidates.push({ from, to });
  const count = Math.min(questions.length, answers.length);
  for (let i = 0; i < count; i += 1) {
    const answer = answers[i];
    if (answer !== 'at_office' && answer !== 'on_vacation') continue;
    const q = { from: normTime(questions[i].from), to: normTime(questions[i].to) };
    if (!q.from || !q.to || timeToMinutes(q.to) <= timeToMinutes(q.from)) continue;
    (answer === 'at_office' ? addCandidates : vacationRanges).push(q);
  }
  return { addRanges: mergeContiguousRanges(addCandidates), vacationRanges: sortRanges(vacationRanges) };
};

/** ابتدای روزهای بازهٔ [fromTs, toTs] که روز هفته‌شان apiDay است */
export const listMatchingApiDayTimestampsInRange = (fromTs: number, toTs: number, apiDay: number): number[] => {
  const cursor = moment(Math.min(fromTs, toTs) * 1000).startOf('day');
  const end = moment(Math.max(fromTs, toTs) * 1000).startOf('day');
  const out: number[] = [];
  while (cursor.valueOf() <= end.valueOf()) {
    const ts = Math.floor(cursor.valueOf() / 1000);
    if (getApiDayFromTimestamp(ts) === apiDay) out.push(ts);
    cursor.add(1, 'day');
  }
  return out;
};

export const timestampToSlashDate = timestampToJalaliSlash;

/** Unix from/to مرخصی در همان تاریخ (ثانیه) */
export const dateExceptionTimeRangeToUnix = (dateTimestamp: number, fromTime: string, toTime: string): { from: number; to: number } => {
  const m = moment(dateTimestamp * 1000).locale('en');
  const [fromH, fromM] = normTime(fromTime).split(':').map(Number);
  const [toH, toM] = normTime(toTime).split(':').map(Number);
  return {
    from: jalaliToTimestamp(m.jYear(), m.jMonth() + 1, m.jDate(), fromH, fromM),
    to: jalaliToTimestamp(m.jYear(), m.jMonth() + 1, m.jDate(), toH, toM),
  };
};

/** برچسب ساعت خاص برای یک تاریخ یا بازه (desk_workhour) */
export const buildDeskWorkhourLabelForSelection = (apiDay: number, fromTs: number, toTs: number): string => {
  const fromM = moment(fromTs * 1000).locale('en');
  if (moment(fromTs * 1000).isSame(moment(toTs * 1000), 'day')) {
    return `استثنا ${getDayName(apiDay)} ${toFaNumber(fromM.jDate())} ${JALALI_MONTHS[fromM.jMonth()] ?? ''}`;
  }
  return `استثنا از ${formatFullDate(fromTs)} تا ${formatFullDate(toTs)}`;
};

export const buildAddDateExceptionPayloads = (
  base: Pick<WorkhourWebhookAddPayload, 'center_id' | 'user_center_id' | 'service_id'>,
  ranges: DateExceptionTimeRange[],
  apiDay: number,
  fromDateSlash: string,
  toDateSlash: string,
  deskLabel: string,
): WorkhourWebhookAddPayload[] =>
  ranges.map(range => ({
    ...base,
    action: 'add' as const,
    day: String(apiDay),
    from: normTime(range.from),
    to: normTime(range.to),
    from_date: fromDateSlash,
    to_date: toDateSlash,
    desk_workhour: deskLabel,
  }));

export const dateExceptionDatedMessage = (kind: 'addSuccess' | 'addError', fromTs: number, toTs: number): string => {
  const range = fromTs !== toTs;
  if (kind === 'addSuccess') {
    return range ? `ساعت کاری از تاریخ ${formatFullDate(fromTs)} تا ${formatFullDate(toTs)} ثبت شد.` : `ساعت کاری تاریخ ${formatFullDate(fromTs)} ثبت شد.`;
  }
  return range
    ? `ثبت ساعت کاری از تاریخ ${formatFullDate(fromTs)} تا ${formatFullDate(toTs)} با خطا مواجه شد.`
    : `ثبت ساعت کاری تاریخ ${formatFullDate(fromTs)} با خطا مواجه شد.`;
};
