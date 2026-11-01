import type { AppointmentBook, BookListCenter } from '../types';
import { resolveBookApiId } from './books';
import { parseDeepLinkDateTs, fromPersianNumber } from './dates';
import { readBookRefId } from './patient';

export type BookDeepLinkTarget = {
  bookId: string | null;
  refId: string | null;
  centerId: string | null;
  dateTs: number | null;
};

const normalizeParam = (raw: string | null | undefined): string | null => {
  if (!raw) return null;
  const value = fromPersianNumber(String(raw)).trim();
  return value.length > 0 ? value : null;
};

export const resolveCenterKey = (center: BookListCenter): string | number =>
  center.user_center_id ?? center.external_id ?? center.id;

/** query = router.query (patient route: /dashboard/apps/drapp/appointments?center_id=&date=&book_id=) */
export function readBookDeepLinkTarget(query: Record<string, string | string[] | undefined>): BookDeepLinkTarget {
  const pick = (...keys: string[]): string | null => {
    for (const key of keys) {
      const value = query[key];
      const first = Array.isArray(value) ? value[0] : value;
      if (first) return first;
    }
    return null;
  };
  const centerRaw = pick('center_id', 'centerId');
  return {
    bookId: normalizeParam(pick('book_id', 'bookId')),
    refId: normalizeParam(pick('ref_id', 'refId', 'RefID')),
    centerId: centerRaw && centerRaw.trim() ? centerRaw.trim() : null,
    dateTs: parseDeepLinkDateTs(pick('date', 'book_date', 'deepDate')),
  };
}

export const hasBookDeepLinkTarget = (target: BookDeepLinkTarget): boolean => Boolean(target.bookId || target.refId);

export function findAppointmentByDeepLink(books: AppointmentBook[], target: BookDeepLinkTarget): AppointmentBook | null {
  if (!hasBookDeepLinkTarget(target)) return null;
  return (
    books.find(book => {
      if (target.bookId) {
        const raw = book as Record<string, unknown>;
        const candidates = [book.id, resolveBookApiId(book), raw.book_id, raw.bookId, raw.BookId]
          .filter(v => v != null && String(v) !== '')
          .map(String);
        return candidates.includes(target.bookId);
      }
      return readBookRefId(book) === target.refId;
    }) ?? null
  );
}

export function resolveCenterSelectionByDeepLink(centers: BookListCenter[], centerId: string | null): string | number | null {
  if (!centerId) return null;
  const byCenterId = centers.find(center => String(center.id) === centerId);
  if (byCenterId) return resolveCenterKey(byCenterId);
  const byUserCenter = centers.find(center => String(resolveCenterKey(center)) === centerId);
  return byUserCenter ? resolveCenterKey(byUserCenter) : null;
}

const STORAGE_PREFIX = 'book-list:selected-center:';

export function readSavedCenter(userId: number | string): string | number | 'all' | null {
  try {
    const raw = sessionStorage.getItem(`${STORAGE_PREFIX}${userId}`);
    if (!raw) return null;
    if (raw === 'all') return 'all';
    const asNumber = Number(raw);
    return !Number.isNaN(asNumber) && String(asNumber) === raw ? asNumber : raw;
  } catch {
    return null;
  }
}

export function writeSavedCenter(userId: number | string, value: string | number | 'all'): void {
  try {
    sessionStorage.setItem(`${STORAGE_PREFIX}${userId}`, String(value));
  } catch {
    // private mode
  }
}

export function isValidCenterSelection(value: string | number | 'all', centers: BookListCenter[]): boolean {
  if (value === 'all') return centers.length > 1;
  return centers.some(c => String(resolveCenterKey(c)) === String(value));
}
