import axios from 'axios';
import moment from 'jalali-moment';
import type {
  PatientInsuranceType,
  PrescriptionTrackingEntry,
  PrescriptionV2ButtonResponse,
} from '../../../../apis/myPatientsPrescription';
import { t } from '../../messages';
import { ONLINE_VISIT_CENTER_ID } from '../../types';
import type { AppointmentBook, BookListCenter } from '../../types';
import { resolveBookCenterId } from '../../utils/books';
import { formatJalaliDayShort, jalaliWeekDaysFull, toPersianNumber } from '../../utils/dates';
import { normalizePatientNationalCodeForApi } from '../../utils/mobile';
import { historyItemTimestamp, readBookPlatform } from '../../utils/patient';
import type { PatientHistoryItem } from '../../utils/patient';

// ---- constants (nelson bookList.config) -------------------------------------

export const PATIENT_NOTE_MAX_LENGTH = 2000;
export const PATIENT_BLOCK_REASON_MAX_LENGTH = 500;
export const PATIENT_BLOCK_YEARS = 1;
export const BILL_URL = 'https://www.paziresh24.com/dashboard/apps/katibe/bills/';
export const EXTERNAL_PRESCRIBE_BASE_URL = 'https://www.paziresh24.com';
export const DEFAULT_PRESCRIBE_BASE = 'https://prescription.paziresh24.com/prescribe';

// ---- text sanitizers (nelson utils/sanitizePlainUserInput + persianText) -------

export const sanitizePersianText = (text: string): string => {
  if (!text) return '';
  return text.replace(/\\u200c/gi, '‌').replace(/‌{2,}/g, '‌');
};

export const sanitizePlainUserInput = (value: string, maxLength = 2000): string => {
  if (!value) return '';
  return value
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/<[^>]*>/g, '')
    .slice(0, maxLength);
};

export const sanitizeTherapeuticText = (value: string): string =>
  sanitizePlainUserInput(sanitizePersianText(value), PATIENT_NOTE_MAX_LENGTH);

export const sanitizeOtpInput = (value: string, maxLength = 8): string =>
  value
    .replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/\D/g, '')
    .slice(0, maxLength);

// ---- user facing error (nelson utils/userFacingError, trimmed) ---------------

const MACHINE_ERROR_RE =
  /request failed with status code|network error|timeout of \d+ms exceeded|econnaborted|etimedout|err_network|failed to fetch|load failed/i;
const STATUS_MESSAGES: Record<number, string> = {
  400: 'اطلاعات ارسال‌شده معتبر نیست. لطفاً ورودی‌ها را بررسی کنید.',
  401: 'نشست شما منقضی شده است. لطفاً دوباره وارد شوید.',
  403: 'دسترسی به این بخش مجاز نیست.',
  404: 'مورد درخواستی یافت نشد.',
  408: 'پاسخ سرور طول کشید. لطفاً کمی بعد دوباره تلاش کنید.',
  409: 'این تغییر با وضعیت فعلی تداخل دارد. لطفاً صفحه را تازه کنید و دوباره تلاش کنید.',
  422: 'اطلاعات ارسال‌شده قابل قبول نیست. لطفاً ورودی‌ها را بررسی کنید.',
  429: 'تعداد درخواست‌ها زیاد است. لطفاً کمی صبر کنید و دوباره تلاش کنید.',
};
const NETWORK_MESSAGE = 'اتصال برقرار نشد یا پاسخ سرور طول کشید. لطفاً اینترنت را بررسی کنید و دوباره تلاش کنید.';
const SERVER_MESSAGE = 'سرویس موقتاً در دسترس نیست. لطفاً کمی بعد دوباره تلاش کنید.';

const extractRawMessage = (error: unknown): string => {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as
      | { message?: unknown; detail?: unknown; error?: unknown; errors?: Array<{ detail?: unknown }> }
      | string
      | undefined;
    if (typeof data === 'string' && data.trim()) return data.trim();
    if (data && typeof data === 'object') {
      if (typeof data.message === 'string' && data.message.trim()) return data.message.trim();
      if (typeof data.detail === 'string' && data.detail.trim()) return data.detail.trim();
      if (typeof data.error === 'string' && data.error.trim()) return data.error.trim();
      const firstDetail = data.errors?.[0]?.detail;
      if (typeof firstDetail === 'string' && firstDetail.trim()) return firstDetail.trim();
    }
    if (typeof error.message === 'string' && error.message.trim()) return error.message.trim();
  }
  if (error instanceof Error && error.message.trim()) return error.message.trim();
  if (typeof error === 'string' && error.trim()) return error.trim();
  return '';
};

