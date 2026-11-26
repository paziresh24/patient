/**
 * @jest-environment jsdom
 * @jest-environment-options {"url": "https://www.paziresh24.com/s/tehran/cardiovascular/"}
 */
/**
 * Full rollout of «زیرِ هم» (owner 2026-11-24): one copy of the page for everyone on www, the design drawn by the server,
 * the browser draws the very same cards (no mismatch), a search reached inside the app draws the design too, nothing is
 * written into the visitor's cookies, every search event says `design2`. Today's card stays where it was: a card with
 * no design state, the chatbot, a promoted card without an online visit, a card without a slug (DR-56 landing rows).
 */
import ProductCard from '.plasmic/ProductCard';
import { __resetDoctorPresenceCache } from '@/modules/search/hooks/useDoctorPresence';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act } from '@testing-library/react';
import React from 'react';
import { hydrateRoot } from 'react-dom/client';
import { CardExperimentPrePaint, CardSsrContext, __resetCardSessionTag, cardArmTag, cardRingTag, currentCardView, tagCardSession, type CardSsr } from './cardExperimentClient';
import { __resetDoctorCardLiveFlag, __resetDoctorCardV2Flag } from './config';
import { CARD_ARM_ATTR, CARD_READY_ATTR, CARD_RING_ATTR, CARD_SSR_ATTR, OLD_CARD_COOKIES, __resetCardArm, cardArmScript } from './experiment';
import { __resetRismanCache } from './gate';
import { cardSsrFor } from './ssr';

Object.assign(global, { TextEncoder: require('util').TextEncoder, TextDecoder: require('util').TextDecoder });
const { renderToString } = require('react-dom/server') as typeof import('react-dom/server');

jest.mock('next/router', () => ({ useRouter: () => ({ query: {} }) }));
jest.mock('@growthbook/growthbook-react', () => ({
  ...jest.requireActual('@growthbook/growthbook-react'),
  useFeatureValue: (_id: string, fallback: unknown) => fallback,
  useGrowthBook: () => ({ ready: false, getApiInfo: () => ['https://gb', 'key'] }),
}));
jest.mock('next/dynamic', () => (loader: () => unknown, opts?: { ssr?: boolean; loading?: () => unknown }) => {
  const src = String(loader);
  if (src.includes('doctorCardV2/doctorCardV2')) return require('./doctorCardV2').DoctorCardV2;
  const Loading = () => (opts?.loading ? (opts.loading as () => React.ReactElement)() : null);
  return Loading;
});

const BOTH = [
  { title: 'ویزیت آنلاین', top_title: 'اولین نوبت: امروز', url: 'https://www.paziresh24.com/factor/v2/dr-a/97a1e2e8-adfa-4f56-9271-4c0c8b481777/' },
  { title: 'نوبت‌دهی', top_title: '', url: '/dr/dr-a/' },
];
const IN_PERSON = [{ title: 'نوبت‌دهی', top_title: '', url: '/dr/dr-b/' }];
const CENTERS = [{ id: '1', name: 'مطب', city_name: 'تهران', center_type: 1 }];
const searchData = {
  search: {
    result: [
      { _id: 'a1', slug: 'dr-a', url: { destination: '/dr/dr-a/' }, actions: BOTH },
      { _id: 'b1', slug: 'dr-b', url: { destination: '/dr/dr-b/' }, actions: IN_PERSON },
    ],
  },
};

const cards = (
  <>
    <ProductCard slug="dr-a" searchCardId="a1" title="دکتر الف" actionButtons={BOTH as any} centers={CENTERS as any} />
    <ProductCard slug="dr-b" searchCardId="b1" title="دکتر ب" actionButtons={IN_PERSON as any} centers={CENTERS as any} />
  </>
);
const page = (ssr: CardSsr | null, children: React.ReactNode = cards) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, enabled: false } } })}>
    <CardSsrContext.Provider value={ssr}>
      <CardExperimentPrePaint />
      <div className="resultCardsVerticalStack2">{children}</div>
    </CardSsrContext.Provider>
  </QueryClientProvider>
);

