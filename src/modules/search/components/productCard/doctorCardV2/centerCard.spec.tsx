import ProductCard from '.plasmic/ProductCard';
import { __resetDoctorPresenceCache } from '@/modules/search/hooks/useDoctorPresence';
import { __resetDoctorCardV2Flag } from './config';
import { CenterCardContext, type CenterCard } from './cardExperimentClient';
import { centerCardChoice, idPrint } from './experiment';
import { render, waitFor } from '@testing-library/react';
import React from 'react';

jest.mock('next/router', () => ({ useRouter: () => ({ query: {} }) }));
jest.mock('@growthbook/growthbook-react', () => ({
  ...jest.requireActual('@growthbook/growthbook-react'),
  useFeatureValue: (_id: string, fallback: unknown) => fallback,
}));

const CENTER = '/center/%DA%A9%D9%84%DB%8C%D9%86%DB%8C%DA%A9/';
const user = 1234567;
const base = {
  pathname: CENTER,
  search: '',
  doctorDevice: false,
  preview: false,
  userId: user,
  userDoctor: false as boolean | undefined,
  phoneUa: true,
  gbLive: true,
  gbCookie: `design2.${idPrint(user)}` as unknown,
  gbArm: () => 'design2' as const,
  gbRing: () => 'blue' as const,
  rolloutOn: true, // the rules below, with the clinic page's rollout on
};

describe('clinic page rollout off (Mohammad 2026-11-20: «فعلا رول اوت رو روی صفحه مراکز بیار پایین»)', () => {
  it('the switch is off: every real visitor gets today\'s card, search is untouched', () => {
    const { rolloutOn: _on, ...real } = base;
    expect(centerCardChoice(real)).toBeNull();
    expect(centerCardChoice({ ...real, globalArm: { arm: 'design2', ring: 'blue' }, phone: true, userId: null })).toBeNull();
  });
  it('a QA look still shows a design', () => {
    const { rolloutOn: _on, ...real } = base;
    expect(centerCardChoice({ ...real, search: '?dcard_qa=2&dcard_qa_ring=blue' })).toEqual({ arm: 'design2', ring: 'blue', qa: true });
  });
});

describe('centerCardChoice — clinic page: only an arm the visitor already holds (owner 2026-11-17)', () => {
  it('a visitor in a design arm from search keeps it, with the live ring', () => {
    expect(centerCardChoice(base)).toEqual({ arm: 'design2', ring: 'blue', qa: false });
  });
  it('never a first arm: no dcard_gb ⇒ today\'s card even when the live rules would arm them', () => {
    expect(centerCardChoice({ ...base, gbCookie: null })).toBeNull();
  });
  it('dcard_gb of another user (account switch) ⇒ today\'s card', () => {
    expect(centerCardChoice({ ...base, gbCookie: `design2.${idPrint(999)}` })).toBeNull();
  });
  it('the live rules win: out of the rollout (a stop or a changed split) ⇒ today\'s card; another arm ⇒ that arm', () => {
    expect(centerCardChoice({ ...base, gbArm: () => 'out' as const })).toBeNull();
    expect(centerCardChoice({ ...base, gbArm: () => 'design1' as const })).toEqual({ arm: 'design1', ring: 'blue', qa: false });
  });
  it('rollout stopped in the browser (no rules) ⇒ today\'s card', () => {
    expect(centerCardChoice({ ...base, gbLive: false })).toBeNull();
  });
  it('the same visitors as search only: doctor, unknown user, doctor device, preview, desktop ⇒ today\'s card', () => {
    expect(centerCardChoice({ ...base, userDoctor: true })).toBeNull();
    expect(centerCardChoice({ ...base, userDoctor: undefined })).toBeNull();
    expect(centerCardChoice({ ...base, userId: null })).toBeNull();
    expect(centerCardChoice({ ...base, doctorDevice: true })).toBeNull();
    expect(centerCardChoice({ ...base, preview: true })).toBeNull();
    expect(centerCardChoice({ ...base, phoneUa: false })).toBeNull();
  });
  it('control keeps today\'s card (no ring); only a clinic page', () => {
    expect(centerCardChoice({ ...base, gbCookie: `control.${idPrint(user)}`, gbArm: () => 'control' as const })).toEqual({ arm: 'control', ring: null, qa: false });
    expect(centerCardChoice({ ...base, pathname: '/s/tehran/' })).toBeNull();
    expect(centerCardChoice({ ...base, pathname: '/dr/x/' })).toBeNull();
  });
  it('QA look: ?dcard_qa=1|2|c (ring only from ?dcard_qa_ring=) or the QA cookie; never counted as real', () => {
    const anon = { ...base, userId: null, gbCookie: null, phoneUa: false, gbLive: false };
    expect(centerCardChoice({ ...anon, search: '?dcard_qa=2&dcard_qa_ring=blue' })).toEqual({ arm: 'design2', ring: 'blue', qa: true });
    expect(centerCardChoice({ ...anon, search: '?dcard_qa=1' })).toEqual({ arm: 'design1', ring: null, qa: true });
    expect(centerCardChoice({ ...anon, armCookie: 'qa_design1' })).toEqual({ arm: 'design1', ring: null, qa: true });
    expect(centerCardChoice({ ...anon, armCookie: 'design1' })).toBeNull();
  });
});

