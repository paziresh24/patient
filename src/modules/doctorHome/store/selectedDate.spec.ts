/** @jest-environment node */
/**
 * selectedDate.ts dropped jalali-moment (it is reached from _app on every page, docs/performance.md §۳.۲۳).
 * These cases pin the plain-Date helpers to the exact jalali-moment code they replaced. Run under a few
 * time zones (e.g. TZ=Asia/Tehran / America/Sao_Paulo / Europe/London) to cover DST transitions.
 */
import moment from 'jalali-moment';
import { isWithinDriftWindow, todayGregorian } from './selectedDate';

// The removed implementation, verbatim.
const momentToday = (now: Date) => moment(now).format('YYYY-MM-DD');
const momentWithin = (date: string, today: string) => {
  const stored = moment(date, 'YYYY-MM-DD', true);
  const now = moment(today, 'YYYY-MM-DD', true);
  if (!stored.isValid() || !now.isValid()) return false;
  return Math.abs(now.diff(stored, 'days')) <= 14;
};

const instants = (): Date[] => {
  const out: Date[] = [];
  // Every 6h17m over 2 years crossing several DST changes (also hits minutes around local midnight).
  for (let t = Date.UTC(2021, 0, 1); t < Date.UTC(2023, 0, 1); t += 377 * 60_000) out.push(new Date(t));
  for (const y of [1, 99, 100, 999, 1000, 1970, 2024, 2026, 9999]) out.push(new Date(new Date(0).setFullYear(y, 5, 15)));
  return out;
};

describe('selectedDate date helpers (jalali-moment parity)', () => {
  it('todayGregorian matches moment().format("YYYY-MM-DD")', () => {
    for (const now of instants()) expect(todayGregorian(now)).toBe(momentToday(now));
  });

  it('todayGregorian() defaults to now', () => {
    expect(todayGregorian()).toBe(moment().format('YYYY-MM-DD'));
  });

  it('isWithinDriftWindow matches the moment version around DST, month and year edges', () => {
    const todays: string[] = [];
    const iso = (t: number) => {
      const d = new Date(t);
      const y = d.getUTCFullYear();
      return `${String(y).padStart(4, '0')}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
    };
    // jalali-moment's strict parse is slow (~1ms), so instead of every day: the 1st/15th of each month of
    // 2017–2022 plus the days around each DST change of the current TZ in those years (Tehran and Sao Paulo
    // still had DST then, with the jump at 00:00 — a midnight that does not exist).
    for (let t = Date.UTC(2017, 0, 1); t < Date.UTC(2023, 0, 1); t += 86_400_000) {
      const day = new Date(t);
      const local = new Date(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate());
      const next = new Date(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate() + 1);
      const dstChange = local.getTimezoneOffset() !== next.getTimezoneOffset();
      if (day.getUTCDate() === 1 || day.getUTCDate() === 15) todays.push(iso(t));
      if (dstChange) for (const k of [-15, -14, -1, 0, 1, 2, 14, 15, 16]) todays.push(iso(t + k * 86_400_000));
    }
    todays.push('2024-02-29', '2026-11-18', '2000-03-01', '1900-03-01', '1880-01-10', '0050-06-01', '0099-12-25', '0100-01-05', '9999-12-20');
    const mismatches: string[] = [];
    for (const today of todays) {
      const [y, m, d] = today.split('-').map(Number);
      const base = new Date(0).setUTCFullYear(y, m - 1, d);
      // Only the window edges and the middle can differ, so check those offsets.
      for (const k of [-16, -15, -14, -13, -1, 0, 1, 13, 14, 15, 16]) {
        const date = iso(base + k * 86_400_000);
        if (isWithinDriftWindow(date, today) !== momentWithin(date, today)) mismatches.push(`${date} vs ${today}`);
      }
    }
    expect(mismatches).toEqual([]);
  });

  it('rejects the same invalid dates as strict moment parsing', () => {
    const today = '2026-11-18';
    const bad = ['0000-01-01', '2100-02-29', '2026-02-29', '2026-02-30', '2026-04-31', '2026-13-01', '2026-00-10', '2026-11-00', '2026-1-5', '26-11-18', '', 'x', '2026/11/18', '2026-11-18T00:00', ' 2026-11-18'];
    for (const date of bad) expect([date, isWithinDriftWindow(date, today)]).toEqual([date, momentWithin(date, today)]);
    for (const date of ['2000-02-29', '2024-02-29', '2026-11-04', '2026-12-02', '2026-12-03', '2026-11-03']) {
      expect([date, isWithinDriftWindow(date, today)]).toEqual([date, momentWithin(date, today)]);
    }
    expect(isWithinDriftWindow('2028-02-29', '2028-03-10')).toBe(momentWithin('2028-02-29', '2028-03-10'));
  });
});
