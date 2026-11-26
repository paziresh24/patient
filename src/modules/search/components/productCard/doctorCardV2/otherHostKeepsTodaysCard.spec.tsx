/**
 * @jest-environment jsdom
 * @jest-environment-options {"url": "https://nobat.tums.ac.ir/s/tehran/psychiatry/"}
 */
/**
 * The university and clinic sites that run this app on their own host (GrowthBook `theme-config:<host>`: nobat.tums.ac.ir,
 * hkc.paziresh24.com, reservation.bahar.clinic, …) keep today's card on every page — search included — for everyone
 * (Mohammad 2026-11-23: «سایت مراکز و صفحشون که همون قبلی باشه»). The rollout is www only (`CARD_EXP_HOSTS`).
 */
import { __resetDoctorPresenceCache } from '@/modules/search/hooks/useDoctorPresence';
import { __resetDoctorCardLiveFlag, __resetDoctorCardV2Flag } from './config';
import { CARD_ARM_ATTR, CARD_EXP_HOSTS, __resetCardArm } from './experiment';
import { __resetMeBreaker } from './gbArm';
import { cardSsrFor } from './ssr';
import { DESKTOP, PHONE, clearHtml, drawList, runPrePaint, setPhoneLayout } from './centerAndHostsKeepTodaysCard.shared';

jest.mock('next/router', () => ({ useRouter: () => ({ query: {} }) }));
jest.mock('@growthbook/growthbook-react', () => ({
  ...jest.requireActual('@growthbook/growthbook-react'),
  useFeatureValue: (_id: string, fallback: unknown) => fallback,
}));
jest.mock('next/dynamic', () => (loader: () => unknown, opts?: { ssr?: boolean; loading?: () => unknown }) => {
  if (opts?.ssr !== false && String(loader).includes('doctorCardV2/doctorCardV2')) return require('./doctorCardV2').DoctorCardV2;
  return () => (opts?.loading ? (opts.loading as () => JSX.Element)() : null);
});

const HOSTS = ['nobat.tums.ac.ir', 'hkc.paziresh24.com', 'reservation.bahar.clinic', 'p24-patient.darkube.app'];

beforeEach(() => {
  __resetDoctorCardV2Flag();
  __resetDoctorCardLiveFlag();
  __resetDoctorPresenceCache();
  __resetCardArm();
  __resetMeBreaker();
  clearHtml();
  (global as unknown as { fetch: unknown }).fetch = jest.fn(() => Promise.resolve({ ok: true, json: async () => [] }));
});

describe('another host: today\'s card on every page', () => {
  it('the rollout is www only', () => {
    expect(CARD_EXP_HOSTS).toEqual(['www.paziresh24.com']);
  });
  it.each(HOSTS)('%s: the server draws no arm (the host alone decides: no user, no device, no cookie)', async host => {
    expect(await cardSsrFor({ host, query: {}, searchData: { search: { result: [] } }, factorModalSlugs: [], get: async () => null, channels: async () => [], presence: async () => [] })).toBeNull();
  });
  it.each(HOSTS)('%s: the pre-paint script sets no arm, phone and desktop', host => {
    for (const ua of [PHONE, DESKTOP]) expect(runPrePaint({ hostname: host, ua }).attrs[CARD_ARM_ATTR] ?? '').toBe('');
  });
  it.each([true, false])('a search page of this host, phone=%s: the list draws today\'s card', phone => {
    setPhoneLayout(phone);
    const { container } = drawList();
    expect(container.querySelector('[data-doctor-card-v2]')).toBeNull();
    expect(container.textContent).toContain('دکتر الف');
  });
});
