import type { AppointmentBook } from '../types';
import { paymentNeedsAttention } from './payment';
import { isBookVisited, isLiveAppointmentBook, resolveCalendarStatusKey } from './status';
import type { CalendarStatusKey } from './status';

export type DayPulseFocusKind = 'now' | 'next' | 'overdue';
export type DayPulseFocus = { book: AppointmentBook; kind: DayPulseFocusKind };

export type DayPulseCounts = {
  total: number;
  waiting: number;
  arrived: number;
  completed: number;
  noshow: number;
  unpaid: number;
};

export const DAY_PULSE_STATUS_CHIPS: CalendarStatusKey[] = ['waiting', 'arrived', 'noshow'];

export function countDayPulseStatuses(appointments: AppointmentBook[], nowSec = Math.floor(Date.now() / 1000)): DayPulseCounts {
  const counts: DayPulseCounts = { total: appointments.length, waiting: 0, arrived: 0, completed: 0, noshow: 0, unpaid: 0 };
  for (const book of appointments) {
    counts[resolveCalendarStatusKey(book, nowSec)] += 1;
    if (paymentNeedsAttention(book.payment_status)) counts.unpaid += 1;
  }
  return counts;
}

/** Who needs the doctor right now: live slot, then overdue waiting, then the next upcoming one. */
export function findDayPulseFocus(appointments: AppointmentBook[], nowSec = Math.floor(Date.now() / 1000)): DayPulseFocus | null {
  const actionable = appointments.filter(book => !isBookVisited(book));
  if (actionable.length === 0) return null;

  const live = actionable.find(book => isLiveAppointmentBook(book, nowSec));
  if (live) return { book: live, kind: 'now' };

  const waiting = actionable.filter(book => resolveCalendarStatusKey(book, nowSec) === 'waiting').sort((a, b) => (a.from ?? 0) - (b.from ?? 0));
  const overdue = waiting.find(book => book.from != null && book.from < nowSec);
  if (overdue) return { book: overdue, kind: 'overdue' };
  const upcoming = waiting.find(book => book.from != null && book.from >= nowSec);
  if (upcoming) return { book: upcoming, kind: 'next' };

  const inVisit = actionable.find(book => resolveCalendarStatusKey(book, nowSec) === 'arrived');
  return inVisit ? { book: inVisit, kind: 'now' } : null;
}

export const findFirstUnpaidBook = (appointments: AppointmentBook[]): AppointmentBook | null =>
  appointments.find(book => paymentNeedsAttention(book.payment_status)) ?? null;

/** Same gate as nelson's isDayPulseUiEnabled: off in production unless `?dayPulse=1` / localStorage `nelson.dayPulse.ui`. */
export function isDayPulseUiEnabled(): boolean {
  try {
    if (typeof window !== 'undefined') {
      const fromQuery = new URLSearchParams(window.location.search).get('dayPulse');
      if (fromQuery === '1' || fromQuery === 'true') return true;
      if (fromQuery === '0' || fromQuery === 'false') return false;
      const fromLs = window.localStorage.getItem('nelson.dayPulse.ui');
      if (fromLs === '1' || fromLs === 'true') return true;
      if (fromLs === '0' || fromLs === 'false') return false;
    }
  } catch {
    // ignore
  }
  return process.env.NODE_ENV !== 'production';
}
