import { apiGatewayClient } from '@/common/apis/client';
import { digitsFaToEn } from '@persian-tools/persian-tools';

/**
 * «گزارش مبلغ پرداختی در مطب» — سرویس لوتولی (aida.ardani/luthuli، ماژول visit-fee-reports؛ داک: luthuli.paziresh24.com/document#visit-fee-reports).
 *   فهرست نوبت‌های قابل‌گزارش  GET    /v1/luthuli/patients/{userId}/reportable-bookings
 *   ثبت                        POST   /v1/luthuli/visit-fee-reports
 *   خواندن / ویرایش / پس‌گرفتن GET|PUT|DELETE /v1/luthuli/visit-fee-reports/{id}
 * فقط با لاگین؛ هر نوبت یک گزارش. اپ قیمت ثبت‌شدهٔ پزشک را هرگز نمی‌گیرد و نشان نمی‌دهد (سرور خودش می‌سنجد).
 */

export const MIN_AMOUNT_TOMAN = 1000;
export const MAX_AMOUNT_TOMAN = 999_999_999;
export const MAX_NOTE_LENGTH = 120;

export type ReportableBooking = {
  tracking_code: string;
  visit_at: string;
  doctor_name: string | null;
  center_name: string | null;
  report_id: string | null;
  reported: boolean;
  /** شناسهٔ کاربریِ پزشک برای عکس (luthuli!907)؛ تا وقتی نیامده null/undefined */
  doctor_user_id?: string | null;
};

export type DoctorReason = 'extra_service' | 'price_changed' | 'none_given' | 'other';

/** متن‌ها خنثی‌اند: پرسش «چه توضیحی دادند؟» نه «چرا بیشتر گرفتند؟». */
export const REASON_OPTIONS: { value: DoctorReason; label: string }[] = [
  { value: 'extra_service', label: 'خدمت یا کار دیگری هم انجام شد' },
  { value: 'price_changed', label: 'گفتند تعرفه تغییر کرده' },
  { value: 'none_given', label: 'توضیحی ندادند' },
  { value: 'other', label: 'توضیح دیگر (نوشتن)' },
];

export type Report = {
  id: string;
  tracking_code: string;
  reported_amount_toman: number;
  doctor_reason: DoctorReason | null;
  doctor_reason_text: string | null;
  status: 'received' | 'withdrawn';
  source?: string | null;
  source_ref?: string | null;
  /** luthuli!907؛ نبودن = مثل قبل (همه مجاز، سرور خودش قفل را می‌گوید) */
  editable?: boolean;
  withdrawable?: boolean;
  review_stage?: 'pending' | 'reviewing' | 'done';
};

export type ReportAnswers = {
  trackingCode: string;
  amountToman: number;
  reason: DoctorReason | null;
  reasonText: string;
  source: string;
  sourceRef?: string;
};

export class VisitFeeReportError extends Error {
  constructor(public code: string, message: string, public status?: number, public reportLocation?: string) {
    super(message);
  }
}

/** ارقام فارسی/عربی → انگلیسی و فقط رقم. */
export const parseAmount = (raw: string): number => {
  const digits = digitsFaToEn(raw ?? '').replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/\D/g, '');
  return Math.min(Number(digits.slice(0, 12)) || 0, MAX_AMOUNT_TOMAN);
};

export const formatAmount = (n: number): string => (n ? n.toLocaleString('fa-IR') : '');

const ONES = ['', 'یک', 'دو', 'سه', 'چهار', 'پنج', 'شش', 'هفت', 'هشت', 'نه'];
const TEENS = ['ده', 'یازده', 'دوازده', 'سیزده', 'سیزده', 'پانزده', 'شانزده', 'هفده', 'هجده', 'نوزده'];
const TENS = ['', '', 'بیست', 'سی', 'چهل', 'پنجاه', 'شصت', 'هفتاد', 'هشتاد', 'نود'];
const HUNDREDS = ['', 'صد', 'دویست', 'سیصد', 'چهارصد', 'پانصد', 'ششصد', 'هفتصد', 'هشتصد', 'نهصد'];

const threeDigitWords = (n: number): string => {
  const parts: string[] = [];
  const h = Math.floor(n / 100);
  const rest = n % 100;
  if (h) parts.push(HUNDREDS[h]);
  if (rest >= 10 && rest < 20) {
    parts.push(TEENS[rest - 10]);
  } else {
    const t = Math.floor(rest / 10);
    const o = rest % 10;
    if (t) parts.push(TENS[t]);
    if (o) parts.push(ONES[o]);
  }
  return parts.join(' و ');
};

/**
 * محمد (2026-11-26): numberToWordsِ persian-tools روی مرورگرهای با locale فارسی با ارقامِ ۴ رقمی به بالا
 * وارد حلقهٔ بی‌پایان می‌شد و صفحه کرش می‌کرد. تبدیلِ محلی (تا سقفِ فرم ۹۹۹٬۹۹۹٬۹۹۹) بدون وابستگی به locale.
 * خروجی مثل قبل: amountInWords(500000) === 'پانصد هزار تومان'.
 */
export const amountInWords = (n: number): string => {
  if (n < 1) return '';
  const parts: string[] = [];
  let rest = n;
  for (const [scale, name] of [
    [1_000_000, 'میلیون'],
    [1000, 'هزار'],
  ] as [number, string][]) {
    const count = Math.floor(rest / scale);
    if (count > 0) {
      parts.push(`${threeDigitWords(count)} ${name}`); 
      rest %= scale;
    }
  }
  if (rest > 0) parts.push(threeDigitWords(rest));
  return `${parts.join(' و ')} تومان`;
};

