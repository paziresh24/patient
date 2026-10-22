import moment from 'jalali-moment';
import type { WorkhourSchedule } from '@/modules/profile/utils/workhourSchedules';
import { getFeedbackCreatedAtValue, parseFeedbackCreatedAt } from '@/common/utils/formatRelativeFeedbackTime';

/**
 * منطق خالصِ «پیشنهادهای سریع» هوم پزشک — بدون React و بدون شبکه، تا با تست قفل شود.
 * هر پیشنهاد باید دلیلش را با عدد و تاریخ واقعیِ همان پزشک بگوید، نه متن عمومی.
 */

const WEEKDAY_EN = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'] as const;

export const weekdayEnglish = (isoDate: string) => WEEKDAY_EN[moment(isoDate, 'YYYY-MM-DD').day()];

const toMinutes = (hour: string) => {
  const [h, m] = hour.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
};

/** بازه‌ی تاریخ‌دارِ ساعت کاری (from_date/to_date) فقط در همان بازه معتبر است. */
const isScheduleActiveOn = (schedule: WorkhourSchedule, isoDate: string) => {
  if (schedule.from_date && moment(schedule.from_date).format('YYYY-MM-DD') > isoDate) return false;
  if (schedule.to_date && moment(schedule.to_date).format('YYYY-MM-DD') < isoDate) return false;
  return true;
};

export const schedulesOnDate = (schedules: WorkhourSchedule[], isoDate: string) => {
  const day = weekdayEnglish(isoDate);
  return schedules
    .filter(item => item.day === day && isScheduleActiveOn(item, isoDate))
    .sort((a, b) => toMinutes(a.from_hour) - toMinutes(b.from_hour));
};

export const isMinuteInSchedules = (schedules: WorkhourSchedule[], minuteOfDay: number) =>
  schedules.some(item => {
    const from = toMinutes(item.from_hour);
    const to = toMinutes(item.to_hour);
    return minuteOfDay >= from && minuteOfDay < to;
  });

export const formatScheduleRanges = (schedules: WorkhourSchedule[]) =>
  schedules
    .map(item => `${item.from_hour.slice(0, 5)} تا ${item.to_hour.slice(0, 5)}`)
    .filter((value, index, all) => all.indexOf(value) === index)
    .join('، ');

/** پیشنهاد «روزِ انتخابی در ساعت کاری نیست» — فقط وقتی هیچ مرکزِ مورد نظر آن روز ساعت کاری ندارد. */
export const isDayOutsideWorkhours = (schedulesByCenter: Record<string, WorkhourSchedule[]>, isoDate: string) => {
  const centers = Object.values(schedulesByCenter);
  // پزشکی که اصلاً ساعت کاری ثبت‌شده ندارد اینجا پیشنهاد نمی‌گیرد (مسیر رشد همین را می‌گوید)
  if (!centers.some(list => list.length > 0)) return false;
  return centers.every(list => schedulesOnDate(list, isoDate).length === 0);
};

export const PERSIAN_DIGITS = (value: string | number) => String(value).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);

/** منطقه‌ی زمانی دستگاه؛ ایران دو نام دارد. */
const IRAN_TIMEZONES = new Set(['Asia/Tehran', 'Iran']);

export const detectAbroadTimezone = (timeZone?: string | null, offsetMinutes?: number): string | null => {
  if (timeZone) return IRAN_TIMEZONES.has(timeZone) ? null : timeZone;
  // بدون نام منطقه، فقط اختلاف ساعت: ایران +۳:۳۰ (getTimezoneOffset = -210)
  if (offsetMinutes == null || offsetMinutes === -210) return null;
  return `UTC${offsetMinutes <= 0 ? '+' : '-'}${Math.floor(Math.abs(offsetMinutes) / 60)}:${String(Math.abs(offsetMinutes) % 60).padStart(2, '0')}`;
};

/** نام شهرِ منطقه‌ی زمانی برای متن («Europe/Berlin» → «Berlin»). */
export const timezoneCity = (timeZone: string) => timeZone.split('/').pop()?.replace(/_/g, ' ') ?? timeZone;

export const LONG_ABSENCE_DAYS = 21;

export const daysSince = (previousIso: string | null | undefined, now = new Date()) => {
  if (!previousIso) return null;
  const previous = new Date(previousIso);
  if (Number.isNaN(previous.getTime())) return null;
  return Math.floor((now.getTime() - previous.getTime()) / 86_400_000);
};

