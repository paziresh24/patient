/**
 * @jest-environment jsdom
 * @jest-environment-options {"url": "https://www.paziresh24.com/s/tehran/"}
 */
/**
 * The measured rollout never changes a card's design on screen (owner 2026-11-10: «صفحه بین طراحی هامون نپره»). On the
 * real host (risman is asked only there): a card risman may still change is a pending box until risman answers, in a
 * design arm, whatever its number of buttons; DR-56 landing-row cards (no slug, no badge) stay today's card.
 */
import ProductCard from '.plasmic/ProductCard';
import { __resetDoctorPresenceCache } from '@/modules/search/hooks/useDoctorPresence';
import { __resetDoctorCardLiveFlag, __resetDoctorCardV2Flag } from './config';
import { __resetRismanCache } from './gate';
import { CARD_ARM_ATTR, CARD_READY_ATTR, CARD_PENDING_ATTR, __resetCardArm, __setCardExpStart } from './experiment';
import { act, render as rtlRender } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { CARD_FIXED_DEFAULT, __setCardFixed } from './experiment';

// the measured rollout's own path (before the fixed card, experiment.ts `cardFixed()`); the fixed card: fixedCard.spec.ts
beforeAll(() => __setCardFixed(null));
afterAll(() => __setCardFixed(CARD_FIXED_DEFAULT));

jest.mock('next/router', () => ({ useRouter: () => ({ query: {} }) }));
// GrowthBook loaded (factor-modal list []) unless a test makes it «still loading» (value null, not ready)
let gbLoaded = true;
const mockGbLoaded = () => gbLoaded;
jest.mock('@growthbook/growthbook-react', () => ({
  ...jest.requireActual('@growthbook/growthbook-react'),
  useFeatureValue: (id: string, fallback: unknown) => (id === 'search-online-visit-factor-modal' ? (mockGbLoaded() ? [] : null) : fallback),
  useGrowthBook: () => ({ ready: mockGbLoaded(), getApiInfo: () => ['https://gb', 'key'] }),
}));

// online first and outlined, no top_title (⇒ risman is asked), then in-person booking: kind «both»
const BOTH_RISMAN = [
  { title: 'ویزیت آنلاین', top_title: '', outline: true, url: 'https://www.paziresh24.com/factor/v2/x/97a1e2e8-adfa-4f56-9271-4c0c8b481777/' },
  { title: 'نوبت‌دهی', top_title: '', url: '/dr/x/' },
];

__setCardExpStart('2026-11-10T10:00:00+03:30');
const IN = Date.parse('2026-11-10T10:00:00+03:30') + 30 * 60 * 1000;

let answerRisman: (body: unknown) => void = () => undefined;
beforeEach(() => {
  gbLoaded = true;
  __resetRismanCache();
  window.localStorage.clear();
  __resetDoctorCardV2Flag();
  __resetDoctorCardLiveFlag();
  __resetDoctorPresenceCache();
  __resetCardArm();
  [CARD_ARM_ATTR, CARD_READY_ATTR, 'data-dcard-timeout'].forEach(a => document.documentElement.removeAttribute(a));
  (global as unknown as { fetch: unknown }).fetch = jest.fn((url: string) =>
    String(url).includes('risman')
      ? new Promise(resolve => {
          answerRisman = body => resolve({ ok: true, json: async () => body });
        })
      : Promise.resolve({ ok: true, json: async () => [] }),
  );
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({ matches: false, media: query, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined, dispatchEvent: () => false, onchange: null }),
  });
  jest.spyOn(Date, 'now').mockReturnValue(IN);
});
afterEach(() => jest.restoreAllMocks());

// today's card (Plasmic) runs its own API requests through react-query on the real host
const render = (ui: React.ReactElement) => rtlRender(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);
const settle = () => act(() => new Promise(r => setTimeout(r, 50)));

