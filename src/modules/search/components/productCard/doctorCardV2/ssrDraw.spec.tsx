/**
 * @jest-environment jsdom
 * @jest-environment-options {"url": "https://www.paziresh24.com/s/tehran/"}
 */
/**
 * Owner 2026-11-10: «نمیخوام این پرشه … داشته باشیم … تا میتونی کمش کن و درستش کن این تاخیر رو». A page the server drew in
 * a design arm holds the new cards in its HTML; the browser hydrates the very same cards (no mismatch, no redraw, no
 * risman request, no GrowthBook wait). A page the server did not draw in an arm is today's card, byte for byte.
 */
import ProductCard from '.plasmic/ProductCard';
import { __resetDoctorPresenceCache } from '@/modules/search/hooks/useDoctorPresence';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act } from '@testing-library/react';
import React from 'react';
import { hydrateRoot } from 'react-dom/client';
import { CardSsrContext, type CardSsr } from './cardExperimentClient';
import { __resetDoctorCardLiveFlag, __resetDoctorCardV2Flag } from './config';
import { CARD_ARM_ATTR, CARD_READY_ATTR, CARD_SSR_ATTR, __resetCardArm, __setCardExpStart } from './experiment';
import { __resetRismanCache } from './gate';
import { CARD_FIXED_DEFAULT, __setCardFixed } from './experiment';

// the measured rollout's own path (before the fixed card, experiment.ts `cardFixed()`); the fixed card: fixedCard.spec.ts
beforeAll(() => __setCardFixed(null));
afterAll(() => __setCardFixed(CARD_FIXED_DEFAULT));

// react-dom/server needs TextEncoder, which jsdom does not give
Object.assign(global, { TextEncoder: require('util').TextEncoder, TextDecoder: require('util').TextDecoder });
const { renderToString } = require('react-dom/server') as typeof import('react-dom/server');

jest.mock('next/router', () => ({ useRouter: () => ({ query: {} }) }));
// GrowthBook still loading in the browser: a page drawn by the server must not wait for it (it has the server's value)
jest.mock('@growthbook/growthbook-react', () => ({
  ...jest.requireActual('@growthbook/growthbook-react'),
  useFeatureValue: (id: string, fallback: unknown) => (id === 'search-online-visit-factor-modal' ? null : fallback),
  useGrowthBook: () => ({ ready: false, getApiInfo: () => ['https://gb', 'key'] }),
}));
// next/dynamic as Next runs it: `ssr: false` draws its `loading` on the server and in the first browser render; the
// card's `ssr: true` chunk is preloaded before hydration (Next does this for every chunk the server rendered).
jest.mock('next/dynamic', () => (loader: () => unknown, opts?: { ssr?: boolean; loading?: () => unknown }) => {
  const src = String(loader);
  if (opts?.ssr !== false && src.includes('doctorCardV2/doctorCardV2')) {
    return require('./doctorCardV2').DoctorCardV2;
  }
  const Loading = () => (opts?.loading ? (opts.loading as () => React.ReactElement)() : null);
  return Loading;
});

__setCardExpStart('2026-11-10T10:00:00+03:30');
const IN = Date.parse('2026-11-10T10:00:00+03:30') + 30 * 60 * 1000;

const BOTH = [
  { title: 'ویزیت آنلاین', top_title: 'اولین نوبت: امروز', url: 'https://www.paziresh24.com/factor/v2/dr-a/97a1e2e8-adfa-4f56-9271-4c0c8b481777/' },
  { title: 'نوبت‌دهی', top_title: '', url: '/dr/dr-a/' },
];
// one outlined button with nothing above it: risman is asked for it (here the server already knows: external)
const ONE_RISMAN = [{ title: 'نوبت‌دهی', top_title: '', outline: true, url: '/dr/dr-b/' }];
const CENTERS = [{ id: '1', name: 'مطب', city_name: 'تهران', center_type: 1 }];

const page = (ssr: CardSsr | null) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, enabled: false } } })}>
    <CardSsrContext.Provider value={ssr}>
      <div>
        <ProductCard slug="dr-a" searchCardId="a1" title="دکتر الف" actionButtons={BOTH as any} centers={CENTERS as any} />
        <ProductCard slug="dr-b" searchCardId="b1" title="دکتر ب" actionButtons={ONE_RISMAN as any} centers={CENTERS as any} />
      </div>
    </CardSsrContext.Provider>
  </QueryClientProvider>
);

const SSR: CardSsr = {
  arm: 'design1',
  qa: false,
  risman: { b1: { doctorId: 'b1', destination: { url: 'https://ext.example/b', 'btn-text': 'نوبت در سامانه‌ی دیگر', platform: 'x' } } },
  factorModalSlugs: [],
  phoneCall: { 'dr-a': true },
  presence: { 'dr-a': { slug: 'dr-a', online: false, last_seen: '۳ ساعت پیش آنلاین بوده' }, 'dr-b': null },
};

