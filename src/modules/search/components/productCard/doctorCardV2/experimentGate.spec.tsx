import ProductCard from '.plasmic/ProductCard';
import { __resetDoctorPresenceCache } from '@/modules/search/hooks/useDoctorPresence';
import { __resetDoctorCardLiveFlag, __resetDoctorCardV2Flag } from './config';
import { __resetRismanCache } from './gate';
import { CARD_ARM_ATTR, CARD_READY_ATTR, __holdCurrentSearch, __resetCardArm, __setCardExpStart } from './experiment';
import { act, render, waitFor } from '@testing-library/react';
import React from 'react';
import { CARD_FIXED_DEFAULT, __setCardFixed } from './experiment';

// the measured rollout's own path (before the fixed card, experiment.ts `cardFixed()`); the fixed card: fixedCard.spec.ts
beforeAll(() => __setCardFixed(null));
afterAll(() => __setCardFixed(CARD_FIXED_DEFAULT));

// production value of the flag (fetched 2026-11-09): []; null = GrowthBook not loaded yet
let factorSlugs: string[] | null = [];
const mockFactorSlugs = () => factorSlugs;
let gbState: { ready: boolean; getApiInfo: () => [string, string] } | undefined = { ready: true, getApiInfo: () => ['https://gb', 'key'] };
const mockGb = () => gbState;
jest.mock('next/router', () => ({ useRouter: () => ({ query: {} }) }));
jest.mock('@growthbook/growthbook-react', () => ({
  ...jest.requireActual('@growthbook/growthbook-react'),
  useFeatureValue: (id: string, fallback: unknown) => (id === 'search-online-visit-factor-modal' ? mockFactorSlugs() : fallback),
  useGrowthBook: () => mockGb(),
}));

const BOTH = [
  { title: 'ویزیت آنلاین', top_title: 'پاسخ: آنلاین', url: 'https://www.paziresh24.com/factor/v2/x/97a1e2e8-adfa-4f56-9271-4c0c8b481777/' },
  // with a free slot: the in-person box keeps Mr. Ghane's booking tap (without one it opens the doctor page — liveCard.spec)
  { title: 'نوبت‌دهی', top_title: 'اولین نوبت: فردا', url: '/dr/x/' },
];

__setCardExpStart('2026-11-10T10:00:00+03:30');
const IN = Date.parse('2026-11-10T10:00:00+03:30') + 30 * 60 * 1000;

beforeEach(() => {
  factorSlugs = [];
  gbState = { ready: true, getApiInfo: () => ['https://gb', 'key'] };
  __resetRismanCache();
  window.localStorage.clear();
  __resetDoctorCardV2Flag();
  __resetDoctorCardLiveFlag();
  __resetDoctorPresenceCache();
  __resetCardArm();
  document.documentElement.removeAttribute('data-dcard-timeout');
  document.documentElement.removeAttribute(CARD_ARM_ATTR);
  document.documentElement.removeAttribute(CARD_READY_ATTR);
  (global as unknown as { fetch: unknown }).fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => [] });
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({ matches: false, media: query, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined, dispatchEvent: () => false, onchange: null }),
  });
  jest.spyOn(Date, 'now').mockReturnValue(IN);
  window.history.replaceState({}, '', '/s/tehran/');
});
afterEach(() => {
  jest.restoreAllMocks();
  window.history.replaceState({}, '', '/');
});

const settle = () => new Promise(r => setTimeout(r, 50));
const cardOf = async (arm: string | null) => {
  if (arm !== null) document.documentElement.setAttribute(CARD_ARM_ATTR, arm);
  const { container } = render(<ProductCard slug="dr-x" title="دکتر ایکس" actionButtons={BOTH} />);
  await waitFor(() => expect(container.querySelector('[data-doctor-slug]')).not.toBeNull());
  await settle();
  return container;
};