/** پیام خطای فارسی و قابل‌فهم برای کاربر — پیام خام انگلیسی axios هرگز نمایش داده نمی‌شود. */
export function getUserFacingErrorMessage(error: unknown, fallback: string): string {
  const raw = extractRawMessage(error);
  if (raw && /[؀-ۿ]/.test(raw) && !MACHINE_ERROR_RE.test(raw)) return raw;
  if (axios.isAxiosError(error)) {
    if (!error.response || ['ECONNABORTED', 'ERR_NETWORK', 'ETIMEDOUT'].includes(String(error.code))) return NETWORK_MESSAGE;
    const status = error.response.status;
    if (STATUS_MESSAGES[status]) return STATUS_MESSAGES[status];
    if (status >= 500) return SERVER_MESSAGE;
  }
  return fallback;
}

// ---- platform / display ------------------------------------------------------

const normalizePlatformKey = (value: unknown): string =>
  String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[\s_\-‌]/g, '');

function isPaziresh24PlatformValue(value: unknown): boolean {
  if (value == null) return false;
  if (typeof value === 'string') {
    const key = normalizePlatformKey(value);
    return key === 'paziresh24' || key === 'پذیرش24' || key.includes('paziresh24');
  }
  if (typeof value === 'object') {
    const p = value as Record<string, unknown>;
    return [p.name, p.key_name, p.p_name, p.key, p.id].some(v => isPaziresh24PlatformValue(v));
  }
  return false;
}

/** نوبت از پلتفرم غیر از پذیرش۲۴ (زورو / نوبت.ir / دکترتو / …)؛ platform خالی → پذیرش۲۴. */
export function isBookFromNonPaziresh24Platform(book: AppointmentBook | null | undefined): boolean {
  if (!book) return false;
  const platform = book.platform;
  if (platform == null || platform === '') return false;
  if (typeof platform === 'object' && isPaziresh24PlatformValue(platform)) return false;
  const parsed = readBookPlatform(book);
  if (!parsed) return false;
  if (isPaziresh24PlatformValue(parsed.name) || isPaziresh24PlatformValue(parsed.p_name)) return false;
  return Boolean(String(parsed.p_name ?? parsed.name ?? '').trim());
}

export const getPatientInitials = (fullname: string): string | null => {
  const parts = fullname.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return null;
  if (parts.length === 1) return parts[0].slice(0, 1);
  return `${parts[0].charAt(0)}.${parts[parts.length - 1].charAt(0)}`;
};

export const formatNumberFa = (value: string | number): string => toPersianNumber(String(value));

/** nelson buildCostLabel: digits localized, no thousands separator */
export const formatTomanFa = (toman: number): string => `${toPersianNumber(toman)} ${t('common', 'toman')}`;

/** nelson formatLocaleDateWithDay (fa): «شنبه ۱۲ مهر» — weekday + day + month, no year */
export const formatDayWithWeekday = (ts: number): string =>
  `${jalaliWeekDaysFull[(new Date(ts * 1000).getDay() + 1) % 7]} ${formatJalaliDayShort(ts)}`;

/** nelson formatJalaliDate: «۱۴۰۵/۰۷/۲۶» */
export const formatJalaliSlashDate = (ts: number): string => toPersianNumber(moment(ts * 1000).locale('en').format('jYYYY/jMM/jDD'));

/** nelson formatLocaleDateTime (fa): «۱۴۰۵/۰۷/۲۶ - ۰۹:۰۰» */
export const formatJalaliSlashDateTime = (ts: number): string =>
  toPersianNumber(moment(ts * 1000).locale('en').format('jYYYY/jMM/jDD - HH:mm'));

export const formatHistoryRowDate = (item: PatientHistoryItem): string => {
  const ts = historyItemTimestamp(item);
  if (ts) return formatDayWithWeekday(ts);
  return String(item.formattedDate ?? item.date ?? item.created_at ?? t('common', 'dash'));
};

// ---- history / payment / insurance payload parsing -----------------------------

