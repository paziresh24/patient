import { ONLINE_VISIT_CENTER_ID } from '../types';
import type { AppointmentBook, BookListCenter } from '../types';
import { readBookPlatform } from './patient';

export function unwrapItems<T>(data: unknown): T[] {
  if (Array.isArray(data)) return data as T[];
  if (data && typeof data === 'object') {
    const obj = data as Record<string, unknown>;
    if (Array.isArray(obj.items)) return obj.items as T[];
    if (obj.data && typeof obj.data === 'object') {
      const inner = obj.data as Record<string, unknown>;
      if (Array.isArray(inner.items)) return inner.items as T[];
      if (Array.isArray(inner.data)) return inner.data as T[];
    }
    if (Array.isArray(obj.data)) return obj.data as T[];
  }
  return [];
}

function readBookField(book: Record<string, unknown>, ...keys: string[]): unknown {
  for (const key of keys) {
    const value = book[key];
    if (value != null && String(value) !== '') return value;
  }
  return undefined;
}

/** شناسه نوبت از خروجی allbooks — id یا book_id */
export function resolveBookApiId(book: AppointmentBook): string | number | null {
  const id = readBookField(book as Record<string, unknown>, 'id', 'book_id', 'bookId', 'BookId');
  return id != null ? (id as string | number) : null;
}

/** UUID مرکز برای API — از فیلدهای نوبت یا لیست مراکز */
export function resolveBookCenterId(book: AppointmentBook, centers: BookListCenter[]): string | null {
  const raw = book as Record<string, unknown>;
  const nestedCenter = raw.center;
  const nestedCenterId =
    nestedCenter && typeof nestedCenter === 'object'
      ? readBookField(nestedCenter as Record<string, unknown>, 'id', 'center_id', 'centerId')
      : undefined;

  const candidates = [
    book.center_id,
    readBookField(raw, 'center_id', 'centerId', 'CenterId'),
    nestedCenterId,
    book.user_center_id,
    readBookField(raw, 'user_center_id', 'userCenterId', 'user_centerId', 'external_id'),
  ].filter(v => v != null && String(v) !== '');

  for (const candidate of candidates) {
    const byCenterId = centers.find(c => String(c.id) === String(candidate));
    if (byCenterId) return String(byCenterId.id);
  }
  for (const candidate of candidates) {
    const byUserCenter = centers.find(c => String(c.user_center_id ?? c.external_id) === String(candidate));
    if (byUserCenter) return String(byUserCenter.id);
  }

  // نوبت‌های Zoro/سایر پلتفرم‌ها: center_id روی نوبت هست ولی در لیست مراکز پزشک match نمی‌شود
  const rawCenterId = book.center_id ?? readBookField(raw, 'center_id', 'centerId', 'CenterId');
  if (rawCenterId != null && String(rawCenterId) !== '') return String(rawCenterId);

  return null;
}

/** نرمال‌سازی نوبت‌های allbooks — پر کردن id، center_id و user_center_id */
export function normalizeAllBooks(
  rawBooks: unknown[],
  centers: BookListCenter[],
  selectedCenter: string | number | 'all',
): AppointmentBook[] {
  const singleCenter =
    selectedCenter !== 'all'
      ? centers.find(c => String(c.user_center_id ?? c.external_id) === String(selectedCenter))
      : undefined;

  return rawBooks.map(item => {
    const raw = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    const book = { ...raw } as AppointmentBook;

    const apiId = readBookField(raw, 'id', 'book_id', 'bookId', 'BookId');
    if (apiId != null) book.id = apiId as string | number;

    const centerId = resolveBookCenterId(book, centers) ?? (singleCenter ? String(singleCenter.id) : null);
    if (centerId) book.center_id = centerId;

    const userCenterId =
      readBookField(raw, 'user_center_id', 'userCenterId', 'user_centerId') ??
      singleCenter?.user_center_id ??
      singleCenter?.external_id;
    if (userCenterId != null) book.user_center_id = userCenterId as string | number;

    return book;
  });
}

export function sortAppointments(books: AppointmentBook[]): AppointmentBook[] {
  return [...books].sort((a, b) => (a.from ?? a.created_at ?? 0) - (b.from ?? b.created_at ?? 0));
}

function normalizePlatformKey(value: unknown): string {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[\s_\-‌]/g, '');
}

export function isPaziresh24Platform(platform: unknown): boolean {
  if (platform == null) return false;
  if (typeof platform === 'string') {
    const key = normalizePlatformKey(platform);
    return key === 'paziresh24' || key === 'پذیرش24' || key.includes('paziresh24') || /^پذیرش24$/.test(key);
  }
  if (typeof platform === 'object') {
    const p = platform as Record<string, unknown>;
    return [p.name, p.key_name, p.p_name, p.key, p.id].some(v => isPaziresh24Platform(v));
  }
  return false;
}

