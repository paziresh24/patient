import { TextEncoder, TextDecoder } from 'util';
Object.assign(global, { TextEncoder, TextDecoder });
import { act, render } from '@testing-library/react';
const { renderToString } = require('react-dom/server');
import { __resetRealPrice } from '@/modules/visitFeeV2/realPrice';
import { DoctorCardV2 } from './doctorCardV2';
import { cardOfficeIds, cardWantsRealPrice, ownerServerOfCard, parseOwnerList, REAL_PRICE_FLAG, REAL_PRICE_MAX_OWNERS } from './realCardPrice';

let flagValue: unknown;
const flagReads: string[] = [];
jest.mock('@growthbook/growthbook-react', () => ({
  __esModule: true,
  useFeatureValue: (key: string, fallback: unknown) => {
    flagReads.push(key);
    return flagValue === undefined ? fallback : flagValue;
  },
}));

jest.mock('next/dynamic', () => ({
  __esModule: true,
  default: (_loader: unknown, opts?: { loading?: () => unknown }) => opts?.loading ?? (() => null),
}));

const GHANE = 'e727f905-7998-11ea-8314-005056b09c11';
const ARDANI = '330782db-15c6-11eb-9a32-005056b09c11';
const BOTH_OWNERS = new Set([GHANE, ARDANI]);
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
  flagValue = [GHANE, ARDANI];
  flagReads.length = 0;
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
  it('فقط پزشکانِ فهرست، سرورِ ۱ و با مطبِ حضوری', () => {
    expect(cardWantsRealPrice(BOTH_OWNERS, `doctor_${GHANE}_1`, CENTERS)).toBe(true);
    expect(cardWantsRealPrice(BOTH_OWNERS, 'doctor_00000000-0000-0000-0000-000000000000_1', CENTERS)).toBe(false);
    expect(cardWantsRealPrice(BOTH_OWNERS, `doctor_${GHANE}_2`, CENTERS)).toBe(false);
    expect(cardWantsRealPrice(BOTH_OWNERS, `doctor_${GHANE}_1`, [CENTERS[1], CENTERS[2]])).toBe(false);
    expect(cardWantsRealPrice(new Set(), `doctor_${GHANE}_1`, CENTERS)).toBe(false);
  });
  it('فیلدِ جستجو fee_liberation_status=rollout بی فهرستِ GrowthBook هم کافی است؛ none یا نبودنش نه', () => {
    expect(cardWantsRealPrice(new Set(), `doctor_${GHANE}_1`, CENTERS, 'rollout')).toBe(true);
    expect(cardWantsRealPrice(new Set(), `doctor_${GHANE}_1`, CENTERS, 'none')).toBe(false);
    expect(cardWantsRealPrice(new Set(), `doctor_${GHANE}_1`, CENTERS, undefined)).toBe(false);
    expect(cardWantsRealPrice(new Set(), `doctor_${GHANE}_1`, CENTERS, 'ROLLOUT')).toBe(false);
    // همان شرط‌های دیگر هنوز لازم‌اند: سرورِ ۱ و مطبِ حضوری
    expect(cardWantsRealPrice(new Set(), `doctor_${GHANE}_2`, CENTERS, 'rollout')).toBe(false);
    expect(cardWantsRealPrice(new Set(), `doctor_${GHANE}_1`, [CENTERS[1], CENTERS[2]], 'rollout')).toBe(false);
    expect(cardWantsRealPrice(new Set(), `center_${GHANE}_1`, CENTERS, 'rollout')).toBe(false);
  });
});

describe('مقدارِ فلگِ GrowthBook', () => {
  it('آرایه یا {owners}؛ فقط uuidِ معتبر، حروفِ کوچک، بی فاصله', () => {
    expect(Array.from(parseOwnerList([GHANE, ` ${ARDANI.toUpperCase()} `, 'x', 12, null]))).toEqual([GHANE, ARDANI]);
    expect(Array.from(parseOwnerList({ owners: [GHANE] }))).toEqual([GHANE]);
  });
  it.each([[null], [undefined], [''], ['e727f905'], [{}], [{ owners: 'x' }], [[]], [true]])('%p ⇒ هیچ پزشکی', v => {
    expect(parseOwnerList(v).size).toBe(0);
  });
  it(`سقفِ ${REAL_PRICE_MAX_OWNERS} پزشک`, () => {
    const many = Array.from({ length: REAL_PRICE_MAX_OWNERS + 50 }, (_, i) => `00000000-0000-0000-0000-${String(i).padStart(12, '0')}`);
    expect(parseOwnerList(many).size).toBe(REAL_PRICE_MAX_OWNERS);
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
  it('فلگ خالی یا هنوز نیامده: نه درخواست، نه قیمت (کلیدِ خاموش)', async () => {
    mockFetch(list(true));
    flagValue = [];
    const a = render(<DoctorCardV2 {...props()} />);
    await settle();
    flagValue = undefined; // GrowthBook not loaded ⇒ fallback
    const b = render(<DoctorCardV2 {...props()} />);
    await settle();
    expect(calls).toHaveLength(0);
    expect(priceOf(a.container)).toBeNull();
    expect(priceOf(b.container)).toBeNull();
    expect(flagReads).toContain(REAL_PRICE_FLAG);
  });
  it('پزشک از فلگ برداشته شد: قیمتِ همان کارتِ باز هم می‌رود', async () => {
    mockFetch(list(true));
    const { container, rerender } = render(<DoctorCardV2 {...props()} />);
    await settle();
    expect(priceOf(container)).toBe('۱۵۰٬۰۰۰');
    flagValue = [ARDANI];
    rerender(<DoctorCardV2 {...props()} />);
    expect(priceOf(container)).toBeNull();
  });
  it('پزشکِ بیرونِ فهرست: نه درخواست، نه قیمت', async () => {
    mockFetch(list(true));
    const { container } = render(<DoctorCardV2 {...props({ searchCardId: 'doctor_00000000-0000-0000-0000-000000000000_1', slug: 'dr-x' })} />);
    await settle();
    expect(calls).toHaveLength(0);
    expect(priceOf(container)).toBeNull();
  });
  it('فقط ویزیت آنلاین (بی مطب): درخواستی نمی‌رود', async () => {
    mockFetch(list(true));
    render(<DoctorCardV2 {...props({ kind: 'online_only', centers: [CENTERS[2]] })} />);
    await settle();
    expect(calls).toHaveLength(0);
  });
  it('کادرهای کنارِ هم (طرحِ اول): همان قیمت در پانویسِ کادرِ حضوری', async () => {
    mockFetch(list(true));
    const { container } = render(<DoctorCardV2 {...props({ variant: 'icon' })} />);
    expect(priceOf(container)).toBeNull();
    await settle();
    expect(priceOf(container)).toContain('۱۵۰٬۰۰۰');
    expect(container.querySelectorAll('[data-real-visit-price]')).toHaveLength(1);
  });
  it('کنارِ هم، پزشکِ بیرونِ فلگ: بی پانویس', async () => {
    mockFetch(list(true));
    flagValue = [ARDANI];
    const { container } = render(<DoctorCardV2 {...props({ variant: 'icon' })} />);
    await settle();
    expect(priceOf(container)).toBeNull();
    expect(calls).toHaveLength(0);
  });
});
