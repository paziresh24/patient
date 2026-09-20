import { buildInPersonLine, inPersonSlot, resolveInPersonCity, substituteCity } from './substituteInPersonLine';

const hit = (title: string, topTitle?: string, city = 'اصفهان') => ({
  title,
  actions: [{ title: 'نوبت‌دهی', top_title: topTitle }],
  centers: [{ id: '5532', city_name: 'تهران' }, { id: '12', city_name: city }],
});

describe('inPersonSlot', () => {
  it('reads the first free slot from the booking action', () => {
    expect(inPersonSlot(hit('الف', '<span>اولین نوبت: <b>فردا 4 عصر</b></span>'))).toBe('فردا 4 عصر');
  });
  it('treats a booking button without a slot as no slot', () => {
    expect(inPersonSlot(hit('الف', undefined))).toBeNull();
    expect(inPersonSlot({ title: 'ب', actions: [{ title: 'ویزیت آنلاین', top_title: 'پاسخ: آنلاین' }] })).toBeNull();
  });
});

describe('buildInPersonLine', () => {
  it('counts only doctors with a real slot and picks the soonest', () => {
    const line = buildInPersonLine([
      hit('الف', '<span>اولین نوبت: <b>29 شهریور 8 صبح</b></span>'),
      hit('ب', '<span>اولین نوبت: <b>فردا 5 عصر</b></span>'),
      hit('ج', undefined),
    ]);
    expect(line).toEqual({ count: 2, earliest: 'فردا 5 عصر', cityName: 'اصفهان' });
  });
  it('never counts the doctor whose page this is', () => {
    expect(buildInPersonLine([hit('مریم احمدی', '<span>اولین نوبت: <b>امروز</b></span>')], 'مریم‌ احمدی')).toBeNull();
  });
  it('returns null when nobody has a slot, so the line is not shown', () => {
    expect(buildInPersonLine([hit('الف', undefined)])).toBeNull();
    expect(buildInPersonLine(undefined)).toBeNull();
  });
});

describe('substituteCity', () => {
  it('prefers the doctor city, else the first in-person clinic city', () => {
    expect(substituteCity('shiraz', [{ id: '12', city_en_slug: 'isfahan' }])).toBe('shiraz');
    expect(substituteCity(null, [{ id: '5532', city_en_slug: 'tehran' }, { id: '12', city_en_slug: 'isfahan' }])).toBe('isfahan');
    expect(substituteCity(undefined, [])).toBe('');
  });
});

describe('resolveInPersonCity', () => {
  it('uses the in-person city when the profile has one', () => {
    expect(resolveInPersonCity('isfahan', 'shiraz')).toBe('isfahan');
  });
  it('falls back to the doctor city', () => {
    expect(resolveInPersonCity(undefined, 'shiraz')).toBe('shiraz');
  });
  // The regression this file exists for: a doctor with no city must leave the LEGACY online-visit
  // search city empty, so buildSubstituteDoctorSearch keeps its nationwide 'ir' fallback. The
  // clinic-derived city belongs to the in-person line alone.
  it('returns empty when neither is set, so the legacy search stays nationwide', () => {
    expect(resolveInPersonCity(undefined, undefined)).toBe('');
    expect(resolveInPersonCity(null, null)).toBe('');
  });
});
