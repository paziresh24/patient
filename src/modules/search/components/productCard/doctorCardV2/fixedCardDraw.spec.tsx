/**
 * @jest-environment jsdom
 * @jest-environment-options {"url": "https://www.paziresh24.com/s/tehran/"}
 */
/**
 * The fixed card (experiment.ts `cardFixed()`, owner 2026-11-22): the server draws ONE card, «زیرِ هم» with the blue ring,
 * for every visitor; the browser hydrates the very same cards (no mismatch, no redraw, no two-card copy). GrowthBook still
 * loading never holds a card: the factor-modal list is in the code (`FACTOR_MODAL_SLUGS`).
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
import { CARD_RING_ATTR, cardFixed } from './experiment';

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
  // the card's chunk is already loaded here (in the browser it arrives with the page's other chunks): what is tested is
  // that nothing ELSE (GrowthBook, a hidden list, a failsafe) holds the card
  if (src.includes('doctorCardV2/doctorCardV2')) {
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
  arm: 'design2',
  qa: false,
  ring: 'blue',
  fixed: true,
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

describe('the fixed card on a page the server drew', () => {
  const asDrawnByServer = () => {
    document.documentElement.setAttribute(CARD_ARM_ATTR, 'design2');
    document.documentElement.setAttribute(CARD_SSR_ATTR, 'design2');
    document.documentElement.setAttribute(CARD_RING_ATTR, 'blue');
    document.documentElement.setAttribute(CARD_READY_ATTR, '');
  };
  afterEach(() => document.documentElement.removeAttribute(CARD_RING_ATTR));

  it('is on', () => expect(cardFixed()).toEqual({ arm: 'design2', ring: 'blue' }));

  it('ONE card per doctor in the HTML, «زیرِ هم», no two-card copy, no pending box', () => {
    asDrawnByServer();
    const html = renderToString(page(SSR));
    const box = document.createElement('div');
    box.innerHTML = html;
    const cards = box.querySelectorAll('[data-doctor-card-v2]');
    expect(cards).toHaveLength(2);
    cards.forEach(c => expect(c.getAttribute('data-doctor-card-v2')).toBe('stack'));
    expect(html).not.toContain('data-dcard-dual-box');
    expect(box.querySelector('[data-card-placeholder]')).toBeNull();
    // today's card is not in the page as well (only the new one per doctor)
    expect(box.querySelectorAll('[data-doctor-slug]')).toHaveLength(2);
  });

  it('hydrates the same cards: no mismatch, nothing redrawn', async () => {
    asDrawnByServer();
    const html = renderToString(page(SSR));
    __resetCardArm();
    const r = await hydrate(html, SSR);
    expect(r.recoverable).toEqual([]);
    expect(r.hydrationErrors).toEqual([]);
    const cardsText = (root: Element) => Array.from(root.querySelectorAll('[data-doctor-card-v2]')).map(c => c.textContent);
    const before = document.createElement('div');
    before.innerHTML = html;
    expect(cardsText(r.host)).toEqual(cardsText(before));
    expect(r.host.querySelector('[data-card-placeholder]')).toBeNull();
    await r.unmount();
  });
});

describe('the fixed card on a search reached inside the site (drawn in the browser)', () => {
  it('drawn at once although GrowthBook is still loading (no wait for the factor-modal list), list shown at once', async () => {
    const { createRoot } = require('react-dom/client') as typeof import('react-dom/client');
    const host = document.createElement('div');
    document.body.appendChild(host);
    const r = createRoot(host);
    await act(async () => r.render(page(null)));
    expect(host.querySelectorAll('[data-doctor-card-v2="stack"]')).toHaveLength(2);
    expect(host.querySelector('[data-card-placeholder]')).toBeNull();
    expect(document.documentElement.getAttribute(CARD_ARM_ATTR)).toBe('design2');
    expect(document.documentElement.hasAttribute(CARD_READY_ATTR)).toBe(true);
    await act(async () => r.unmount());
  });
});
