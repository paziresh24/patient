import { TextEncoder, TextDecoder } from 'util';
Object.assign(global, { TextEncoder, TextDecoder });
import { act, render } from '@testing-library/react';
const { renderToString } = require('react-dom/server');
import { __resetRealPrice } from '@/modules/visitFeeV2/realPrice';
import { DoctorCardV2 } from './doctorCardV2';
import { cardOfficeIds, cardWantsRealPrice, ownerServerOfCard } from './realCardPrice';

// Guard: GrowthBook answers with Ghane on any list (the old `search:visit-price-doctors` shape). The card must still ask
// only when the search field says rollout, so every «none / missing» test below also proves no flag can switch it on.
jest.mock('@growthbook/growthbook-react', () => ({
  __esModule: true,
  useFeatureValue: (_key: string, _fallback: unknown) => ['e727f905-7998-11ea-8314-005056b09c11'],
  useFeatureIsOn: () => true,
  useGrowthBook: () => null,
}));

jest.mock('next/dynamic', () => ({
  __esModule: true,
  default: (_loader: unknown, opts?: { loading?: () => unknown }) => opts?.loading ?? (() => null),
}));

const GHANE = 'e727f905-7998-11ea-8314-005056b09c11';
const ARDANI = '330782db-15c6-11eb-9a32-005056b09c11';
const OFFICE_UC = '5cd6fc45-799a-11ea-8314-005056b09c11';
const CENTERS = [
  { id: '5a446c87-799a-11ea-8314-005056b09c11', user_center_id: OFFICE_UC, center_type: 1, server_id: 1, name: 'مطب' },
  { id: 'e5d0fa25-a8e1-40db-a957-97aa0af1c0ee', user_center_id: '97512596-2987-11f0-ae02-fa163e8a0bb8', center_type: 2, server_id: 1 },
  { id: '5532', user_center_id: '9b7bc270-54ae-4034-b3db-a6586e072218', center_type: 3, server_id: 1 },
];
const svc = (id: string, category: string, amount: number, pay = 'at_clinic') => ({
  service_id: id,
  category,
  payment_method: pay,
  list_price: { amount, currency: 'IRR' },
  pricing_rules: [],
});
const list = (rollout: unknown, uc = OFFICE_UC) => ({
  centers: [
    {
      user_center_id: uc,
      ...(rollout === undefined ? {} : { rollout }),
      services: [svc('treat', 'treatment', 50_000), svc('v-hi', 'in_person_visit', 3_000_000, 'online'), svc('v-lo', 'in_person_visit', 1_500_000, 'online')],
    },
  ],
});

let calls: string[];
const mockFetch = (body: any) => {
  global.fetch = jest.fn((url: any) => {
    calls.push(String(url));
    return Promise.resolve({ ok: body !== undefined, status: body !== undefined ? 200 : 500, json: () => Promise.resolve(body) });
  }) as any;
};

const BOTH = [
  { title: 'ویزیت آنلاین', outline: false, url: 'https://www.paziresh24.com/factor/v2/ebrahimghane/s1/' },
  { title: 'نوبت‌دهی', outline: true, top_title: '<span>اولین نوبت: <b>فردا</b></span>', url: '/dr/ebrahimghane/' },
];
const props = (over: Record<string, unknown> = {}) =>
  ({
    variant: 'stack',
    kind: 'both',
    slug: 'ebrahimghane',
    title: 'محمدابراهیم قانع',
    url: { destination: '/dr/ebrahimghane/' },
    actionButtons: BOTH,
    centers: CENTERS,
    searchCardId: `doctor_${GHANE}_1`,
    feeLiberationStatus: 'rollout',
    live: true,
    ...over,
  }) as any;

const settle = async () => {
  await act(async () => {
    jest.advanceTimersByTime(300); // idle fallback (jsdom has no requestIdleCallback)
  });
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
};
const priceOf = (c: HTMLElement) => c.querySelector('[data-real-visit-price]')?.textContent ?? null;

beforeEach(() => {
  jest.useFakeTimers();
  __resetRealPrice();
  sessionStorage.clear();
  calls = [];
});
afterEach(() => jest.useRealTimers());

describe('شرط‌های کارت', () => {
  it('شناسهٔ پزشک و سرور فقط از doctor_<owner>_<server>', () => {
    expect(ownerServerOfCard(`doctor_${GHANE}_1`)).toEqual({ owner: GHANE, server: '1' });
    expect(ownerServerOfCard(`center_${GHANE}_1`)).toBeNull();
    expect(ownerServerOfCard('123')).toBeNull();
    expect(ownerServerOfCard(undefined)).toBeNull();
  });
  it('فقط مطبِ نوعِ ۱ روی سرورِ ۱، نه 5532 و نه بیمارستان', () => {
    expect(cardOfficeIds(CENTERS)).toEqual([OFFICE_UC]);
    expect(cardOfficeIds([{ ...CENTERS[0], server_id: 2 }])).toEqual([]);
  });
  it('فقط فیلدِ جستجو fee_liberation_status=rollout؛ none، نبودنش یا حروفِ دیگر نه', () => {
    expect(cardWantsRealPrice(`doctor_${GHANE}_1`, CENTERS, 'rollout')).toBe(true);
    expect(cardWantsRealPrice(`doctor_${ARDANI}_1`, CENTERS, 'rollout')).toBe(true);
    expect(cardWantsRealPrice(`doctor_${GHANE}_1`, CENTERS, 'none')).toBe(false);
    expect(cardWantsRealPrice(`doctor_${GHANE}_1`, CENTERS, undefined)).toBe(false);
    expect(cardWantsRealPrice(`doctor_${GHANE}_1`, CENTERS, null)).toBe(false);
    expect(cardWantsRealPrice(`doctor_${GHANE}_1`, CENTERS)).toBe(false);
    expect(cardWantsRealPrice(`doctor_${GHANE}_1`, CENTERS, 'ROLLOUT')).toBe(false);
  });
  it('با rollout هم شرط‌های دیگر لازم‌اند: سرورِ ۱، مطبِ حضوری، کارتِ پزشک', () => {
    expect(cardWantsRealPrice(`doctor_${GHANE}_2`, CENTERS, 'rollout')).toBe(false);
    expect(cardWantsRealPrice(`doctor_${GHANE}_1`, [CENTERS[1], CENTERS[2]], 'rollout')).toBe(false);
    expect(cardWantsRealPrice(`doctor_${GHANE}_1`, [], 'rollout')).toBe(false);
    expect(cardWantsRealPrice(`center_${GHANE}_1`, CENTERS, 'rollout')).toBe(false);
    expect(cardWantsRealPrice(undefined, CENTERS, 'rollout')).toBe(false);
  });
});

