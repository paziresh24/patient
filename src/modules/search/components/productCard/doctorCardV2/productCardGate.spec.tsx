import ProductCard from '.plasmic/ProductCard';
import { __resetDoctorPresenceCache } from '@/modules/search/hooks/useDoctorPresence';
import { DOCTOR_CARD_V2_SLUGS, __resetDoctorCardV2Flag } from './config';
import { render, waitFor } from '@testing-library/react';
import React from 'react';
import { TextDecoder, TextEncoder } from 'util';

jest.mock('next/router', () => ({ useRouter: () => ({ query: {} }) }));
let mockFactorModal: string[] | null = null;
const mockFeatureReads: string[] = [];
jest.mock('@growthbook/growthbook-react', () => ({
  ...jest.requireActual('@growthbook/growthbook-react'),
  useFeatureValue: (id: string, fallback: unknown) => {
    mockFeatureReads.push(id);
    return id === 'search-online-visit-factor-modal' ? mockFactorModal : fallback;
  },
}));

const BOTH = [
  { title: 'ویزیت آنلاین', top_title: 'پاسخ: آنلاین', url: 'https://www.paziresh24.com/factor/v2/x/97a1e2e8-adfa-4f56-9271-4c0c8b481777/' },
  { title: 'نوبت‌دهی', top_title: '<span>اولین نوبت: <b>فردا</b></span>', url: '/dr/x/' },
];
const SALEHI = 'دکتر-ایوب-صالحی-0';
const EMADIAN = 'دکتر-سیده-لیلا-عمادیان-رضوی-0';

beforeEach(() => {
  mockFactorModal = null;
  mockFeatureReads.length = 0;
  window.localStorage.clear();
  __resetDoctorCardV2Flag();
  __resetDoctorPresenceCache();
  (global as unknown as { fetch: unknown }).fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => [] });
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => false,
      onchange: null,
    }),
  });
});

const v2 = (c: HTMLElement) => c.querySelector('[data-doctor-card-v2]')?.getAttribute('data-doctor-card-v2') ?? null;
const rendered = async (ui: React.ReactElement) => {
  const { container } = render(ui);
  await waitFor(() => expect(container.querySelector('[data-doctor-slug]')).not.toBeNull());
  return container;
};
const kindOf = (c: HTMLElement) => c.querySelector('[data-doctor-card-v2-kind]')?.getAttribute('data-doctor-card-v2-kind') ?? null;
/** the new card is a separate chunk (next/dynamic): wait for it */
const renderedV2 = async (ui: React.ReactElement) => {
  const { container } = render(ui);
  await waitFor(() => expect(container.querySelector('[data-doctor-card-v2]')).not.toBeNull());
  return container;
};
const setSearch = (search: string) => window.history.replaceState(null, '', `/s/${search}`);
const on = (variant: 'text' | 'icon' = 'text') => window.localStorage.setItem('doctor_card_v2', variant);
const settle = () => new Promise(r => setTimeout(r, 50));