const serverSsr = () =>
  cardSsrFor({
    host: 'www.paziresh24.com',
    query: {},
    searchData,
    factorModalSlugs: [],
    get: async () => null,
    channels: async () => [],
    presence: async () => [],
  }) as Promise<CardSsr>;

const clearCookies = () =>
  document.cookie.split(';').forEach(c => {
    const n = c.split('=')[0].trim();
    if (n) document.cookie = `${n}=; path=/; max-age=0`;
  });
const width = (w: number) => {
  Object.defineProperty(window, 'innerWidth', { writable: true, value: w });
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => {
      const min = /min-width:\s*(\d+)px/.exec(query);
      const max = /max-width:\s*(\d+)px/.exec(query);
      const fine = /pointer:\s*fine|hover:\s*hover/.test(query);
      const matches = (!min || w >= +min[1]) && (!max || w <= +max[1]) && (!fine || w >= 1024);
      return { matches, media: query, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined, dispatchEvent: () => false, onchange: null };
    },
  });
};

beforeEach(() => {
  __resetRismanCache();
  __resetDoctorCardV2Flag();
  __resetDoctorCardLiveFlag();
  __resetDoctorPresenceCache();
  __resetCardArm();
  __resetCardSessionTag();
  delete (window as unknown as { clarity?: unknown }).clarity;
  window.localStorage.clear();
  clearCookies();
  Array.from(document.documentElement.attributes)
    .filter(a => a.name.startsWith('data-dcard'))
    .forEach(a => document.documentElement.removeAttribute(a.name));
  (global as unknown as { fetch: unknown }).fetch = jest.fn(() => Promise.resolve({ ok: true, json: async () => [] }));
  width(390);
});
afterEach(() => jest.restoreAllMocks());