describe('کارتِ جستجو', () => {
  it('rollout=true: ارزان‌ترین ویزیتِ حضوری، به تومان، در ردیفِ «ویزیت حضوری»، بعد از mount', async () => {
    mockFetch(list(true));
    const { container } = render(<DoctorCardV2 {...props()} />);
    expect(priceOf(container)).toBeNull(); // نخستین رندر = HTMLِ سرور
    await settle();
    expect(calls).toHaveLength(1);
    expect(calls[0]).toContain(`/providers/p24-owner-server/${GHANE}_1/price-list`);
    expect(priceOf(container)).toBe('۱۵۰٬۰۰۰');
  });
  it('HTMLِ سرور هیچ قیمتی و هیچ درخواستی ندارد', () => {
    mockFetch(list(true));
    const html = renderToString(<DoctorCardV2 {...props()} />);
    expect(html).not.toContain('data-real-visit-price');
    expect(calls).toHaveLength(0);
  });
  it.each([
    ['rollout=false', list(false)],
    ['بی فیلدِ rollout', list(undefined)],
    ['مطبِ rolloutدار در این کارت نیست', list(true, 'other-uc')],
    ['لوتولی خطا داد', undefined],
  ])('%s ⇒ هیچ قیمتی (هرگز نمونه)', async (_n, body) => {
    mockFetch(body);
    const { container } = render(<DoctorCardV2 {...props()} />);
    await settle();
    expect(priceOf(container)).toBeNull();
  });
  it.each([['none'], [undefined], [null], ['']])('فیلدِ جستجو %p: نه درخواست، نه قیمت (کلیدِ خاموش)', async v => {
    mockFetch(list(true));
    const { container } = render(<DoctorCardV2 {...props({ feeLiberationStatus: v })} />);
    await settle();
    expect(calls).toHaveLength(0);
    expect(priceOf(container)).toBeNull();
  });
  it('کارتِ بی فیلدِ جستجو (پاسخِ قدیمی): نه درخواست، نه قیمت', async () => {
    mockFetch(list(true));
    const p = props();
    delete p.feeLiberationStatus;
    const { container } = render(<DoctorCardV2 {...p} />);
    await settle();
    expect(calls).toHaveLength(0);
    expect(priceOf(container)).toBeNull();
  });
  it('فیلدِ جستجو از rollout به none رفت: قیمتِ همان کارتِ باز هم می‌رود', async () => {
    mockFetch(list(true));
    const { container, rerender } = render(<DoctorCardV2 {...props()} />);
    await settle();
    expect(priceOf(container)).toBe('۱۵۰٬۰۰۰');
    rerender(<DoctorCardV2 {...props({ feeLiberationStatus: 'none' })} />);
    expect(priceOf(container)).toBeNull();
  });
  it('پزشکِ دیگری با rollout: درخواست با شناسهٔ همان پزشک', async () => {
    mockFetch(list(true));
    render(<DoctorCardV2 {...props({ searchCardId: `doctor_${ARDANI}_1`, slug: 'dr-ardani' })} />);
    await settle();
    expect(calls).toHaveLength(1);
    expect(calls[0]).toContain(`/providers/p24-owner-server/${ARDANI}_1/price-list`);
  });
  it('فقط ویزیت آنلاین (بی مطب): درخواستی نمی‌رود', async () => {
    mockFetch(list(true));
    render(<DoctorCardV2 {...props({ kind: 'online_only', centers: [CENTERS[2]] })} />);
    await settle();
    expect(calls).toHaveLength(0);
  });
  it('کادرهای کنارِ هم (طرحِ اول): همان قیمت در پانویسِ کادرِ حضوری', async () => {
    mockFetch(list(true));
    const { container } = render(<DoctorCardV2 {...props({ variant: 'text' })} />);
    expect(priceOf(container)).toBeNull();
    await settle();
    expect(priceOf(container)).toContain('۱۵۰٬۰۰۰');
    expect(container.querySelectorAll('[data-real-visit-price]')).toHaveLength(1);
  });
  it('کنارِ هم، فیلدِ جستجو none: بی پانویس', async () => {
    mockFetch(list(true));
    const { container } = render(<DoctorCardV2 {...props({ variant: 'text', feeLiberationStatus: 'none' })} />);
    await settle();
    expect(priceOf(container)).toBeNull();
    expect(calls).toHaveLength(0);
  });
});