/** مرکز حداقل یک پلتفرم غیر از پذیرش۲۴ دارد */
export function centerHasNonPaziresh24Platform(center: BookListCenter | null | undefined): boolean {
  const platforms = center?.meta_data?.platforms;
  if (!Array.isArray(platforms) || platforms.length === 0) return false;
  return platforms.some(platform => !isPaziresh24Platform(platform));
}

/** id پلتفرم غیر از پذیرش۲۴ در meta_data → برای external_id درخواست allbooks */
export function readOtherPlatformMetaId(center: BookListCenter | null | undefined): string | number | undefined {
  const platforms = center?.meta_data?.platforms;
  if (Array.isArray(platforms)) {
    for (const platform of platforms) {
      if (isPaziresh24Platform(platform)) continue;
      if (platform && typeof platform === 'object') {
        const id = (platform as Record<string, unknown>).id;
        if (id != null && String(id) !== '') return id as string | number;
      }
    }
  }
  const metaId = center?.meta_data?.id;
  if (metaId != null && String(metaId) !== '') return metaId as string | number;
  return undefined;
}

export function buildAllBooksCentersPayload(
  centers: BookListCenter[],
  selectedCenter: string | number | 'all',
): Array<{ id: string; external_id?: string | number }> {
  if (selectedCenter === 'all') return centers.map(c => ({ id: String(c.id) }));
  const center = centers.find(c => String(c.user_center_id ?? c.external_id) === String(selectedCenter));
  if (!center) return [];
  const item: { id: string; external_id?: string | number } = { id: String(center.id) };
  if (centerHasNonPaziresh24Platform(center)) {
    const metaId = readOtherPlatformMetaId(center);
    if (metaId != null) item.external_id = metaId;
  } else if (center.external_id != null) {
    item.external_id = center.external_id;
  }
  return [item];
}

export function shouldShowOtherPlatform(
  selectedCenter: string | number | 'all',
  centers: BookListCenter[],
  multiPlatform: boolean,
): boolean {
  if (!multiPlatform) return false;
  if (selectedCenter === 'all') return true;
  const center = centers.find(c => String(c.user_center_id ?? c.external_id) === String(selectedCenter));
  return centerHasNonPaziresh24Platform(center);
}

const widgetPlacementIncludes = (widget: { placement: string | string[] }, needle: string): boolean => {
  const placement = widget.placement;
  if (Array.isArray(placement)) return placement.some(p => String(p).includes(needle));
  if (typeof placement === 'string') return placement.includes(needle);
  return false;
};

export const hasMultiPlatformWidget = (widgets: Array<{ placement: string | string[] }>): boolean =>
  widgets.some(w => widgetPlacementIncludes(w, 'appointments::multi_platform'));

export const hasPrescriptionsWidget = (widgets: Array<{ placement: string | string[] }>): boolean =>
  widgets.some(w => widgetPlacementIncludes(w, 'appointments::prescriptions'));

export const parseExternalPrescriptions = (widgets: Array<{ placement: string | string[]; [key: string]: unknown }>) =>
  widgets
    .filter(w => widgetPlacementIncludes(w, 'appointments::prescriptions'))
    .map(w => ({
      title: String(w.title ?? 'نسخه‌نویسی'),
      link: String(w.link ?? '/_/drnext/prescribe'),
      app: typeof w.app === 'string' ? w.app : undefined,
    }));

export const findOnlineCenter = (centers: BookListCenter[]): BookListCenter | undefined =>
  centers.find(c => String(c.id) === ONLINE_VISIT_CENTER_ID);

export function isOnlineCenterSelected(selectedCenter: string | number | 'all', centers: BookListCenter[]): boolean {
  if (selectedCenter === 'all') return false;
  const online = findOnlineCenter(centers);
  return online != null && String(online.user_center_id) === String(selectedCenter);
}

function isOnlineAppointmentBook(book: AppointmentBook): boolean {
  if (String(book.type ?? '').toLowerCase() === 'online') return true;
  const nested = (book as Record<string, unknown>).center;
  const nestedId = nested && typeof nested === 'object' ? String((nested as Record<string, unknown>).id ?? '') : '';
  return String(book.center_id ?? nestedId) === ONLINE_VISIT_CENTER_ID;
}