/** what the browser does with the server's HTML: run its inline script (the pre-paint), then hydrate */
const load = async (html: string, ssr: CardSsr | null) => {
  const host = document.createElement('div');
  host.innerHTML = html;
  document.body.appendChild(host);
  const script = host.querySelector('script');
  // eslint-disable-next-line no-new-func
  if (script) new Function(script.textContent ?? '')();
  const recoverable: unknown[] = [];
  const errors = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  let root: ReturnType<typeof hydrateRoot> | undefined;
  await act(async () => {
    root = hydrateRoot(host, page(ssr), { onRecoverableError: e => recoverable.push(e) });
  });
  await act(() => new Promise(r => setTimeout(r, 50)));
  const hydrationErrors = errors.mock.calls.filter(c => /hydrat|did not match|server HTML|#418|#423/i.test(String(c[0])));
  errors.mockRestore();
  return { host, recoverable, hydrationErrors, unmount: () => act(() => root?.unmount()) };
};

describe('server: one copy, the design for everyone', () => {
  it('cardSsrFor on www: design2, blue, no two-card copy, no user', async () => {
    const ssr = await serverSsr();
    expect(ssr).toMatchObject({ arm: 'design2', ring: 'blue', qa: false });
    expect(ssr).not.toHaveProperty('dual');
    expect(ssr).not.toHaveProperty('gb');
    expect(ssr).not.toHaveProperty('uid');
  });
  it('another host or a preview link in the URL: null (today’s card)', async () => {
    const base = { searchData, factorModalSlugs: [], get: async () => null, channels: async () => [], presence: async () => [] };
    expect(await cardSsrFor({ ...base, host: 'dr.example-center.ir', query: {} })).toBeNull();
    expect(await cardSsrFor({ ...base, host: 'www.paziresh24.com', query: { visit_price_preview: '1' } })).toBeNull();
  });
  it('the HTML holds one card per result, every one the new card, and no two-card boxes', async () => {
    const ssr = await serverSsr();
    const html = renderToString(page(ssr));
    expect(html).not.toContain('data-dcard-dual-box');
    const box = document.createElement('div');
    box.innerHTML = html;
    expect(box.querySelectorAll('[data-doctor-slug]')).toHaveLength(2);
    expect(box.querySelectorAll('[data-doctor-card-v2]')).toHaveLength(2);
    expect(box.querySelector(`[${CARD_SSR_ATTR}]`)?.getAttribute(CARD_SSR_ATTR)).toBe('design2');
  });
});

describe('browser: the page load', () => {
  it.each([
    ['phone', 390],
    ['tablet', 768],
    ['desktop', 1440],
  ])('%s: hydrates the very same cards (no mismatch), shown at once, design2 blue, no cookie written', async (_n, w) => {
    width(w);
    const ssr = await serverSsr();
    const html = renderToString(page(ssr));
    __resetCardArm();
    const r = await load(html, ssr);
    expect(r.recoverable).toEqual([]);
    expect(r.hydrationErrors).toEqual([]);
    expect(r.host.querySelectorAll('[data-doctor-card-v2]')).toHaveLength(2);
    expect(document.documentElement.getAttribute(CARD_ARM_ATTR)).toBe('design2');
    expect(document.documentElement.getAttribute(CARD_RING_ATTR)).toBe('blue');
    expect(document.documentElement.hasAttribute(CARD_READY_ATTR)).toBe(true);
    expect(document.cookie).not.toMatch(/dcard_/);
    expect(cardArmTag()).toBe('design2');
    expect(cardRingTag()).toBe('blue');
    await r.unmount();
  });

  it('old rollout cookies are removed once by the pre-paint script; nothing else is written', () => {
    document.cookie = 'dcard_arm=control.x; path=/';
    document.cookie = 'dcard_gb=control.abc; path=/';
    document.cookie = 'dcard_ring=grey.abc; path=/';
    document.cookie = 'dcard_desk=80; path=/';
    document.cookie = 'terminal_id=t1; path=/';
    new Function(cardArmScript())(); // eslint-disable-line no-new-func
    OLD_CARD_COOKIES.forEach(n => expect(document.cookie).not.toContain(`${n}=`));
    expect(document.cookie).toContain('terminal_id=t1');
    // no marker (another host, a preview link): today's card for this page load, the list shown
    expect(document.documentElement.getAttribute(CARD_ARM_ATTR)).toBe('');
    expect(document.documentElement.hasAttribute(CARD_READY_ATTR)).toBe(true);
    expect(currentCardView().arm).toBeNull();
  });
});

describe('browser: a search reached inside the app (no server marker)', () => {
  it.each([
    ['phone', 390],
    ['desktop', 1440],
  ])('%s: the design, blue, without any cookie; events say design2', (_n, w) => {
    width(w);
    localStorage.setItem('doctor-home-device', '1'); // a doctor's device: the design too (owner 2026-11-24)
    expect(currentCardView().arm).toBe('design2');
    expect(document.documentElement.getAttribute(CARD_RING_ATTR)).toBe('blue');
    expect(cardArmTag()).toBe('design2');
    expect(cardRingTag()).toBe('blue');
    expect(document.cookie).not.toMatch(/dcard_/);
  });
  it('a preview opened in this browser: today’s card', () => {
    localStorage.setItem('visit_price_preview', '1');
    expect(currentCardView().arm).toBeNull();
    expect(cardArmTag()).toBeNull();
  });
});

describe('today’s card stays where it was', () => {
  it('the chatbot, a promoted card without an online visit, and a card without a slug (DR-56 landing rows) keep today’s card', async () => {
    const ssr = await serverSsr();
    const others = (
      <>
        <ProductCard title="چت‌بات" recordType="application.chatbot" actionButtons={BOTH as any} centers={CENTERS as any} {...({} as any)} />
        <ProductCard
          slug="dr-p"
          title="پیشنهادی"
          topBadge={[{ title: 'پیشنهاد' }] as any}
          actionButtons={IN_PERSON as any}
          centers={CENTERS as any}
          url={{ destination: '/dr/dr-p/' } as any}
        />
        <ProductCard title="ردیفِ لندینگ" actionButtons={BOTH as any} centers={CENTERS as any} url={{ destination: '/dr/dr-l/' } as any} />
      </>
    );
    const html = renderToString(page(ssr, others));
    const box = document.createElement('div');
    box.innerHTML = html;
    expect(box.querySelectorAll('[data-doctor-card-v2]')).toHaveLength(0);
  });
});

describe('Clarity: every search page view with the card keeps its recording (was part of card_exp_view)', () => {
  it('tags the session design2 and upgrades it, once per search page view', () => {
    const clarity = jest.fn();
    (window as unknown as { clarity: unknown }).clarity = clarity;
    tagCardSession('q1:/s/tehran/cardiovascular/');
    tagCardSession('q1:/s/tehran/cardiovascular/'); // a re-render of the same view: nothing again
    expect(clarity.mock.calls).toEqual([
      ['set', 'doctor_card_arm', 'design2'],
      ['event', 'doctor_card_design2'],
      ['upgrade', 'doctor_card_rollout'],
    ]);
    tagCardSession('q2:/s/tehran/cardiovascular/?page=2'); // the next search of the visit
    expect(clarity.mock.calls.filter(c => c[0] === 'upgrade')).toHaveLength(2);
  });
  it('a view without the card (a preview in this browser) is not tagged; no Clarity on the page never throws', () => {
    const clarity = jest.fn();
    (window as unknown as { clarity: unknown }).clarity = clarity;
    localStorage.setItem('visit_price_preview', '1');
    tagCardSession('q1:/s/');
    expect(clarity).not.toHaveBeenCalled();
    localStorage.clear();
    delete (window as unknown as { clarity?: unknown }).clarity;
    expect(() => tagCardSession('q3:/s/')).not.toThrow();
  });
});

describe('a preview browser (other people\'s previews): today\'s card on the page load and on later searches, like main', () => {
  it.each([
    ['cookie visit_price_preview=on', () => (document.cookie = 'visit_price_preview=on; path=/')],
    ['localStorage visit_price_preview', () => localStorage.setItem('visit_price_preview', '1')],
    ['localStorage doctor_card_v2', () => localStorage.setItem('doctor_card_v2', '1')],
  ])('%s: the server-drawn page is redrawn once after hydration as today\'s card (no hydration error)', async (_n, open) => {
    const ssr = await serverSsr();
    const html = renderToString(page(ssr));
    __resetCardArm();
    open();
    const r = await load(html, ssr);
    expect(r.recoverable).toEqual([]);
    expect(r.hydrationErrors).toEqual([]);
    expect(r.host.querySelectorAll('[data-doctor-card-v2]')).toHaveLength(0);
    expect(currentCardView().arm).toBeNull();
    expect(cardArmTag()).toBeNull();
    await r.unmount();
  });
  it('the next search inside the site in the same preview browser: today\'s card too', async () => {
    const ssr = await serverSsr();
    const html = renderToString(page(ssr));
    __resetCardArm();
    localStorage.setItem('visit_price_preview', '1');
    const r = await load(html, ssr);
    window.history.pushState({}, '', '/s/tehran/dermatology/');
    expect(currentCardView().arm).toBeNull();
    window.history.pushState({}, '', '/s/tehran/cardiovascular/');
    await r.unmount();
  });
  it('a visitor without a preview: the cards drawn by the server are never replaced after hydration (zero redraw)', async () => {
    const ssr = await serverSsr();
    const html = renderToString(page(ssr));
    __resetCardArm();
    const host = document.createElement('div');
    host.innerHTML = html;
    document.body.appendChild(host);
    const script = host.querySelector('script');
    // eslint-disable-next-line no-new-func
    if (script) new Function(script.textContent ?? '')();
    const before = Array.from(host.querySelectorAll('[data-doctor-card-v2]'));
    const removed: Node[] = [];
    const mo = new MutationObserver(list => list.forEach(m => m.removedNodes.forEach(n => removed.push(n))));
    mo.observe(host, { childList: true, subtree: true });
    let root: ReturnType<typeof hydrateRoot> | undefined;
    await act(async () => {
      root = hydrateRoot(host, page(ssr));
    });
    await act(() => new Promise(res => setTimeout(res, 50)));
    mo.disconnect();
    const after = Array.from(host.querySelectorAll('[data-doctor-card-v2]'));
    expect(after).toHaveLength(2);
    after.forEach((el, i) => expect(el).toBe(before[i]));
    expect(removed.filter(n => n.nodeType === 1 && (n as Element).querySelector?.('[data-doctor-card-v2]'))).toEqual([]);
    await act(() => root?.unmount());
  });
});