describe('ProductCard in the measured rollout (the arm the pre-paint script set)', () => {
  it('outside the search pages the arm never applies (home page cards stay as they are)', async () => {
    window.history.replaceState({}, '', '/');
    const c = await cardOf('design1');
    expect(c.querySelector('[data-doctor-card-v2]')).toBeNull();
  });

  it('control shows its list at once (today’s card is final)', async () => {
    await cardOf('control');
    expect(document.documentElement.hasAttribute(CARD_READY_ATTR)).toBe(true);
  });

  it('held (the failsafe showed the list first): this view keeps today’s card, no late switch', async () => {
    __holdCurrentSearch();
    const c = await cardOf('design1');
    expect(c.querySelector('[data-doctor-card-v2]')).toBeNull();
  });

  it('design 1: the real-data card, side by side; the list is shown once it is drawn', async () => {
    const c = await cardOf('design1');
    await waitFor(() => expect(c.querySelector('[data-doctor-card-v2]')).not.toBeNull());
    expect(c.querySelector('[data-doctor-card-v2]')!.getAttribute('data-doctor-card-v2')).toBe('icon');
    // real data: no in-person «اولین نوبت: نامشخص», Mr. Ghane's booking tap on the in-person box
    expect(c.textContent).not.toContain('نامشخص');
    expect(c.textContent).toContain('اولین نوبت: فردا');
    expect(c.querySelectorAll('.vpp-box')).toHaveLength(1);
    expect(document.documentElement.hasAttribute(CARD_READY_ATTR)).toBe(true);
  });

  it('failsafe after hydration: the new card under the hidden list turns back into today’s card before it is shown', async () => {
    const c = await cardOf('design1');
    await waitFor(() => expect(c.querySelector('[data-doctor-card-v2]')).not.toBeNull());
    document.documentElement.removeAttribute(CARD_READY_ATTR); // as if the new card were still loading at 4s
    __holdCurrentSearch();
    await act(async () => (window as unknown as { __dcardHeld?: () => void }).__dcardHeld?.());
    await waitFor(() => expect(c.querySelector('[data-doctor-card-v2]')).toBeNull());
    expect(c.querySelector('[data-doctor-slug]')).not.toBeNull();
    expect(document.documentElement.hasAttribute(CARD_READY_ATTR)).toBe(true); // today's card drawn ⇒ list shown
  });

  it('GrowthBook not loaded yet: the card waits (list stays hidden), never drawn and then swapped', async () => {
    factorSlugs = null;
    gbState = { ready: false, getApiInfo: () => ['https://gb', 'key'] };
    document.documentElement.setAttribute(CARD_ARM_ATTR, 'design1');
    const { container } = render(<ProductCard slug="dr-x" title="دکتر ایکس" actionButtons={BOTH} />);
    await settle();
    expect(container.querySelector('[data-doctor-card-v2]')).toBeNull();
    expect(container.querySelector('[data-dcard-pending]')).not.toBeNull();
    expect(document.documentElement.hasAttribute(CARD_READY_ATTR)).toBe(false);
  });

  it('GrowthBook loaded but the flag is missing (null): the card is drawn, nobody waits for good', async () => {
    factorSlugs = null;
    const c = await cardOf('design1');
    await waitFor(() => expect(c.querySelector('[data-doctor-card-v2]')).not.toBeNull());
  });

  it('a new search re-hides a design arm’s list until its cards are drawn; «more results» does not', async () => {
    const c = await cardOf('design1');
    await waitFor(() => expect(c.querySelector('[data-doctor-card-v2]')).not.toBeNull());
    expect(document.documentElement.hasAttribute(CARD_READY_ATTR)).toBe(true);
    window.history.replaceState({}, '', '/s/tehran/?page=2');
    const more = render(<ProductCard slug="dr-y" title="دکتر وای" actionButtons={BOTH} />);
    await settle();
    expect(document.documentElement.hasAttribute(CARD_READY_ATTR)).toBe(true);
    more.unmount();
    window.history.replaceState({}, '', '/s/mashhad/');
    const next = render(<ProductCard slug="dr-z" title="دکتر زد" actionButtons={BOTH} />);
    await waitFor(() => expect(next.container.querySelector('[data-doctor-card-v2]')).not.toBeNull());
    expect(document.documentElement.hasAttribute(CARD_READY_ATTR)).toBe(true); // shown again once drawn
  });

  it('design 2: the real-data card, stacked', async () => {
    const c = await cardOf('design2');
    await waitFor(() => expect(c.querySelector('[data-doctor-card-v2]')).not.toBeNull());
    expect(c.querySelector('[data-doctor-card-v2]')!.getAttribute('data-doctor-card-v2')).toBe('stack');
  });

  it('control: today’s card, nothing changes', async () => {
    const c = await cardOf('control');
    expect(c.querySelector('[data-doctor-card-v2]')).toBeNull();
  });

  it('not in an arm (or a page reached inside the app on a non-rollout host): today’s card', async () => {
    const c = await cardOf(null);
    expect(c.querySelector('[data-doctor-card-v2]')).toBeNull();
    expect(document.documentElement.getAttribute(CARD_ARM_ATTR)).toBe('');
  });

  it("a design arm does not switch on Mr. Ghane's visit-price preview for the card", async () => {
    window.localStorage.setItem('visit_price_preview', 'on');
    const c = await cardOf('design1');
    await waitFor(() => expect(c.querySelector('[data-doctor-card-v2]')).not.toBeNull());
    expect(c.querySelector('s')).toBeNull(); // no sample struck-through price
  });
});