const BOTH = [
  { title: 'ویزیت آنلاین', top_title: 'پاسخ: آنلاین', url: 'https://www.paziresh24.com/factor/v2/x/97a1e2e8-adfa-4f56-9271-4c0c8b481777/' },
  { title: 'نوبت‌دهی', top_title: '<span>اولین نوبت: <b>فردا</b></span>', url: '/dr/x/' },
];
const v2 = (c: HTMLElement) => c.querySelector('[data-doctor-card-v2]')?.getAttribute('data-doctor-card-v2') ?? null;
const settle = () => new Promise(r => setTimeout(r, 50));
const at = (card: CenterCard | null) => (
  <CenterCardContext.Provider value={card}>
    <ProductCard slug="dr-x" title="دکتر" actionButtons={BOTH} />
  </CenterCardContext.Provider>
);

describe('ProductCard on a clinic page (CenterCardContext)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    __resetDoctorCardV2Flag();
    __resetDoctorPresenceCache();
    (global as unknown as { fetch: unknown }).fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => [] });
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: (query: string) => ({ matches: false, media: query, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined, dispatchEvent: () => false, onchange: null }),
    });
    window.history.replaceState(null, '', CENTER);
  });
  afterEach(() => window.history.replaceState(null, '', '/'));

  it('a design arm draws the new card of that design, with the ring it was given', async () => {
    const { container } = render(at({ arm: 'design2', ring: 'blue', qa: false }));
    await waitFor(() => expect(v2(container)).toBe('stack'));
    const { container: c1 } = render(at({ arm: 'design1', ring: 'blue', qa: false }));
    await waitFor(() => expect(v2(c1)).toBe('stack')); // «کنار هم» removed 2026-11-22: design 1 draws «زیرِ هم»
  });
  it('no arm or control ⇒ today\'s card, exactly as before', async () => {
    for (const card of [null, { arm: 'control', ring: null, qa: false } as CenterCard]) {
      const { container } = render(at(card));
      await waitFor(() => expect(container.querySelector('[data-doctor-slug]')).not.toBeNull());
      await settle();
      expect(v2(container)).toBeNull();
    }
  });
  it('without the context (search page, home, anywhere else) nothing changes', async () => {
    const { container } = render(<ProductCard slug="dr-x" title="دکتر" actionButtons={BOTH} />);
    await waitFor(() => expect(container.querySelector('[data-doctor-slug]')).not.toBeNull());
    await settle();
    expect(v2(container)).toBeNull();
  });
});
