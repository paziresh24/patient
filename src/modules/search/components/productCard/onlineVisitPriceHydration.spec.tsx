/**
 * @jest-environment jsdom
 * @jest-environment-options {"url": "https://www.paziresh24.com/s/tehran/psychiatry/"}
 */
/**
 * The «ویزیت آنلاین: …» price line built from `consult_services` (no explicit `price`): the server cannot draw it (no
 * `window`), so the first browser render must not draw it either — otherwise React reports #418/#423 and re-renders the
 * whole /s/* page on the client (live 2026-11-23, every page with such a card). It appears right after hydration, and a card mounted later has it on its first render.
 */
import { act } from '@testing-library/react';
import React from 'react';
import { hydrateRoot } from 'react-dom/client';
import { useHydrated } from '@/common/hooks/useHydrated';
import { onlineVisitPriceLabel } from './onlineVisitPrice';

Object.assign(global, { TextEncoder: require('util').TextEncoder, TextDecoder: require('util').TextDecoder });
const { renderToString } = require('react-dom/server') as typeof import('react-dom/server');

const ITEM = { consult_services: [{ free_price: '4900000' }], expertises: [] };
// the way the list calls it (PlasmicSearchResults / landingRows): a TypeError means «no price line»
const priceOf = (ready: boolean) => {
  try {
    return onlineVisitPriceLabel(ITEM, false, ready);
  } catch (e) {
    if (e instanceof TypeError) return undefined;
    throw e;
  }
};
const Card = ({ gate }: { gate: boolean }) => {
  const mounted = useHydrated();
  const price = priceOf(gate ? mounted : true);
  return <div>{price ? <span data-price>{price}</span> : null}</div>;
};

const hydrate = async (gate: boolean) => {
  // the server: no window ⇒ the fallback throws ⇒ no price line
  const win = (globalThis as { window?: unknown }).window;
  let html = '';
  try {
    delete (globalThis as { window?: unknown }).window;
    html = renderToString(<Card gate={gate} />);
  } finally {
    (globalThis as { window?: unknown }).window = win;
  }
  const host = document.createElement('div');
  host.innerHTML = html;
  document.body.appendChild(host);
  const recoverable: unknown[] = [];
  const errors = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  await act(async () => {
    hydrateRoot(host, <Card gate={gate} />, { onRecoverableError: e => recoverable.push(e) });
  });
  const mismatch = errors.mock.calls.filter(c => /hydrat|did not match|server HTML/i.test(String(c[0]))).length + recoverable.length;
  errors.mockRestore();
  return { html, host, mismatch };
};

describe('online-visit price line and hydration', () => {
  it('the server draws no fallback price line', async () => {
    expect((await hydrate(true)).html).not.toContain('data-price');
  });
  it('gated on mount: hydration matches, and the price appears right after', async () => {
    const r = await hydrate(true);
    expect(r.mismatch).toBe(0);
    expect(r.host.querySelector('[data-price]')?.textContent).toContain('ویزیت آنلاین');
  });
  it('without the gate (as before): the browser\'s first render differs from the server', async () => {
    expect((await hydrate(false)).mismatch).toBeGreaterThan(0);
  });
  it('a card mounted after the page hydrated (client navigation, rows fetched later) has the price on its first render', () => {
    const firstRenders: (string | undefined)[] = [];
    const Late = () => {
      const price = priceOf(useHydrated());
      if (firstRenders.length === 0) firstRenders.push(price);
      return <span>{price}</span>;
    };
    const host = document.createElement('div');
    document.body.appendChild(host);
    act(() => {
      require('react-dom/client').createRoot(host).render(<Late />);
    });
    expect(firstRenders[0]).toBeTruthy();
  });
  it('an explicit price is drawn by the server and the browser alike (not gated)', () => {
    expect(String(onlineVisitPriceLabel({ price: '۴۹۰٬۰۰۰ تومان' }, false, false))).toContain('۴۹۰٬۰۰۰');
  });
});