let fetchMock: jest.Mock;
beforeEach(() => {
  __resetRismanCache();
  __resetDoctorCardV2Flag();
  __resetDoctorCardLiveFlag();
  __resetDoctorPresenceCache();
  __resetCardArm();
  window.localStorage.clear();
  [CARD_ARM_ATTR, CARD_READY_ATTR, CARD_SSR_ATTR, 'data-dcard-entry'].forEach(a => document.documentElement.removeAttribute(a));
  fetchMock = jest.fn(() => Promise.resolve({ ok: true, json: async () => [] }));
  (global as unknown as { fetch: unknown }).fetch = fetchMock;
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({ matches: false, media: query, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined, dispatchEvent: () => false, onchange: null }),
  });
  jest.spyOn(Date, 'now').mockReturnValue(IN);
});
afterEach(() => jest.restoreAllMocks());

const hydrate = async (html: string, ssr: CardSsr | null) => {
  const host = document.createElement('div');
  host.innerHTML = html;
  document.body.appendChild(host);
  const before = host.innerHTML;
  const recoverable: unknown[] = [];
  const errors = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  let root: ReturnType<typeof hydrateRoot> | undefined;
  await act(async () => {
    root = hydrateRoot(host, page(ssr), { onRecoverableError: e => recoverable.push(e) });
  });
  await act(() => new Promise(r => setTimeout(r, 50)));
  const hydrationErrors = errors.mock.calls.filter(c => /hydrat|did not match|server HTML/i.test(String(c[0])));
  errors.mockRestore();
  return { host, before, recoverable, hydrationErrors, unmount: () => act(() => root?.unmount()) };
};

describe('a page the server drew in a design arm', () => {
  // jsdom has a window even while «the server» renders: mark <html> as the pre-paint script does in the browser
  const asDrawnByServer = () => {
    document.documentElement.setAttribute(CARD_ARM_ATTR, 'design1');
    document.documentElement.setAttribute(CARD_SSR_ATTR, 'design1');
    document.documentElement.setAttribute(CARD_READY_ATTR, '');
  };
  it('holds the new cards in its HTML, the external card already in its final shape', () => {
    asDrawnByServer();
    const html = renderToString(page(SSR));
    const box = document.createElement('div');
    box.innerHTML = html;
    expect(box.querySelectorAll('[data-doctor-card-v2]')).toHaveLength(2);
    expect(box.querySelector('[data-card-placeholder]')).toBeNull(); // no pending box
    expect(box.textContent).toContain('نوبت در سامانه‌ی دیگر'); // risman's answer from the server
    expect(box.textContent).toContain('تلفنی'); // the doctor's channels, read by the server
    expect(box.textContent).toContain('اولین نوبت:'); // every doctor: the search time, not presence (Mohammad 2026-11-16)
    expect(box.textContent).not.toContain('…'); // no placeholder waiting to be filled
  });

  it('hydrates the same cards: no mismatch, nothing redrawn, no risman request', async () => {
    // what the pre-paint script sets on a page the server drew in design 1
    asDrawnByServer();
    const html = renderToString(page(SSR));
    __resetCardArm(); // a fresh page load: the browser reads its arm again while hydrating
    const r = await hydrate(html, SSR);
    expect(r.recoverable).toEqual([]);
    expect(r.hydrationErrors).toEqual([]);
    expect(r.host.querySelectorAll('[data-doctor-card-v2]')).toHaveLength(2);
    expect(r.host.textContent).toContain('نوبت در سامانه‌ی دیگر');
    expect(fetchMock.mock.calls.filter(c => String(c[0]).includes('risman'))).toHaveLength(0);
    expect(r.host.textContent).toContain('تلفنی');
    // nothing on the cards changed after hydration and effects (the text the visitor reads is the server's, exactly)
    const cardsText = (root: Element) => Array.from(root.querySelectorAll('[data-doctor-card-v2]')).map(c => c.textContent);
    const before = document.createElement('div');
    before.innerHTML = html;
    expect(cardsText(r.host)).toEqual(cardsText(before));
    expect(document.documentElement.hasAttribute(CARD_READY_ATTR)).toBe(true); // nothing was ever hidden
    await r.unmount();
  });
});

describe('everyone else', () => {
  it('no server decision: today’s card in the HTML and after hydration, no new card anywhere', async () => {
    const html = renderToString(page(null));
    expect(html).not.toContain('data-doctor-card-v2');
    document.documentElement.setAttribute(CARD_ARM_ATTR, '');
    document.documentElement.setAttribute(CARD_READY_ATTR, '');
    const r = await hydrate(html, null);
    expect(r.recoverable).toEqual([]);
    expect(r.host.querySelector('[data-doctor-card-v2]')).toBeNull();
    expect(r.host.querySelectorAll('[data-doctor-slug]').length).toBeGreaterThanOrEqual(2);
    await r.unmount();
  });

  it('an entry page load (in an arm, but the server did not draw it): today’s card, never switched', async () => {
    const html = renderToString(page(null));
    document.documentElement.setAttribute(CARD_ARM_ATTR, 'design2');
    document.documentElement.setAttribute('data-dcard-entry', '');
    document.documentElement.setAttribute(CARD_READY_ATTR, '');
    const r = await hydrate(html, null);
    await act(() => new Promise(res => setTimeout(res, 300)));
    expect(r.host.querySelector('[data-doctor-card-v2]')).toBeNull();
    expect(r.host.querySelector('[data-card-placeholder]')).toBeNull();
    await r.unmount();
  });
});
