import moment from 'jalali-moment';
import { t } from '../messages';
import { ONLINE_VISIT_CENTER_ID } from '../types';
import type { AppointmentBook, BookListCenter, BookPlatformSettings } from '../types';
import { fromPersianNumber } from './dates';
import { displayPatientNationalCode, isValidIranMobile, normalizeIranMobileValue } from './mobile';

function readRaw(book: AppointmentBook, ...keys: string[]): unknown {
  const raw = book as Record<string, unknown>;
  for (const key of keys) {
    const value = raw[key];
    if (value != null && String(value) !== '') return value;
  }
  return undefined;
}

export function readBookRefId(book: AppointmentBook): string {
  return String(readRaw(book, 'ref_id', 'refId', 'RefID', 'RefId') ?? '');
}

export function formatBookDisplayName(book: AppointmentBook): string {
  const raw = String(book.display_name ?? '').trim();
  return raw || t('common', 'noName');
}

function parsePlatformSettings(raw: unknown): BookPlatformSettings | undefined {
  if (!raw) return undefined;
  if (typeof raw === 'object') return raw as BookPlatformSettings;
  if (typeof raw === 'string' && raw.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(raw);
      return typeof parsed === 'object' && parsed ? (parsed as BookPlatformSettings) : undefined;
    } catch {
      return undefined;
    }
  }
  return undefined;
}

export function readBookPlatform(book: AppointmentBook): {
  name?: string;
  p_name?: string;
  settings?: BookPlatformSettings;
} | null {
  const platform = book.platform;
  if (platform && typeof platform === 'object') {
    const p = platform as Record<string, unknown>;
    return {
      name: typeof p.name === 'string' ? p.name : undefined,
      p_name: typeof p.p_name === 'string' ? p.p_name : String(p.p_name ?? p.name ?? ''),
      settings: parsePlatformSettings(p.settings),
    };
  }
  if (typeof platform === 'string' && platform.trim()) {
    const trimmed = platform.trim();
    if (trimmed.startsWith('{')) {
      try {
        const parsed = JSON.parse(trimmed) as Record<string, unknown>;
        if (parsed && typeof parsed === 'object') {
          return {
            name: typeof parsed.name === 'string' ? parsed.name : undefined,
            p_name: typeof parsed.p_name === 'string' ? parsed.p_name : String(parsed.p_name ?? parsed.name ?? ''),
            settings: parsePlatformSettings(parsed.settings),
          };
        }
      } catch {
        // plain string platform name
      }
    }
    return { name: trimmed, p_name: trimmed };
  }
  return null;
}

export function formatBookPlatformLabel(book: AppointmentBook): string {
  const platform = readBookPlatform(book);
  return platform?.p_name?.trim() || platform?.name?.trim() || '';
}

export const canSeePatientHistory = (book: AppointmentBook): boolean =>
  readBookPlatform(book)?.settings?.can_see_patientHistory !== false;

export const canDeleteBook = (book: AppointmentBook): boolean => readBookPlatform(book)?.settings?.can_delete !== false;

export const canRecordPrescription = (book: AppointmentBook): boolean =>
  readBookPlatform(book)?.settings?.can_record_prescription === true;

export type PatientBlockTargets = { cell: string | null; nationalCode: string | null };

/** شناسه‌های قابل استفاده برای مسدودسازی بیمار — پلیس‌هولدر و مقادیر ناقص حذف می‌شوند */
export function resolvePatientBlockTargets(book: AppointmentBook): PatientBlockTargets {
  const rawCell = String(book.cell ?? readRaw(book, 'cell', 'mobile') ?? '');
  const normalizedCell = normalizeIranMobileValue(rawCell);
  const nationalDigits = fromPersianNumber(displayPatientNationalCode(book.national_code)).replace(/\D/g, '');
  return {
    cell: isValidIranMobile(normalizedCell) ? normalizedCell : null,
    nationalCode: nationalDigits.length === 10 ? nationalDigits : null,
  };
}

export const canBlockPatient = (book: AppointmentBook): boolean => {
  const { cell, nationalCode } = resolvePatientBlockTargets(book);
  return Boolean(cell || nationalCode);
};

export function resolveBookBlockCenterIds(
  book: AppointmentBook,
  center: BookListCenter | null,
): { centerId: string | null; userCenterId: string | null } {
  const centerId = center?.id ?? book.center_id ?? readRaw(book, 'center_id', 'centerId') ?? null;
  const userCenterId =
    center?.user_center_id ??
    center?.external_id ??
    book.user_center_id ??
    readRaw(book, 'user_center_id', 'userCenterId') ??
    null;
  return {
    centerId: centerId != null && String(centerId) !== '' ? String(centerId) : null,
    userCenterId: userCenterId != null && String(userCenterId) !== '' ? String(userCenterId) : null,
  };
}

export function resolveBookCenterMeta(book: AppointmentBook, centers: BookListCenter[]): BookListCenter | null {
  const centerId = book.center_id ?? readRaw(book, 'center_id', 'centerId');
  if (centerId != null) {
    const byId = centers.find(c => String(c.id) === String(centerId));
    if (byId) return byId;
  }
  const userCenterId = book.user_center_id ?? readRaw(book, 'user_center_id', 'userCenterId');
  if (userCenterId != null) {
    return centers.find(c => String(c.user_center_id ?? c.external_id) === String(userCenterId)) ?? null;
  }
  return null;
}

export function shouldShowPaymentServiceInfo(book: AppointmentBook, center: BookListCenter | null): boolean {
  const centerType = center?.center_type ?? center?.type_id;
  const centerId = String(book.center_id ?? center?.id ?? '');
  return centerType === 1 || (centerType === 3 && centerId === ONLINE_VISIT_CENTER_ID);
}

export interface PatientHistoryItem {
  date?: string;
  created_at?: string;
  formattedDate?: string;
  center_id?: string | number;
  ref_id?: string | number;
  refId?: string | number;
  RefID?: string | number;
  [key: string]: unknown;
}

export function historyItemTimestamp(item: PatientHistoryItem): number | null {
  const raw = item.formattedDate ?? item.date ?? item.created_at;
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw > 1e12 ? Math.floor(raw / 1000) : raw;
  if (typeof raw === 'string' && raw.trim()) {
    const trimmed = raw.trim();
    if (/^\d{9,}$/.test(trimmed)) {
      const numeric = Number(trimmed);
      if (!Number.isNaN(numeric)) return numeric > 1e12 ? Math.floor(numeric / 1000) : numeric;
    }
    const parsed = moment(fromPersianNumber(trimmed), ['jYYYY/jMM/jDD', 'jYYYY/jM/jD', 'jYYYY-jMM-jDD', 'YYYY-MM-DD'], true);
    if (parsed.isValid()) return Math.floor(parsed.valueOf() / 1000);
    const fallback = Date.parse(trimmed);
    if (!Number.isNaN(fallback)) return Math.floor(fallback / 1000);
  }
  return null;
}

export function filterPriorHistory(items: PatientHistoryItem[], bookFrom?: number): PatientHistoryItem[] {
  if (!bookFrom) return items;
  return items.filter(item => {
    const ts = historyItemTimestamp(item);
    return ts != null && ts < bookFrom;
  });
}

export const historyVisitTypeLabel = (item: PatientHistoryItem): string =>
  String(item.center_id ?? '') === ONLINE_VISIT_CENTER_ID ? t('common', 'onlineVisit') : t('common', 'inPerson');

export const readHistoryRefId = (item: PatientHistoryItem): string =>
  String(item.ref_id ?? item.refId ?? item.RefID ?? t('common', 'dash'));
