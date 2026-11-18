// No jalali-moment here: this store is reached from _app (login store → clearDoctorHomeViewSelection) on
// every page, so it must not pull a date library into the shared bundle (docs/performance.md §۳.۲۳).
// The helpers below are the exact plain-Date equivalents; selectedDate.spec.ts checks them against
// jalali-moment for valid/invalid dates, leap years, small years and DST time zones.
import { create } from 'zustand';

export const DOCTOR_HOME_SELECTED_DATE_KEY = 'p24-doctor-home-selected-date';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_DATE_DRIFT_DAYS = 14;

const pad = (value: number, width: number) => String(value).padStart(width, '0');

/** Local calendar date as YYYY-MM-DD — same as `moment().format('YYYY-MM-DD')`. */
export const todayGregorian = (now = new Date()) =>
  `${pad(now.getFullYear(), 4)}-${pad(now.getMonth() + 1, 2)}-${pad(now.getDate(), 2)}`;

/**
 * Strict YYYY-MM-DD → local Date at that day's start, or undefined when it is not a real date. Mirrors
 * `moment(value, 'YYYY-MM-DD', true)`: same validity rule (month 1–12, day within the month) and the same
 * construction (`new Date(y, m, d)`, years 0–99 fixed with setFullYear), so a midnight that does not exist
 * (a DST jump at 00:00, e.g. Tehran before 2023) lands on the same instant moment would use.
 */
const parseStrictDate = (value: string) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return undefined;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const check = new Date(0);
  check.setUTCFullYear(year, month - 1, day);
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return undefined;
  if (year < 100) {
    const date = new Date(year + 400, month - 1, day);
    date.setFullYear(year);
    return date;
  }
  return new Date(year, month - 1, day);
};

/** moment's `a.diff(b, 'days')`: offset-corrected milliseconds / 864e5, truncated toward zero. */
const diffDays = (a: Date, b: Date) => {
  const zoneDelta = (Math.round(a.getTimezoneOffset()) - Math.round(b.getTimezoneOffset())) * 60_000;
  const days = (a.getTime() - b.getTime() - zoneDelta) / 86_400_000;
  return days < 0 ? Math.ceil(days) || 0 : Math.floor(days);
};

/** Same result as the former `Math.abs(moment(today).diff(moment(date), 'days')) <= 14` (strict parsing). */
export const isWithinDriftWindow = (date: string, today: string) => {
  const stored = parseStrictDate(date);
  const now = parseStrictDate(today);
  if (!stored || !now) return false;
  return Math.abs(diffDays(now, stored)) <= MAX_DATE_DRIFT_DAYS;
};

export const readPersistedSelectedDate = (): string => {
  const today = todayGregorian();
  if (typeof window === 'undefined') return today;
  try {
    const stored = localStorage.getItem(DOCTOR_HOME_SELECTED_DATE_KEY);
    if (!stored || !DATE_RE.test(stored)) return today;
    if (!isWithinDriftWindow(stored, today)) {
      localStorage.setItem(DOCTOR_HOME_SELECTED_DATE_KEY, today);
      return today;
    }
    return stored;
  } catch {
    return today;
  }
};

const persistSelectedDate = (date: string) => {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(DOCTOR_HOME_SELECTED_DATE_KEY, date);
  } catch {
    // private mode / quota
  }
};

interface SelectedDateStore {
  selectedDate: string; // Gregorian ISO: YYYY-MM-DD
  setSelectedDate: (date: string) => void;
}

export const useSelectedDateStore = create<SelectedDateStore>(set => ({
  selectedDate: typeof window === 'undefined' ? todayGregorian() : readPersistedSelectedDate(),
  setSelectedDate: date => {
    persistSelectedDate(date);
    set({ selectedDate: date });
  },
}));

export const clearPersistedSelectedDate = () => {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(DOCTOR_HOME_SELECTED_DATE_KEY);
  } catch {
    // private mode
  }
  useSelectedDateStore.setState({ selectedDate: todayGregorian() });
};