describe('ProductCard → new card gate (private: ?doctor_card_v2, off for everyone)', () => {
  afterEach(() => setSearch(''));

  it('no doctor is on for everyone: without the flag every card, the two trial doctors included, is the current card', async () => {
    expect(Object.keys(DOCTOR_CARD_V2_SLUGS)).toEqual([]);
    for (const slug of [SALEHI, EMADIAN, 'dr-other']) {
      const c = await rendered(<ProductCard slug={slug} title="دیگری" actionButtons={BOTH} />);
      await settle();
      expect(v2(c)).toBeNull();
    }
    expect(window.localStorage.getItem('doctor_card_v2')).toBeNull();
  });

  it('?doctor_card_v2=1 turns it on, it stays on without the parameter, and ?doctor_card_v2=0 turns it off for good', async () => {
    setSearch('?doctor_card_v2=1');
    expect(v2(await renderedV2(<ProductCard slug="dr-other" title="دیگری" actionButtons={BOTH} />))).toBe('icon');
    expect(window.localStorage.getItem('doctor_card_v2')).toBe('icon');

    __resetDoctorCardV2Flag();
    setSearch('');
    expect(v2(await renderedV2(<ProductCard slug="dr-other" title="دیگری" actionButtons={BOTH} />))).toBe('icon');

    __resetDoctorCardV2Flag();
    setSearch('?doctor_card_v2=0');
    const off = await rendered(<ProductCard slug="dr-other" title="دیگری" actionButtons={BOTH} />);
    await settle();
    expect(v2(off)).toBeNull();
    expect(window.localStorage.getItem('doctor_card_v2')).toBeNull();
  });

  it('?doctor_card_v2=icon picks the icon variant', async () => {
    on('icon');
    expect(v2(await renderedV2(<ProductCard slug="dr-other" title="دیگری" actionButtons={BOTH} />))).toBe('icon');
  });

  it('Mohammad 2026-11-16: a doctor of the 25% share (new card) sends no presence request and shows «اولین نوبت»; today\'s card still asks', async () => {
    const presenceCalls = () =>
      ((global as unknown as { fetch: jest.Mock }).fetch.mock.calls as unknown[][]).map(a => String(a[0])).filter(u => u.includes('doctor-search-cards'));
    on('icon');
    const c = await renderedV2(<ProductCard slug="dr-c" title="دیگری" actionButtons={BOTH} />);
    await new Promise(r => setTimeout(r, 600)); // past the presence batch window (300ms)
    expect(c.textContent).toContain('اولین نوبت:');
    expect(c.textContent).not.toContain('آخرین بازدید');
    expect(presenceCalls()).toEqual([]);
    window.localStorage.clear();
    __resetDoctorCardV2Flag();
    await rendered(<ProductCard slug="dr-today" title="امروز" actionButtons={BOTH} />);
    await waitFor(() => expect(presenceCalls()).toHaveLength(1));
  });

  it('Mohammad 2026-11-16: a doctor outside the 25% share keeps today\'s «آخرین بازدید» on the new card (presence asked)', async () => {
    const presenceCalls = () =>
      ((global as unknown as { fetch: jest.Mock }).fetch.mock.calls as unknown[][]).map(a => String(a[0])).filter(u => u.includes('doctor-search-cards'));
    on('icon');
    const c = await renderedV2(<ProductCard slug="dr-other" title="دیگری" actionButtons={BOTH} />);
    await waitFor(() => expect(presenceCalls()).toHaveLength(1));
    expect(c.textContent).toContain('ویزیت آنلاینآخرین بازدید'); // the online box keeps today's text (the in-person box has its own «اولین نوبت»)
  });

  it('flag on, a card the design has no state for stays today\'s card and keeps its presence request', async () => {
    const presenceCalls = () =>
      ((global as unknown as { fetch: jest.Mock }).fetch.mock.calls as unknown[][]).map(a => String(a[0])).filter(u => u.includes('doctor-search-cards'));
    on('icon');
    const odd = [BOTH[0], { title: 'نوبت دهی تلفنی', outline: true, url: '/x' }, BOTH[1]];
    const c = await rendered(<ProductCard slug="dr-odd" title="دیگری" actionButtons={odd} />);
    await waitFor(() => expect(presenceCalls()).toHaveLength(1));
    expect(v2(c)).toBeNull();
  });

  it('flag off: no risman request and the current card exactly as before', async () => {
    const outlined = [{ title: 'نوبت‌دهی', outline: true, url: '/dr/x/' }];
    const c = await rendered(<ProductCard slug="dr-other" title="دیگری" actionButtons={outlined} searchCardId="123" />);
    await settle();
    expect(v2(c)).toBeNull();
    const calls = ((global as unknown as { fetch: jest.Mock }).fetch.mock.calls as unknown[][]).map(a => String(a[0]));
    expect(calls.filter(u => u.includes('risman'))).toEqual([]);
  });

  it('flag off: the card does not read the factor-modal GrowthBook value (no new subscription, no re-render for anyone)', async () => {
    const c = await rendered(<ProductCard slug={SALEHI} title="ایوب صالحی" actionButtons={BOTH} />);
    await settle();
    expect(v2(c)).toBeNull();
    expect(mockFeatureReads).not.toContain('search-online-visit-factor-modal');
  });

  it('server render is the same with or without the flag (no SSR or hydration difference)', () => {
    Object.assign(global, { TextEncoder, TextDecoder });
    const { renderToString } = require('react-dom/server') as typeof import('react-dom/server');
    const ui = <ProductCard slug={SALEHI} title="ایوب صالحی" actionButtons={BOTH} />;
    const off = renderToString(ui);
    on();
    setSearch('?doctor_card_v2=1');
    expect(renderToString(ui)).toBe(off);
    expect(off).not.toContain('data-doctor-card-v2');
  });

  it("Mr. Ghane's visit-price preview link (?visit_price_preview=1) alone no longer shows our card: our own links only", async () => {
    window.localStorage.setItem('visit_price_preview', 'on');
    const c = await rendered(<ProductCard slug="dr-other" title="دیگری" actionButtons={BOTH} />);
    await settle();
    expect(v2(c)).toBeNull();
    window.localStorage.removeItem('visit_price_preview');
    document.cookie = 'visit_price_preview=; path=/; max-age=0';
  });

  it('expert state comes from the «کارشناس» name, not from a filled booking button', async () => {
    on();
    const filled = [BOTH[0], { ...BOTH[1], outline: false }];
    expect(
      kindOf(await renderedV2(<ProductCard slug={SALEHI} title="ایوب صالحی" avatarAltText="دکتر ایوب صالحی قلب" actionButtons={filled} />)),
    ).toBe('both');
    expect(
      kindOf(await renderedV2(<ProductCard slug={EMADIAN} title="لیلا" avatarAltText="کارشناس لیلا تغذیه" actionButtons={BOTH} />)),
    ).toBe('expert_both');
  });

  it('with the flag, a card gets the design state its data asks for; unknown shapes keep the current card', async () => {
    on();
    expect(kindOf(await renderedV2(<ProductCard slug={SALEHI} title="ایوب صالحی" actionButtons={[BOTH[1]]} />))).toBe('clinic');
    const other = await rendered(
      <ProductCard slug={SALEHI} title="ایوب صالحی" actionButtons={[{ title: 'مشاهده صفحه', url: '/x' }, BOTH[1]]} />,
    );
    await settle();
    expect(v2(other)).toBeNull();
  });

  it('chatbot cards keep the current card', async () => {
    on();
    const { container } = render(<ProductCard slug={SALEHI} title="ایوب صالحی" actionButtons={BOTH} recordType="application.chatbot" />);
    await settle();
    expect(v2(container)).toBeNull();
  });

  it('the promoted «پیشنهاد ویزیت آنلاین» card gets the new card too, with its label (default wording when the title is null)', async () => {
    on();
    const c = await renderedV2(<ProductCard slug={SALEHI} title="ایوب صالحی" actionButtons={BOTH} topBadge={[{ title: null }]} />);
    expect(c.querySelector('[data-doctor-card-v2-promoted]')?.textContent).toContain('پیشنهاد ویزیت آنلاین پذیرش۲۴');
    const own = await renderedV2(<ProductCard slug={SALEHI} title="ایوب صالحی" actionButtons={BOTH} topBadge={[{ title: 'پیشنهاد ویژه' }]} />);
    expect(own.querySelector('[data-doctor-card-v2-promoted]')?.textContent).toContain('پیشنهاد ویژه');
    const plain = await renderedV2(<ProductCard slug={SALEHI} title="ایوب صالحی" actionButtons={BOTH} />);
    expect(plain.querySelector('[data-doctor-card-v2-promoted]')).toBeNull();
  });

  it('the promoted card at the top of the list (no `slug` prop, as PlasmicSearchResults draws it) gets the new card on our links', async () => {
    on();
    const top = await renderedV2(
      <ProductCard title="کامران گلشن پور" actionButtons={BOTH} topBadge={[{ title: 'پیشنهاد ویزیت آنلاین پذیرش24' }]} url={{ destination: `/dr/${SALEHI}/`, title: 'x' } as never} />,
    );
    expect(top.querySelector('[data-doctor-card-v2-promoted]')?.getAttribute('data-doctor-slug')).toBe(SALEHI);
  });

  it('without our flag the top card stays exactly as today: no slug read, no save/share added', async () => {
    const { container: c } = render(
      <ProductCard title="کامران گلشن پور" actionButtons={BOTH} topBadge={[{ title: 'پیشنهاد ویزیت آنلاین پذیرش24' }]} url={{ destination: `/dr/${SALEHI}/`, title: 'x' } as never} />,
    );
    await settle();
    expect(c.textContent).toContain('کامران گلشن پور'); // today's card is drawn
    expect(v2(c)).toBeNull();
    expect(c.querySelector('[data-doctor-slug]')?.getAttribute('data-doctor-slug') ?? null).toBeNull();
  });

  it('the promoted «پیشنهاد ویزیت آنلاین» card never shows an in-person box (online only), wherever it sits', async () => {
    on();
    for (const ui of [
      <ProductCard key="list" slug={SALEHI} title="ایوب صالحی" actionButtons={BOTH} topBadge={[{ title: null }]} />,
      <ProductCard key="top" title="ایوب صالحی" actionButtons={BOTH} topBadge={[{ title: 'پیشنهاد ویزیت آنلاین پذیرش24' }]} url={{ destination: `/dr/${SALEHI}/`, title: 'x' } as never} />,
    ]) {
      const c = await renderedV2(ui);
      expect(kindOf(c)).toBe('online_only');
      expect(c.textContent).toContain('ویزیت آنلاین');
      expect(c.textContent).not.toContain('ویزیت حضوری');
      expect(c.querySelector('.vpp-box')).toBeNull();
    }
    // the same doctor outside the promotion keeps both boxes
    expect(kindOf(await renderedV2(<ProductCard slug={SALEHI} title="ایوب صالحی" actionButtons={BOTH} />))).toBe('both');
  });

  it('a doctor listed for the online-visit factor modal keeps the current card', async () => {
    on();
    mockFactorModal = [SALEHI];
    const c = await rendered(<ProductCard slug={SALEHI} title="ایوب صالحی" actionButtons={BOTH} />);
    await settle();
    expect(v2(c)).toBeNull();
  });
});