describe('rollout: no card changes design on screen', () => {
  it('a two-button card risman may change stays a pending box (list hidden) until risman answers, then draws once', async () => {
    document.documentElement.setAttribute(CARD_ARM_ATTR, 'design1');
    const { container } = render(<ProductCard slug="dr-x" searchCardId="123" title="دکتر ایکس" actionButtons={BOTH_RISMAN} />);
    await settle();
    expect(container.querySelector(`[${CARD_PENDING_ATTR}]`)).not.toBeNull();
    expect(container.querySelector('[data-doctor-card-v2]')).toBeNull();
    expect(document.documentElement.hasAttribute(CARD_READY_ATTR)).toBe(false); // nothing shown yet
    // risman knows this doctor: a two-button card goes back to today's card — drawn once, never the new card first
    await act(async () => answerRisman({ data: { doctorId: '123', destination: { url: 'https://ext.example/x', 'btn-text': 'نوبت' } } }));
    await settle();
    expect(container.querySelector(`[${CARD_PENDING_ATTR}]`)).toBeNull();
    expect(container.querySelector('[data-doctor-card-v2]')).toBeNull();
    expect(container.querySelector('[data-doctor-slug="dr-x"]')).not.toBeNull();
    expect(document.documentElement.hasAttribute(CARD_READY_ATTR)).toBe(true);
  });

  it('the same card with risman saying «not external» draws the new card, once, after the wait', async () => {
    document.documentElement.setAttribute(CARD_ARM_ATTR, 'design2');
    const { container } = render(<ProductCard slug="dr-y" searchCardId="456" title="دکتر وای" actionButtons={BOTH_RISMAN} />);
    await settle();
    expect(container.querySelector('[data-doctor-card-v2]')).toBeNull();
    await act(async () => answerRisman({ data: null }));
    await settle();
    expect(container.querySelector('[data-doctor-card-v2]')).not.toBeNull();
  });

  it('a DR-56 landing-row card (no slug, no badge) stays today’s card in a design arm and is never pending', async () => {
    document.documentElement.setAttribute(CARD_ARM_ATTR, 'design1');
    const { container } = render(
      <ProductCard title="دکتر لندینگ" actionButtons={BOTH_RISMAN} url={{ destination: '/dr/landing-x/', title: 'x' } as never} />,
    );
    await settle();
    expect(container.querySelector('[data-doctor-card-v2]')).toBeNull();
    expect(container.querySelector(`[${CARD_PENDING_ATTR}]`)).toBeNull();
  });

  it('a card risman cannot change (two buttons, no design state) is never held for it: today’s card at once', async () => {
    document.documentElement.setAttribute(CARD_ARM_ATTR, 'design1');
    const phoneSecond = [BOTH_RISMAN[0], { title: 'نوبت دهی تلفنی', top_title: '', url: 'tel:02100000000' }];
    const { container } = render(<ProductCard slug="dr-p" searchCardId="321" title="دکتر پی" actionButtons={phoneSecond} />);
    await settle();
    expect(container.querySelector(`[${CARD_PENDING_ATTR}]`)).toBeNull();
    expect(container.querySelector('[data-doctor-card-v2]')).toBeNull();
    expect(container.querySelector('[data-doctor-slug="dr-p"]')).not.toBeNull();
  });

  it('a card without an online box never waits for GrowthBook', async () => {
    gbLoaded = false;
    document.documentElement.setAttribute(CARD_ARM_ATTR, 'design1');
    const clinic = [{ title: 'نوبت‌دهی', top_title: 'اولین نوبت: فردا', url: '/dr/c/' }];
    const { container } = render(<ProductCard slug="dr-c" title="دکتر سی" actionButtons={clinic} />);
    await settle();
    expect(container.querySelector('[data-doctor-card-v2]')).not.toBeNull();
  });

  it('after the list is shown, a card with an online box mounted later never stays a blank box while GrowthBook loads', async () => {
    gbLoaded = false;
    document.documentElement.setAttribute(CARD_ARM_ATTR, 'design2');
    // the search's first card (no online box) is drawn and shows the list
    const clinic = [{ title: 'نوبت‌دهی', top_title: 'اولین نوبت: فردا', url: '/dr/c/' }];
    render(<ProductCard slug="dr-first" title="دکتر اول" actionButtons={clinic} />);
    await settle();
    expect(document.documentElement.hasAttribute(CARD_READY_ATTR)).toBe(true);
    // a card of the same search mounted later (progressive mount / more results), GrowthBook still not loaded
    const online = [{ title: 'ویزیت آنلاین', top_title: 'پاسخ: آنلاین', url: 'https://www.paziresh24.com/factor/v2/o/97a1e2e8-adfa-4f56-9271-4c0c8b481777/' }];
    const { container } = render(<ProductCard slug="dr-o" title="دکتر او" actionButtons={online} />);
    await settle();
    expect(container.querySelector(`[${CARD_PENDING_ATTR}]`)).toBeNull();
    expect(container.querySelector('[data-doctor-card-v2]')).not.toBeNull();
  });

  // independent review 2026-11-16: the list is now shown once the cards in sight are drawn; a box already mounted and
  // waiting for GrowthBook (below the screen) must decide the moment the list is shown, never stay blank
  it('a box already waiting for GrowthBook when the list is shown decides at once (never a blank box)', async () => {
    gbLoaded = false;
    document.documentElement.setAttribute(CARD_ARM_ATTR, 'design2');
    const online = [{ title: 'ویزیت آنلاین', top_title: 'پاسخ: آنلاین', url: 'https://www.paziresh24.com/factor/v2/o/97a1e2e8-adfa-4f56-9271-4c0c8b481777/' }];
    const { container } = render(<ProductCard slug="dr-below" title="دکتر پایین" actionButtons={online} />);
    await settle();
    expect(container.querySelector(`[${CARD_PENDING_ATTR}]`)).not.toBeNull(); // waiting, list hidden
    await act(async () => document.documentElement.setAttribute(CARD_READY_ATTR, '')); // the cards in sight showed the list
    await settle();
    expect(container.querySelector(`[${CARD_PENDING_ATTR}]`)).toBeNull();
    expect(container.querySelector('[data-doctor-card-v2]')).not.toBeNull();
  });

  it('nobody outside an arm: no pending box, today’s card (our code asks risman for nobody)', async () => {
    document.documentElement.setAttribute(CARD_ARM_ATTR, '');
    const { container } = render(<ProductCard slug="dr-z" searchCardId="789" title="دکتر زد" actionButtons={BOTH_RISMAN} />);
    await settle();
    expect(container.querySelector('[data-doctor-card-v2]')).toBeNull();
    expect(container.querySelector(`[${CARD_PENDING_ATTR}]`)).toBeNull();
    expect((global as unknown as { fetch: jest.Mock }).fetch.mock.calls.some(c => String(c[0]).includes('/v1/risman/doctors/?doctor_id=789'))).toBe(false);
  });
});
