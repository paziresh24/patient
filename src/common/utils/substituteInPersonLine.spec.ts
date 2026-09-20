import { readFileSync } from 'fs';
import { join } from 'path';
import buildSubstituteDoctorSearch from './buildSubstituteDoctorSearch';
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
  // NB: these three only pin the helper's own contract. The regression of 2026-09-20 was in the
  // PROP WIRING, which no helper test can see — that is guarded separately below.
  it('returns empty when neither is set, so the legacy search stays nationwide', () => {
    expect(resolveInPersonCity(undefined, undefined)).toBe('');
    expect(resolveInPersonCity(null, null)).toBe('');
  });
});

describe('the legacy substitute search stays nationwide (regression guard, 2026-09-20)', () => {
  it('falls back to ir when the doctor has no city', () => {
    // buildSubstituteDoctorSearch is what the UNGATED online-visit popup calls. If a clinic-derived
    // city ever reaches it again, a doctor with no city gets a one-city consult search instead of a
    // nationwide one, and the popup can render nothing at all — for 100% of patients (MR !311).
    expect(buildSubstituteDoctorSearch(undefined, undefined).route).toBe('ir');
    expect(buildSubstituteDoctorSearch(undefined, '').route).toBe('ir');
  });

  it('the profile passes the doctor own city to the legacy prop, never a clinic-derived one', () => {
    // A source guard on purpose: the defect was one JSX prop, invisible to every unit test in the
    // repo. Delete this only together with a render test that asserts the same wiring.
    const profile = readFileSync(
      join(__dirname, '../../modules/profile/views/services/index.tsx'),
      'utf8',
    );
    expect(profile).toContain("dcotorCity={doctor?.city_en_slug ?? ''}");
    expect(profile).not.toContain('dcotorCity={substituteCity(');
  });
});
