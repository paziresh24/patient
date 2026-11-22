import { TODAY_FALLBACK_TITLE, TODAY_TITLE, todayRow, todayRowTitle } from './landingMeasures';

// DR-56 v0m: «نوبت امروز» row in place of «درمانگران آنلاین» (Mohammad 2026-11-22)
const now = 1_800_000_000; // 2027-01-15 08:00 UTC = 11:30 Tehran
const doc = (id: string, online: boolean, presenceInHours: number | null = 1, onlineInHours: number | null = online ? 1 : null) => ({
  id,
  url: `/dr/${id}`,
  consult_active_booking: online,
  consult_freeturn: onlineInHours === null ? undefined : now + onlineInHours * 3600,
  presence_freeturn: presenceInHours === null ? undefined : now + presenceInHours * 3600,
});
const yes = () => true;

describe('DR-56 v0m: «نوبت امروز» row', () => {
  it('alternates online and in-person, keeping the search (earliest turn) order inside each group', () => {
    const cards = [doc('p1', false), doc('p2', false), doc('p3', false), doc('o1', true), doc('o2', true)];
    expect(todayRow(cards as never, new Set(), 8, yes).map(c => c.id)).toEqual(['p1', 'o1', 'p2', 'o2', 'p3']);
  });

  it('starts with an online doctor when the first result is online', () => {
    const cards = [doc('o1', true), doc('o2', true), doc('o3', true), doc('p1', false)];
    expect(todayRow(cards as never, new Set(), 8, yes).map(c => c.id)).toEqual(['o1', 'p1', 'o2', 'o3']);
  });

  it('skips doctors shown elsewhere, doctors not bookable here, and stops at the size', () => {
    const cards = [doc('p1', false), doc('o1', true), doc('x', false), doc('o2', true), doc('p2', false), doc('p3', false)];
    const row = todayRow(cards as never, new Set(['/dr/p1']), 3, c => c.id !== 'x');
    expect(row.map(c => c.id)).toEqual(['o1', 'p2', 'o2']);
  });

  it('title is «نوبت امروز» with 3+ doctors free today (Tehran), otherwise «نزدیک‌ترین نوبت‌ها»', () => {
    const today = [doc('a', false, 2), doc('b', true, null, 3), doc('c', false, 5)];
    expect(todayRowTitle(today as never, now)).toBe(TODAY_TITLE);
    const later = [doc('a', false, 2), doc('b', false, 30), doc('c', true, null, 40)];
    expect(todayRowTitle(later as never, now)).toBe(TODAY_FALLBACK_TITLE);
    expect(TODAY_TITLE).toBe('نوبت امروز');
  });
});