export function canShowSecureCall(
  visitChannels: Array<{ type?: string; id?: string; name?: string; channel?: string }>,
  book: AppointmentBook,
): boolean {
  const hasSecureCall = visitChannels.some(channel => {
    const kind = String((channel as Record<string, unknown>).type ?? channel.id ?? channel.name ?? '');
    if (kind === 'secure_call' || kind.includes('secure_call')) {
      return channel.channel == null || String(channel.channel).trim() !== '';
    }
    return false;
  });
  return hasSecureCall && isOnlineAppointmentBook(book) && readBookPlatform(book)?.settings?.can_secure_call === true;
}

/** چت پیام‌رسان: مرکز ویزیت آنلاین + کانال انتخابی غیر از eitaa */
export function canShowHamiChat(centerId: string | null | undefined, selectedOnlineChannel: string | null | undefined) {
  if (String(centerId ?? '') !== ONLINE_VISIT_CENTER_ID) return false;
  return String(selectedOnlineChannel ?? '') !== 'eitaa';
}

export function canShowRowHamiChat(centerId: string | number | null | undefined, book: AppointmentBook | null | undefined) {
  if (!book || String(book.type ?? '').toLowerCase() !== 'online') return false;
  return canShowHamiChat(centerId == null ? null : String(centerId), null);
}

export function resolveRowHamiChatCenterId(
  book: AppointmentBook,
  centers: BookListCenter[],
  selectedCenterId: string | number | 'all' | null | undefined,
): string | null {
  const resolved = resolveBookCenterId(book, centers);
  if (resolved) return resolved;
  if (selectedCenterId != null && selectedCenterId !== 'all' && String(selectedCenterId) !== '') {
    const wanted = String(selectedCenterId);
    const byUc = centers.find(c => String(c.user_center_id ?? c.external_id) === wanted);
    if (byUc) return String(byUc.id);
    const byId = centers.find(c => String(c.id) === wanted);
    return byId ? String(byId.id) : wanted;
  }
  return null;
}

export function parseSelectedOnlineChannel(data: unknown): string | null {
  if (!data || typeof data !== 'object') return null;
  const record = data as { online_channel?: unknown; data?: { online_channel?: unknown } };
  const raw = record.online_channel ?? record.data?.online_channel;
  if (raw == null) return null;
  return String(raw).trim() || null;
}

export function extractHamiChatLink(data: unknown): string | undefined {
  let parsed = data;
  if (typeof data === 'string') {
    try {
      parsed = JSON.parse(data) as unknown;
    } catch {
      return undefined;
    }
  }
  if (!parsed || typeof parsed !== 'object') return undefined;
  const raw = (parsed as { link?: unknown; url?: unknown }).link ?? (parsed as { url?: unknown }).url;
  if (typeof raw !== 'string' || !raw.trim()) return undefined;
  return `https://${raw.replace(/^https?:\/\//, '')}`;
}

export type BookSafeCallOutcome =
  | { type: 'dial'; phone: string }
  | { type: 'success'; message: string }
  | { type: 'failure'; message?: string }
  | { type: 'unavailable' };

export function resolveBookSafeCallOutcome(data: unknown): BookSafeCallOutcome {
  if (!data || typeof data !== 'object') return { type: 'unavailable' };
  const record = data as Record<string, unknown>;
  const phone = typeof record.phone === 'string' ? record.phone.trim() : '';
  if (phone) return { type: 'dial', phone };
  const message = typeof record.message === 'string' ? record.message.trim() : '';
  if (record.success === true) return { type: 'success', message };
  if (record.success === false) return { type: 'failure', message: message || undefined };
  if (message) return { type: 'success', message };
  return { type: 'unavailable' };
}

export function extractOvGuardConflictMessage(err: unknown): string | undefined {
  if (typeof err !== 'object' || err === null) return undefined;
  const response = (err as { response?: { status?: unknown; data?: unknown } }).response;
  if (!response || response.status !== 409) return undefined;
  const errors = (response.data as { errors?: unknown } | null | undefined)?.errors;
  if (!Array.isArray(errors)) return undefined;
  const detail = (errors[0] as { detail?: unknown } | null | undefined)?.detail;
  return typeof detail === 'string' && detail.trim() !== '' ? detail : undefined;
}

export function hasAnyInsurance(insurances: unknown): boolean {
  if (Array.isArray(insurances)) return insurances.length > 0;
  if (!insurances || typeof insurances !== 'object') return false;
  const obj = insurances as Record<string, unknown>;
  const tamin = obj.tamin;
  const salamat = obj.salamat;
  const hasTaminId = tamin != null && typeof tamin === 'object' && Boolean((tamin as Record<string, unknown>).id);
  return hasTaminId || (Array.isArray(salamat) && salamat.length > 0);
}