export function unwrapHistory(data: unknown): PatientHistoryItem[] {
  if (Array.isArray(data)) return data as PatientHistoryItem[];
  if (!data || typeof data !== 'object') return [];
  const obj = data as Record<string, unknown>;
  if (Array.isArray(obj.data)) return obj.data as PatientHistoryItem[];
  if (Array.isArray(obj.history)) return obj.history as PatientHistoryItem[];
  if (obj.data && typeof obj.data === 'object') {
    const inner = obj.data as Record<string, unknown>;
    if (Array.isArray(inner.data)) return inner.data as PatientHistoryItem[];
    if (Array.isArray(inner.history)) return inner.history as PatientHistoryItem[];
  }
  return [];
}

export function sanitizeHistoryItems(items: PatientHistoryItem[]): PatientHistoryItem[] {
  return items.map(item => ({
    ...item,
    comment: item.comment ? sanitizeTherapeuticText(String(item.comment)) : item.comment,
    showComment: item.showComment ? sanitizeTherapeuticText(String(item.showComment)) : item.showComment,
  }));
}

export type BookPaymentInfo = {
  bank_id?: number | string | null;
  new_payment?: unknown;
  old_payment?: unknown;
  [key: string]: unknown;
};

export function normalizePaymentInfo(pay: unknown): BookPaymentInfo | null {
  if (!pay || typeof pay !== 'object') return null;
  if (Array.isArray(pay)) {
    const first = pay[0];
    return first && typeof first === 'object' ? (first as BookPaymentInfo) : null;
  }
  return pay as BookPaymentInfo;
}

export function parsePaymentBankId(data: BookPaymentInfo | null): number | null {
  if (!data?.bank_id && data?.bank_id !== 0) {
    if (data?.new_payment) return 36;
    if (data?.old_payment) return 8;
    return null;
  }
  const bankId = Number(data.bank_id);
  return Number.isNaN(bankId) ? null : bankId;
}

export function parseInsurance(data: unknown): { primary: string | null; supplementary: string | null } {
  if (!data || typeof data !== 'object') return { primary: null, supplementary: null };
  const ins = data as {
    Insurance?: unknown;
    name?: unknown;
    type?: unknown;
    insurername?: unknown;
    data?: { Insurance?: unknown; name?: unknown; insurername?: unknown };
  };
  const primary = String(ins.Insurance ?? ins.name ?? ins.type ?? ins.data?.Insurance ?? ins.data?.name ?? '').trim();
  const supplementaryRaw = String(ins.insurername ?? ins.data?.insurername ?? '').trim();
  // وب‌سرویس وقتی بیمهٔ تکمیلی ندارد «بیمه تکمیلی یافت نشد» می‌دهد — این نام بیمه نیست
  const supplementary = /یافت\s*نشد/.test(supplementaryRaw) ? '' : supplementaryRaw;
  return { primary: primary || null, supplementary: supplementary || null };
}

// ---- center resolution (nelson resolvePrescriptionV2LoadGate) ------------------

const getBookCenterId = (book: AppointmentBook, centers?: BookListCenter[]): string | null => {
  if (book.center_id != null && String(book.center_id)) return String(book.center_id);
  if (centers?.length) return resolveBookCenterId(book, centers);
  const fallback = book.user_center_id;
  return fallback != null && String(fallback) ? String(fallback) : null;
};

/** centerId برای شیت بیمار / API نسخه — با fallback به مرکز انتخابی و اولین مطب. */
export function resolvePatientSheetCenterId(params: {
  book: AppointmentBook | null | undefined;
  centers: BookListCenter[];
  selectedCenterId?: string | number | 'all' | null;
}): string | null {
  const { book, centers, selectedCenterId = null } = params;
  if (!book) return null;

  const resolved =
    resolveBookCenterId(book, centers) ??
    getBookCenterId(book, centers) ??
    (book.center_id != null && String(book.center_id) !== '' ? String(book.center_id) : null);

  if (resolved) {
    const asCenter = centers.find(c => String(c.id) === String(resolved));
    if (asCenter) return String(asCenter.id);
    const byUc = centers.find(c => String(c.user_center_id ?? c.external_id) === String(resolved));
    if (byUc) return String(byUc.id);
  }

  if (selectedCenterId != null && selectedCenterId !== 'all' && String(selectedCenterId) !== '') {
    const byUc = centers.find(c => String(c.user_center_id ?? c.external_id) === String(selectedCenterId));
    if (byUc) return String(byUc.id);
    const byId = centers.find(c => String(c.id) === String(selectedCenterId));
    if (byId) return String(byId.id);
    return String(selectedCenterId);
  }

  const officeCenters = centers.filter(c => String(c.id) !== ONLINE_VISIT_CENTER_ID);
  if (officeCenters.length >= 1) return String(officeCenters[0].id);
  if (centers.length === 1) return String(centers[0].id);
  return null;
}

