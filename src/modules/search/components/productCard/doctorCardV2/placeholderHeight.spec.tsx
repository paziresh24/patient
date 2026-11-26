/**
 * @jest-environment jsdom
 * @jest-environment-options {"url": "https://www.paziresh24.com/s/tehran/"}
 */
/**
 * «نمایش نتایج بیشتر» / a client visit: from the fourth card on, a card is a placeholder until its frame (useProgressiveMount).
 * The placeholder holds the height of the cards already drawn on this screen (cardHeight.ts), not a fixed 325px, so the list
 * (and the SEO box under it) does not jump up as each card replaces its placeholder.
 */
import ProductCard from '.plasmic/ProductCard';
import { __resetProgressiveMount, markHydrated } from '@/common/hooks/useProgressiveMount';
import { __resetDoctorPresenceCache } from '@/modules/search/hooks/useDoctorPresence';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act } from '@testing-library/react';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { __resetCardHeights } from '../cardHeight';
import { __resetDoctorCardLiveFlag, __resetDoctorCardV2Flag } from './config';
import { CARD_ARM_ATTR, CARD_READY_ATTR, CARD_SSR_ATTR, __resetCardArm } from './experiment';
import { __resetRismanCache } from './gate';

jest.mock('next/router', () => ({ useRouter: () => ({ query: {} }) }));
jest.mock('@growthbook/growthbook-react', () => ({
  ...jest.requireActual('@growthbook/growthbook-react'),
  useFeatureValue: (_id: string, fallback: unknown) => fallback,
  useGrowthBook: () => ({ ready: false, getApiInfo: () => ['https://gb', 'key'] }),
}));
jest.mock('next/dynamic', () => (_loader: () => unknown, opts?: { loading?: () => unknown }) => {
  const Loading = () => (opts?.loading ? (opts.loading as () => React.ReactElement)() : null);
  return Loading;
});

type Entry = { target: Element; borderBoxSize?: { blockSize: number }[]; contentRect: { height: number } };
let report: (entries: Entry[]) => void = () => undefined;
const observed = new Set<Element>();
class FakeResizeObserver {
  constructor(cb: (entries: Entry[]) => void) {
    report = cb;
  }
  observe(el: Element) {
    observed.add(el);
  }
  unobserve(el: Element) {
    observed.delete(el);
  }
  disconnect() {
    observed.clear();
  }
}

const BUTTONS = [{ title: 'نوبت‌دهی', top_title: '', url: '/dr/dr-x/' }];
const list = (from: number, n: number) =>
  Array.from({ length: n }, (_, i) => (
    <ProductCard key={from + i} slug={`dr-${from + i}`} searchCardId={`c${from + i}`} title={`دکتر ${from + i}`} actionButtons={BUTTONS as any} />
  ));
const page = (cards: React.ReactNode) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, enabled: false } } })}>
    {/* the search results list (PlasmicSearchResults' card stack; its bare class name under Jest) */}
    <div className="resultCardsVerticalStack2">{cards}</div>
  </QueryClientProvider>
);

beforeEach(() => {
  (global as unknown as { ResizeObserver: unknown }).ResizeObserver = FakeResizeObserver;
  observed.clear();
  __resetCardHeights();
  __resetProgressiveMount();
  __resetRismanCache();
  __resetDoctorCardV2Flag();
  __resetDoctorCardLiveFlag();
  __resetDoctorPresenceCache();
  __resetCardArm();
  [CARD_ARM_ATTR, CARD_READY_ATTR, CARD_SSR_ATTR].forEach(a => document.documentElement.removeAttribute(a));
  // today's card on this page load (empty mark: another host, a preview): the placeholder of today's card
  document.documentElement.setAttribute(CARD_ARM_ATTR, '');
  document.documentElement.setAttribute(CARD_READY_ATTR, '');
  (global as unknown as { fetch: unknown }).fetch = jest.fn(() => Promise.resolve({ ok: true, json: async () => [] }));
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({ matches: false, media: query, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined, dispatchEvent: () => false, onchange: null }),
  });
});

const placeholderHeights = (host: Element) =>
  Array.from(host.querySelectorAll<HTMLElement>('[data-card-placeholder]')).map(el => el.style.minHeight);

it('the cards after the first three hold the height of the cards already drawn, not 325px', () => {
  // the frames are held still: a placeholder is upgraded to its card one per frame (rAF + timeout), never inside this test
  jest.useFakeTimers();
  try {
    markHydrated(); // a client render: the first three cards mount, the rest are placeholders until their frame
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);
    act(() => root.render(page(list(0, 5))));
    // nothing drawn on this screen yet: the old height
    expect(placeholderHeights(host)).toEqual(['325px', '325px']);
    // the drawn cards are measured (their root), and they are 200px tall
    const drawn = Array.from(host.querySelectorAll('[data-doctor-slug]'));
    expect(drawn.length).toBe(3);
    drawn.forEach(card => expect(observed.has(card)).toBe(true));
    report(drawn.map(target => ({ target, borderBoxSize: [{ blockSize: 200 }], contentRect: { height: 200 } })));
    // «نمایش نتایج بیشتر»: five more cards in a new pass (the pass budget resets in a timeout after the commit)
    act(() => { jest.advanceTimersByTime(1); });
    act(() => root.render(page([...list(0, 5), ...list(5, 5)])));
    const fresh = placeholderHeights(host);
    expect(fresh.length).toBeGreaterThan(0);
    expect(new Set(fresh)).toEqual(new Set(['200px']));
    act(() => root.unmount());
    // an unmounted card is not followed any more
    drawn.forEach(card => expect(observed.has(card)).toBe(false));
    host.remove();
  } finally {
    jest.useRealTimers();
  }
});