export const validateAmount = (n: number): string | null => {
  if (!n) return 'مبلغ پرداختی را به تومان وارد کنید.';
  if (n < MIN_AMOUNT_TOMAN) return 'مبلغ باید حداقل ۱٬۰۰۰ تومان باشد.';
  return null;
};

/** source فقط حروف کوچک/رقم/. _ - تا ۴۰ نویسه؛ ورودی نامعتبر به پیش‌فرض برمی‌گردد. */
const SOURCE_RE = /^[a-z0-9][a-z0-9._-]{0,39}$/;
const SOURCE_REF_RE = /^[A-Za-z0-9_.:-]{1,64}$/;
export const DEFAULT_SOURCE = 'patient-landing';
export const safeSource = (v: unknown): string => (typeof v === 'string' && SOURCE_RE.test(v) ? v : DEFAULT_SOURCE);
export const safeSourceRef = (v: unknown): string | undefined => (typeof v === 'string' && SOURCE_REF_RE.test(v) ? v : undefined);

export const toBody = (a: ReportAnswers) => ({
  tracking_code: a.trackingCode,
  reported_amount_toman: a.amountToman,
  source: a.source,
  ...(a.sourceRef ? { source_ref: a.sourceRef } : {}),
  ...(a.reason ? { doctor_reason: a.reason } : {}),
  ...(a.reason === 'other' && a.reasonText.trim() ? { doctor_reason_text: a.reasonText.trim().slice(0, MAX_NOTE_LENGTH) } : {}),
});

const MESSAGES: Record<string, string> = {
  already_reported: 'برای این نوبت قبلاً گزارش ثبت شده است. برای هر نوبت فقط یک گزارش ثبت می‌شود.',
  booking_not_found: 'نوبتی با این مشخصات پیدا نشد.',
  booking_too_old: 'ثبت گزارش فقط برای نوبت‌هایی ممکن است که حداکثر ۹۰ روز از آن‌ها گذشته باشد.',
  visit_not_happened_yet: 'ثبت گزارش فقط برای نوبت‌هایی ممکن است که زمانشان گذشته باشد.',
  report_locked: 'بررسی گزارش شروع شده و دیگر قابل ویرایش نیست.',
  too_many_reports: 'تعداد گزارش‌های امروز شما به سقف رسیده است؛ فردا دوباره تلاش کنید.',
  too_many_requests: 'تعداد تلاش‌ها بیش از حد مجاز بوده است. ۱۰ دقیقهٔ دیگر دوباره امتحان کنید.',
  invalid_amount: 'مبلغ واردشده معتبر نیست.',
};

const toError = (e: any): VisitFeeReportError => {
  const status: number | undefined = e?.response?.status;
  const data = e?.response?.data;
  const code: string = typeof data?.code === 'string' ? data.code : status === 429 ? 'too_many_requests' : 'unavailable';
  const message = MESSAGES[code] ?? (status && status < 500 ? 'اطلاعات واردشده پذیرفته نشد؛ دوباره بررسی کنید.' : 'در ثبت گزارش مشکلی پیش آمد. اطلاعات شما در این صفحه پاک نشده است.');
  const location: string | undefined = e?.response?.headers?.location;
  return new VisitFeeReportError(code, message, status, location);
};

const call = async <T>(fn: () => Promise<{ data: T }>): Promise<T> => {
  try {
    return (await fn()).data;
  } catch (e) {
    throw toError(e);
  }
};

const BASE = '/v1/luthuli';

export const listReportableBookings = (userId: string) =>
  call<ReportableBooking[]>(() => apiGatewayClient.get(`${BASE}/patients/${encodeURIComponent(userId)}/reportable-bookings`));

export const createReport = (a: ReportAnswers) => call<Report>(() => apiGatewayClient.post(`${BASE}/visit-fee-reports`, toBody(a)));

export const getReport = (id: string) => call<Report>(() => apiGatewayClient.get(`${BASE}/visit-fee-reports/${encodeURIComponent(id)}`));

/** PUT = جایگزینی کامل پاسخ‌ها (tracking_code تغییرپذیر نیست و فرستاده نمی‌شود). */
export const replaceReport = (id: string, a: ReportAnswers) =>
  call<Report>(() =>
    apiGatewayClient.put(`${BASE}/visit-fee-reports/${encodeURIComponent(id)}`, {
      reported_amount_toman: a.amountToman,
      source: a.source,
      ...(a.sourceRef ? { source_ref: a.sourceRef } : {}),
      doctor_reason: a.reason,
      doctor_reason_text: a.reason === 'other' ? a.reasonText.trim().slice(0, MAX_NOTE_LENGTH) || null : null,
    }),
  );

export const withdrawReport = async (id: string): Promise<void> => {
  await call<unknown>(() => apiGatewayClient.delete(`${BASE}/visit-fee-reports/${encodeURIComponent(id)}`));
};

/** پیش‌انتخاب: ?tracking_code اگر در فهرست و گزارش‌نشده بود؛ وگرنه آخرین نوبتِ گذشته (فهرست از قبل فقط نوبت‌های گذشته است). */
export const pickDefaultBooking = (items: ReportableBooking[], wanted?: string | null): ReportableBooking | null => {
  const open = items.filter(i => !i.reported);
  const byCode = wanted ? open.find(i => i.tracking_code === wanted) : undefined;
  if (byCode) return byCode;
  return [...open].sort((a, b) => Date.parse(b.visit_at) - Date.parse(a.visit_at))[0] ?? null;
};
