/**
 * @jest-environment jsdom
 * @jest-environment-options {"url": "https://www.paziresh24.com/s/tehran/"}
 */
/**
 * Ring colour split (Mohammad 2026-11-14), on top of the server-drawn page of ssrDraw.spec.tsx.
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
import { CARD_ARM_ATTR, CARD_READY_ATTR, CARD_RING_ATTR, CARD_SSR_ATTR, __resetCardArm, __setCardExpStart } from './experiment';
import { DoctorCardV2 } from './doctorCardV2';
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
        <ProductCard slug="dr-a" searchCardId="a1" title="دکتر الف" avatarVerifiedTick={true as any} actionButtons={BOTH as any} centers={CENTERS as any} />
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
  [CARD_ARM_ATTR, CARD_READY_ATTR, CARD_SSR_ATTR, CARD_RING_ATTR, 'data-dcard-entry'].forEach(a => document.documentElement.removeAttribute(a));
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


const BLUE1 = 'border-[#2b7fff]';
const BLUE2 = 'border-[#4b92ff]';
const GREY = 'border-[#94a3b8]';
const asDrawnByServer = (arm: string, ring?: string) => {
  document.documentElement.setAttribute(CARD_ARM_ATTR, arm);
  document.documentElement.setAttribute(CARD_SSR_ATTR, arm);
  document.documentElement.setAttribute(CARD_READY_ATTR, '');
  // what the pre-paint script copies from the marker
  if (ring) document.documentElement.setAttribute(CARD_RING_ATTR, ring);
};
const ringOf = (root: Element) => root.querySelector('[data-doctor-card-v2] a.relative > div')?.className ?? '';

describe('ring colour on a page the server drew in a design arm', () => {
  for (const [arm, blue] of [
    ['design1', BLUE1],
    ['design2', BLUE2],
  ] as const) {
    for (const ring of ['blue', 'grey', undefined] as const) {
      it(`${arm}, ring ${ring ?? 'none'}: the HTML has it and hydration keeps it (no mismatch, nothing redrawn)`, async () => {
        const ssr: CardSsr = { ...SSR, arm, ...(ring && { ring }) };
        asDrawnByServer(arm, ring);
        const html = renderToString(page(ssr));
        const box = document.createElement('div');
        box.innerHTML = html;
        expect(ringOf(box)).toContain(ring === 'blue' ? blue : GREY);
        expect(ringOf(box)).not.toContain(ring === 'blue' ? GREY : blue);
        __resetCardArm();
        const r = await hydrate(html, ssr);
        expect(r.recoverable).toEqual([]);
        expect(r.hydrationErrors).toEqual([]);
        expect(ringOf(r.host)).toBe(ringOf(box));
        await r.unmount();
      });
    }
  }

  it('control never draws the new card, whatever the ring says', () => {
    asDrawnByServer('control', 'blue');
    const html = renderToString(page({ ...SSR, arm: 'control', ring: 'blue' }));
    expect(html).not.toContain('data-doctor-card-v2');
  });
});

describe('the card itself: only the ring and the tick change', () => {
  const props = { slug: 'dr-a', title: 'دکتر الف', avatarVerifiedTick: true, actionButtons: BOTH as any, centers: CENTERS as any, live: true };
  const html = (over: Record<string, unknown>) =>
    renderToString(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, enabled: false } } })}>
        <DoctorCardV2 {...(props as any)} {...over} />
      </QueryClientProvider>,
    );
  it('no ringTone and grey are byte for byte today’s card', () => {
    for (const variant of ['icon', 'stack']) {
      expect(html({ variant, ringTone: 'grey' })).toBe(html({ variant }));
      expect(html({ variant, ringTone: null })).toBe(html({ variant }));
    }
  });
  it('blue differs from grey only in the ring and tick classes', () => {
    for (const [variant, hex] of [
      ['icon', '#2b7fff'],
      ['stack', '#4b92ff'],
    ]) {
      const grey = html({ variant });
      const blue = html({ variant, ringTone: 'blue' });
      const normalize = (s: string) =>
        s
          .replace(`border-2 border-[${hex}] bg-gradient-to-b from-[#eff6ff] to-[#f1f5f9]`, 'RING')
          .replace('border-2 border-[#94a3b8] bg-[#f8fafc]', 'RING')
          .replace(`bg-[${hex}] text-white`, 'TICK')
          .replace('bg-[#94a3b8] text-white', 'TICK');
      expect(blue).not.toBe(grey);
      expect(normalize(blue)).toBe(normalize(grey));
    }
  });
});