export type PrescriptionV2LoadGate = {
  centerId: string | null;
  nationalCode: string;
  nonPaziresh24: boolean;
  canLoad: boolean;
  fetchMode: 'patient' | 'booking' | null;
};

export function resolvePrescriptionV2LoadGate(params: {
  book: AppointmentBook | null | undefined;
  centers: BookListCenter[];
  selectedCenterId?: string | number | 'all' | null;
}): PrescriptionV2LoadGate {
  const { book, centers, selectedCenterId = null } = params;
  if (!book) return { centerId: null, nationalCode: '', nonPaziresh24: false, canLoad: false, fetchMode: null };
  const centerId = resolvePatientSheetCenterId({ book, centers, selectedCenterId });
  const nationalCode = normalizePatientNationalCodeForApi(book.national_code);
  const nonPaziresh24 = isBookFromNonPaziresh24Platform(book);
  const canLoad = Boolean(centerId && nationalCode);
  return { centerId, nationalCode, nonPaziresh24, canLoad, fetchMode: canLoad ? (nonPaziresh24 ? 'patient' : 'booking') : null };
}

// ---- prescribe URL (nelson buildPrescriptionV2DeepLink + resolvePrescriptionV2PrescribeHref) ----

const setIfPresent = (url: URL, key: string, value: string | number | null | undefined) => {
  const trimmed = String(value ?? '').trim();
  if (trimmed) url.searchParams.set(key, trimmed);
};

export type PrescriptionV2DeepLinkParams = {
  bookingId: string | number;
  nationalCode?: string | null;
  centerId?: string | number | null;
  centerName?: string | null;
  patientCell?: string | null;
  patientName?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  baseUrl?: string;
};

export function buildPrescriptionV2DeepLink(params: PrescriptionV2DeepLinkParams): string | null {
  const bookingId = String(params.bookingId ?? '').trim();
  if (!bookingId) return null;
  const base = (params.baseUrl?.trim() || DEFAULT_PRESCRIBE_BASE).replace(/\/+$/, '');
  const url = new URL(base.includes('://') ? base : `https://${base}`);
  url.searchParams.set('bookingId', bookingId);
  setIfPresent(url, 'nationalCode', params.nationalCode);
  setIfPresent(url, 'centerId', params.centerId);
  setIfPresent(url, 'centerName', params.centerName);
  setIfPresent(url, 'patientCell', params.patientCell);
  setIfPresent(url, 'patientName', params.patientName);
  setIfPresent(url, 'firstName', params.firstName);
  setIfPresent(url, 'lastName', params.lastName);
  return url.toString();
}

export type ResolvePrescriptionV2PrescribeHrefParams = {
  nonPaziresh24: boolean;
  apiPrescribeUrl?: string | null;
  bookingId: string | number;
  externalVisitId?: string | number | null;
  nationalCode?: string | null;
  centerId?: string | number | null;
  centerName?: string | null;
  patientCell?: string | null;
  patientName?: string | null;
};