/**
 * دسته‌های گلایه‌ای که با ساعت کاری/مرخصی درست می‌شوند. فقط عبارت‌های مشخص — «نبود» تنها
 * («مشکلی نبود») عمداً نیست تا پزشک بی‌دلیل پیشنهاد نگیرد.
 */
export const COMPLAINT_CATEGORIES = [
  {
    key: 'absent',
    label: 'در مطب نبودید',
    patterns: [
      /(در|تو|توی)\s*مطب\s*(ن?بودن|نبود|حضور\s*نداشت|تشریف\s*نداشت)/,
      /دکتر\s*(نبود|نیومد|نیامد|نیامدند|نیومدن|حضور\s*نداشت|تشریف\s*نداشت)/,
      /پزشک\s*(نبود|نیومد|نیامد|حضور\s*نداشت|تشریف\s*نداشت)/,
      /مطب\s*(تعطیل|بسته)\s*(بود|بودن)/,
    ],
  },
  {
    key: 'waiting',
    label: 'معطل شدند',
    patterns: [/معطل(?!\s*ن)/, /(\d+|[۰-۹]+|یک|دو|سه|چند)\s*ساعت\s*(منتظر|انتظار|معطل)/, /انتظار\s*(طولانی|زیاد)/, /دیر\s*(اومد|آمد|اومدن|آمدند)/, /ت[اأ]خیر\s*(زیاد|داشت|طولانی)/],
  },
] as const;

export type ComplaintCategoryKey = (typeof COMPLAINT_CATEGORIES)[number]['key'];

export interface ComplaintSummary {
  total: number;
  days: number;
  byCategory: Partial<Record<ComplaintCategoryKey, number>>;
  topCategory: ComplaintCategoryKey | null;
  sample?: string;
}

const reviewText = (item: Record<string, unknown>) =>
  String(item.description ?? item.comment ?? item.text ?? '').replace(/\s+/g, ' ').trim();

export const classifyComplaint = (text: string): ComplaintCategoryKey | null => {
  for (const category of COMPLAINT_CATEGORIES) {
    if (category.patterns.some(pattern => pattern.test(text))) return category.key;
  }
  return null;
};

/**
 * فیلدهای ساختاریافته‌ی فرم نظر راوی بر متن مقدم‌اند:
 * - visit_status=not_visited با دلیل «بسته بودن مطب» / «عدم حضو(ر) پزشک»
 * - waiting_time: ۰ کمتر از نیم ساعت، ۱ کمتر از ۱ ساعت، ۲ بیشتر از ۱ ساعت، ۳ بیشتر
 */
export const LONG_WAIT_CODE = 2;

const structuredComplaint = (item: Record<string, unknown>): ComplaintCategoryKey | null => {
  const reasons = String(item.not_visited_reasons ?? '');
  if (item.visit_status === 'not_visited' && /بسته\s*بودن\s*مطب|عدم\s*حضور?\s*پزشک/.test(reasons)) return 'absent';
  const wait = item.waiting_time;
  if (wait != null && wait !== '' && Number(wait) >= LONG_WAIT_CODE) return 'waiting';
  return null;
};

export const summarizeComplaintReviews = (
  items: Array<Record<string, unknown>>,
  options: { days?: number; now?: Date } = {},
): ComplaintSummary => {
  const days = options.days ?? 60;
  const since = (options.now ?? new Date()).getTime() - days * 86_400_000;
  const byCategory: Partial<Record<ComplaintCategoryKey, number>> = {};
  let total = 0;
  let sample: string | undefined;

  for (const item of items) {
    const createdMs = parseFeedbackCreatedAt(getFeedbackCreatedAtValue(item))?.getTime() ?? NaN;
    if (!Number.isFinite(createdMs) || createdMs < since) continue;
    const text = reviewText(item);
    const category = structuredComplaint(item) ?? (text ? classifyComplaint(text) : null);
    if (!category) continue;
    total += 1;
    byCategory[category] = (byCategory[category] ?? 0) + 1;
    if (!sample && text) sample = text.length > 90 ? `${text.slice(0, 90)}…` : text;
  }

  const topCategory =
    (Object.entries(byCategory).sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))[0]?.[0] as ComplaintCategoryKey | undefined) ?? null;

  return { total, days, byCategory, topCategory, sample };
};

export const complaintCategoryLabel = (key: ComplaintCategoryKey) =>
  COMPLAINT_CATEGORIES.find(category => category.key === key)?.label ?? '';
