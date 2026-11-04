import type { FreeTurn } from '../types';

export const BOOK_DOCTOR_TYPE = 3;
export const FREETURN_DEFAULT_DAYS = 10;
export const BOOK_SUCCESS_STATUSES = new Set<string | number>(['0', '28', 0, 28]);

export function isBookApiSuccess(data: unknown): boolean {
  if (!data || typeof data !== 'object') return false;
  const obj = data as Record<string, unknown>;
  const nested = obj.data && typeof obj.data === 'object' ? (obj.data as Record<string, unknown>) : null;
  const status = obj.status ?? nested?.status;
  return BOOK_SUCCESS_STATUSES.has(status as string | number);
}

export function extractRequestCode(suspendRes: unknown): string {
  if (!suspendRes || typeof suspendRes !== 'object') return '';
  const obj = suspendRes as Record<string, unknown>;
  const nested = obj.data && typeof obj.data === 'object' ? (obj.data as Record<string, unknown>) : null;
  const result = obj.result && typeof obj.result === 'object' ? (obj.result as Record<string, unknown>) : null;
  const deepNested = nested?.data && typeof nested.data === 'object' ? (nested.data as Record<string, unknown>) : null;
  const code = obj.request_code ?? nested?.request_code ?? deepNested?.request_code ?? result?.request_code;
  return code != null && String(code) !== '' ? String(code) : '';
}

export function parseFreeTurns(data: unknown): FreeTurn[] {
  if (Array.isArray(data)) return data as FreeTurn[];
  if (!data || typeof data !== 'object') return [];
  const obj = data as Record<string, unknown>;
  if (Array.isArray(obj.result)) return obj.result as FreeTurn[];
  if (obj.data && typeof obj.data === 'object') {
    const inner = obj.data as Record<string, unknown>;
    if (Array.isArray(inner.result)) return inner.result as FreeTurn[];
    if (Array.isArray(inner.data)) return inner.data as FreeTurn[];
  }
  if (Array.isArray(obj.turns)) return obj.turns as FreeTurn[];
  if (Array.isArray(obj.data)) return obj.data as FreeTurn[];
  return [];
}

export function getFreeturnDefaultRange(fromDayStart: number): { from: number; to: number } {
  return { from: fromDayStart, to: fromDayStart + FREETURN_DEFAULT_DAYS * 86400 };
}

export function getDayEndTimestamp(dayStart: number): number {
  return dayStart + 86400 - 1;
}

export function compareTimeStrings(from: string, to: string): boolean {
  return from < to;
}

export function timeStringToTimestamp(dayStart: number, time: string): number {
  const [h, m] = time.split(':').map(part => parseInt(part, 10));
  const date = new Date(dayStart * 1000);
  date.setHours(Number.isNaN(h) ? 0 : h, Number.isNaN(m) ? 0 : m, 0, 0);
  return Math.floor(date.getTime() / 1000);
}