export function resolvePrescriptionV2PrescribeHref(params: ResolvePrescriptionV2PrescribeHrefParams): string | null {
  const apiHref = String(params.apiPrescribeUrl ?? '').trim();
  const nationalCode = normalizePatientNationalCodeForApi(params.nationalCode);
  const centerId = params.centerId;

  if (params.nonPaziresh24) {
    if (!nationalCode || centerId == null || String(centerId).trim() === '') return null;
    try {
      const url = apiHref ? new URL(apiHref) : new URL(DEFAULT_PRESCRIBE_BASE);
      const apiNationalCode = normalizePatientNationalCodeForApi(url.searchParams.get('nationalCode'));
      const rxIdRaw = url.searchParams.get('rxId');
      const rxId = rxIdRaw && apiNationalCode && apiNationalCode === nationalCode ? rxIdRaw : null;
      url.searchParams.set('nationalCode', nationalCode);
      url.searchParams.set('centerId', String(centerId));
      const centerName = String(params.centerName ?? '').trim();
      const patientName = String(params.patientName ?? '').trim();
      const patientCell = String(params.patientCell ?? '').trim();
      if (centerName) url.searchParams.set('centerName', centerName);
      else url.searchParams.delete('centerName');
      if (patientName) url.searchParams.set('patientName', patientName);
      else url.searchParams.delete('patientName');
      if (patientCell) url.searchParams.set('patientCell', patientCell);
      else url.searchParams.delete('patientCell');
      url.searchParams.delete('bookingId');
      url.searchParams.delete('prescriptionId');
      if (params.externalVisitId != null && String(params.externalVisitId).trim() !== '') {
        url.searchParams.set('externalVisitId', String(params.externalVisitId));
      } else {
        url.searchParams.delete('externalVisitId');
      }
      if (rxId) url.searchParams.set('rxId', rxId);
      else url.searchParams.delete('rxId');
      return url.toString();
    } catch {
      return null;
    }
  }

  const builtHref = buildPrescriptionV2DeepLink({
    bookingId: params.bookingId,
    nationalCode,
    centerId,
    centerName: params.centerName,
    patientCell: params.patientCell,
    patientName: params.patientName,
  });
  let href = builtHref || '';
  if (apiHref) {
    try {
      const apiUrl = new URL(apiHref);
      if (builtHref) {
        const builtUrl = new URL(builtHref);
        builtUrl.searchParams.forEach((value, key) => {
          if (!apiUrl.searchParams.get(key)) apiUrl.searchParams.set(key, value);
        });
      }
      href = apiUrl.toString();
    } catch {
      href = builtHref || apiHref;
    }
  }
  return href || null;
}

export function prescriptionV2ButtonLabel(button: PrescriptionV2ButtonResponse): string {
  const fromApi = (button.label ?? '').trim();
  if (fromApi) return fromApi;
  switch (button.action) {
    case 'auth':
      return t('patient', 'prescriptionAuthInsurance');
    case 'view':
      return t('patient', 'viewPrescription');
    case 'select_insurance':
      return t('patient', 'prescriptionSelectInsurance');
    case 'coming_soon':
      return t('patient', 'prescriptionComingSoon');
    default:
      return t('patient', 'prescribeV2');
  }
}

// ---- prescription button cache (nelson prescriptionV2ButtonCache, 60s) ----------

const BUTTON_MEMORY = new Map<string, { at: number; button: PrescriptionV2ButtonResponse }>();
const BUTTON_TTL_MS = 60_000;
const BUTTON_STORAGE_PREFIX = 'p24_rx_v2_btn:';

export const prescriptionV2ButtonCacheKey = (params: { mode: 'patient' | 'booking'; id: string; centerId: string }): string =>
  `${params.mode}:${params.id}:c:${params.centerId}`;

export function readPrescriptionV2ButtonCache(key: string): PrescriptionV2ButtonResponse | null {
  const now = Date.now();
  const mem = BUTTON_MEMORY.get(key);
  if (mem && now - mem.at < BUTTON_TTL_MS) return mem.button;
  try {
    const raw = sessionStorage.getItem(BUTTON_STORAGE_PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { at?: number; button?: PrescriptionV2ButtonResponse };
    if (!parsed?.button?.action || !parsed.at || now - parsed.at >= BUTTON_TTL_MS) {
      sessionStorage.removeItem(BUTTON_STORAGE_PREFIX + key);
      return null;
    }
    BUTTON_MEMORY.set(key, { at: parsed.at, button: parsed.button });
    return parsed.button;
  } catch {
    return null;
  }
}

export function writePrescriptionV2ButtonCache(key: string, button: PrescriptionV2ButtonResponse): void {
  const entry = { at: Date.now(), button };
  BUTTON_MEMORY.set(key, entry);
  try {
    sessionStorage.setItem(BUTTON_STORAGE_PREFIX + key, JSON.stringify(entry));
  } catch {
    // private mode / quota
  }
}

export function clearPrescriptionV2ButtonCache(key: string): void {
  BUTTON_MEMORY.delete(key);
  try {
    sessionStorage.removeItem(BUTTON_STORAGE_PREFIX + key);
  } catch {
    // private mode
  }
}

export type { PatientInsuranceType, PrescriptionTrackingEntry };
