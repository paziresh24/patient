/**
 * Shared by centerKeepsTodaysCard.spec.tsx (www, a clinic page) and otherHostKeepsTodaysCard.spec.tsx (a university / clinic
 * site on its own host). Mohammad 2026-11-23: «سایت مراکز و صفحشون که همون قبلی باشه».
 */
import ProductCard from '.plasmic/ProductCard';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import React from 'react';
import { CardSsrContext, CenterCardContext } from './cardExperimentClient';
import { CARD_ARM_ATTR, CARD_GLOBAL_ATTR, CARD_READY_ATTR, CARD_RING_ATTR, CARD_SSR_ATTR, CARD_DUAL_ATTR, cardArmScript } from './experiment';

export const PHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
export const DESKTOP = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36';
const BOTH = [
  { title: 'ویزیت آنلاین', top_title: 'اولین نوبت: امروز', url: 'https://www.paziresh24.com/factor/v2/dr-a/97a1e2e8-adfa-4f56-9271-4c0c8b481777/' },
  { title: 'نوبت‌دهی', top_title: '', url: '/dr/dr-a/' },
];
const CENTERS = [{ id: '1', name: 'مطب', city_name: 'تهران', center_type: 1 }];

/** the clinic page's doctors list as drawn in the browser (no server card decision: the page has none) */
export const drawList = (center: React.ContextType<typeof CenterCardContext> = null) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, enabled: false } } })}>
      <CardSsrContext.Provider value={null}>
        <CenterCardContext.Provider value={center}>
          <div>
            <ProductCard slug="dr-a" searchCardId="a1" title="دکتر الف" url={{ destination: '/dr/dr-a/' } as never} actionButtons={BOTH as never} centers={CENTERS as never} />
          </div>
        </CenterCardContext.Provider>
      </CardSsrContext.Provider>
    </QueryClientProvider>,
  );

/** what a /s/* page load in «زیرِ هم» leaves on <html> before an in-app click to another page */
export const leftBySearch = () => {
  const d = document.documentElement;
  d.setAttribute(CARD_ARM_ATTR, 'design2');
  d.setAttribute(CARD_SSR_ATTR, 'design2');
  d.setAttribute(CARD_GLOBAL_ATTR, '');
  d.setAttribute(CARD_RING_ATTR, 'blue');
  d.setAttribute(CARD_DUAL_ATTR, 'm');
  d.setAttribute(CARD_READY_ATTR, '');
};
export const clearHtml = () =>
  [CARD_ARM_ATTR, CARD_SSR_ATTR, CARD_GLOBAL_ATTR, CARD_RING_ATTR, CARD_DUAL_ATTR, CARD_READY_ATTR, 'data-dcard-entry', 'data-dcard-qa'].forEach(a =>
    document.documentElement.removeAttribute(a),
  );

/** the pre-paint script on a page the server drew with no card decision (a clinic page, any page of another host) */
export const runPrePaint = ({ hostname, ua, cookie = '' }: { hostname: string; ua: string; cookie?: string }) => {
  const attrs: Record<string, string> = {};
  let jar = cookie;
  const doc = {
    get cookie() {
      return jar;
    },
    set cookie(v: string) {
      jar = v;
    },
    referrer: '',
    querySelector: () => null,
    documentElement: {
      hasAttribute: (k: string) => k in attrs,
      setAttribute: (k: string, v: string) => (attrs[k] = v),
      removeAttribute: (k: string) => delete attrs[k],
      getAttribute: (k: string) => attrs[k] ?? null,
    },
  };
  const win = { localStorage: { getItem: () => null }, matchMedia: (q: string) => ({ matches: q.includes('max-width') && ua === PHONE }) };
  // eslint-disable-next-line no-new-func
  new Function('document', 'window', 'location', 'navigator', 'setTimeout', cardArmScript())(doc, win, { hostname, search: '', protocol: 'https:' }, { userAgent: ua }, () => undefined);
  return { attrs, cookie: jar };
};

export const setPhoneLayout = (phone: boolean) =>
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({ matches: phone ? query.includes('max-width') : query.includes('min-width'), media: query, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined, dispatchEvent: () => false, onchange: null }),
  });
