import type { AppointmentBook } from '../types';
import { bookDayTimestamp, fromPersianNumber } from './dates';
import { readBookRefId } from './patient';

export const normalizeSearchText = (value: string): string =>
  fromPersianNumber(String(value ?? ''))
    .toLowerCase()
    .replace(/[\s\-_]/g, '');

const fieldsCache = new WeakMap<object, string[]>();

function getSearchFields(book: AppointmentBook): string[] {
  const cached = fieldsCache.get(book);
  if (cached) return cached;
  const fields = [book.display_name, book.national_code, book.cell, readBookRefId(book)]
    .filter(f => f != null && String(f).trim() !== '')
    .map(f => normalizeSearchText(String(f)));
  fieldsCache.set(book, fields);
  return fields;
}

export type BookTrackingCodes = ReadonlyMap<string, { code: string }> | undefined;

export function filterAppointmentsByPatientSearch(
  appointments: AppointmentBook[],
  query: string,
  trackingCodesByBook?: BookTrackingCodes,
): AppointmentBook[] {
  const q = normalizeSearchText(query.trim());
  if (!q) return appointments;
  return appointments.filter(book => {
    if (getSearchFields(book).some(field => field.includes(q))) return true;
    const entry = trackingCodesByBook?.get(String(book.id));
    return entry ? normalizeSearchText(entry.code).includes(q) : false;
  });
}

/** Split text into plain / match segments for highlight (digit-insensitive) */
export function splitSearchHighlight(displayText: string, query: string): Array<{ text: string; match: boolean }> {
  const raw = String(displayText ?? '');
  const q = normalizeSearchText(query);
  if (!raw || !q) return [{ text: raw, match: false }];
  const idx = normalizeSearchText(raw).indexOf(q);
  if (idx < 0) return [{ text: raw, match: false }];

  let normIdx = 0;
  let start = -1;
  let end = -1;
  for (let i = 0; i < raw.length; i += 1) {
    const ch = normalizeSearchText(raw[i]);
    if (!ch) continue;
    if (normIdx === idx) start = i;
    normIdx += ch.length;
    if (normIdx >= idx + q.length) {
      end = i + 1;
      break;
    }
  }
  if (start < 0 || end < 0) return [{ text: raw, match: false }];
  const parts: Array<{ text: string; match: boolean }> = [];
  if (start > 0) parts.push({ text: raw.slice(0, start), match: false });
  parts.push({ text: raw.slice(start, end), match: true });
  if (end < raw.length) parts.push({ text: raw.slice(end), match: false });
  return parts;
}

const sortTimestamp = (book: AppointmentBook): number => book.from ?? book.created_at ?? 0;

/** Chronological order for calendar search navigation (earliest → latest). */
export const sortCalendarSearchMatches = (appointments: AppointmentBook[]): AppointmentBook[] =>
  [...appointments].sort((a, b) => sortTimestamp(a) - sortTimestamp(b));

/** Index of the best initial match: the nearest upcoming one, else the most recent past one. */
export function pickPrimaryCalendarSearchMatchIndex(sorted: AppointmentBook[], nowSec = Math.floor(Date.now() / 1000)): number {
  if (sorted.length === 0) return 0;
  const todayStart = bookDayTimestamp({ from: nowSec });
  const upcoming = sorted.findIndex(book => sortTimestamp(book) >= todayStart);
  return upcoming >= 0 ? upcoming : sorted.length - 1;
}

/** Which match stays focused when the match list changes: the previously focused id, else the primary match. */
export function resolveCalendarSearchFocusIndex(
  sortedMatches: AppointmentBook[],
  desiredId: string | null | undefined,
  nowSec = Math.floor(Date.now() / 1000),
): { index: number; id: string } | null {
  if (sortedMatches.length === 0) return null;
  if (desiredId) {
    const existing = sortedMatches.findIndex(book => String(book.id) === String(desiredId));
    // the wanted appointment is not loaded / filtered out right now: never jump to another one
    return existing >= 0 ? { index: existing, id: String(sortedMatches[existing].id) } : null;
  }
  const index = pickPrimaryCalendarSearchMatchIndex(sortedMatches, nowSec);
  return { index, id: String(sortedMatches[index].id) };
}
