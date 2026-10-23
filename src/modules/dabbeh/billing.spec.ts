jest.mock('@/modules/login/store/userInfo', () => ({ useUserInfoStore: jest.fn() }));
jest.mock('../../lib/plus/plusClient', () => ({ ensurePlusSdkLoaded: async () => (window as any).plus }));

import {
  PLUS_BASE_URL,
  fetchPlan,
  fetchPlanPrice,
  fetchSubscription,
  gatewayFailed,
  isRealBilling,
  isReturningFromGateway,
  loadPlus,
  toDabbehSubscription,
} from './billing';
import { bookingLink } from './functions/bookingLink';
import { isSubscriptionActive } from './store/dabbehStore';
import type { DabbehMembership } from './types';

const PERIOD_END = 1795075200; // unix seconds
const fakePlus = (over: Record<string, unknown> = {}) => ({
  getPlans: jest.fn(async () => [
    { id: 'price_3', months: 3, amount: 130000 },
    { id: 'price_1', months: 1, amount: 49000 },
  ]),
  getStatus: jest.fn(async () => ({ active: true, customerId: 'cus_1', entitlements: [{ id: 'ent_9' }], current_period_end: PERIOD_END })),
  startCheckout: jest.fn(),
  closePaywall: jest.fn(),
  ...over,
});

describe('dabbeh billing (Plus, product patient_plus)', () => {
  const created: unknown[] = [];
  beforeAll(() => {
    (window as any).plus = { create: (options: unknown) => (created.push(options), fakePlus()) };
  });

  it('is on, and makes its own Plus instance for the queue product on plus.paziresh24.com', async () => {
    expect(isRealBilling()).toBe(true);
    await loadPlus();
    await loadPlus();
    expect(created).toEqual([{ productName: 'patient_plus', baseUrl: PLUS_BASE_URL }]);
  });

  it('another account signed in on the same page gets its own Plus instance (never the previous customer)', async () => {
    const { useUserInfoStore } = jest.requireMock('@/modules/login/store/userInfo');
    const before = created.length;
    useUserInfoStore.getState = () => ({ info: { id: 'A' } });
    try {
      await loadPlus();
      await loadPlus();
      expect(created.length).toBe(before + 1);
      useUserInfoStore.getState = () => ({ info: { id: 'B' } });
      await loadPlus();
      expect(created.length).toBe(before + 2);
    } finally {
      delete useUserInfoStore.getState;
    }
  });

  it('sells the one-month plan at Plus’s own price', async () => {
    await expect(fetchPlan()).resolves.toEqual({ id: 'price_1', months: 1, amount: 49000 });
    await expect(fetchPlanPrice()).resolves.toBe(49000);
  });

  it('reads the active subscription with its real end date', async () => {
    await expect(fetchSubscription()).resolves.toEqual({
      startedAt: new Date(PERIOD_END * 1000 - 30 * 24 * 3600_000).toISOString(),
      endsAt: new Date(PERIOD_END * 1000).toISOString(),
      trackingCode: 'ent_9',
      pricePaid: 49000,
    });
    expect(toDabbehSubscription({ active: false })).toBeNull();
    expect(toDabbehSubscription(null)).toBeNull();
    // no period end from Plus: active, with its dates unknown — none made up
    const sub = toDabbehSubscription({ active: true, customerId: 'cus_2' });
    expect(sub).toEqual({ trackingCode: 'cus_2', pricePaid: 49000 });
    expect(isSubscriptionActive(sub)).toBe(true);
    // an end already in milliseconds is not multiplied again; an end in the past is no subscription
    const inMs = PERIOD_END * 1000;
    expect(toDabbehSubscription({ active: true, current_period_end: inMs })?.endsAt).toBe(new Date(inMs).toISOString());
    expect(toDabbehSubscription({ active: true, current_period_end: Math.floor(Date.now() / 1000) - 60 })).toBeNull();
  });

  it('tells the gateway return apart, before Plus strips it from the address', () => {
    expect(isReturningFromGateway('?plus_resume_id=r1')).toBe(true);
    expect(isReturningFromGateway('?plus_status=cancel&status=cancel')).toBe(true);
    expect(isReturningFromGateway('?slug=x')).toBe(false);
    expect(gatewayFailed('?plus_status=cancel')).toBe(true);
    expect(gatewayFailed('?plus_resume_id=r1')).toBe(false);
  });
});

describe('«تأیید و دریافت نوبت» link', () => {
  const seat = (offer?: DabbehMembership['offer'], centerId?: string): DabbehMembership => ({
    doctor: { slug: 'دکتر-محمد-محمدی-125', name: 'محمد محمدی', centerId },
    joinedAt: '2026-10-19T08:00:00Z',
    position: 1,
    trackingCode: '1',
    status: 'offered',
    viaSubscription: false,
    offer,
  });

  it('opens the regular booking factor on «انتخاب بیمار» for a slot the service holds', () => {
    const link = bookingLink(seat({ visitAt: 'x', holdExpiresAt: 'y', centerId: 'c1', serviceId: 's1', requestCode: 'rc9' }, 'c0'));
    expect(link).toBe('/booking/دکتر-محمد-محمدی-125/?centerId=c1&serviceId=s1&timeId=rc9');
  });

  it('falls back to the doctor’s center, or to the plain booking page', () => {
    expect(bookingLink(seat({ visitAt: 'x', holdExpiresAt: 'y' }, 'c0'))).toBe('/booking/دکتر-محمد-محمدی-125/?centerId=c0');
    expect(bookingLink(seat(undefined))).toBe('/booking/دکتر-محمد-محمدی-125/');
  });
});

describe('Plus SDK without create() (stale CDN copy)', () => {
  it('loads a current copy for the queue and gives the site back its own window.plus', async () => {
    jest.resetModules();
    const sitePlus = { init: jest.fn() };
    (window as any).plus = sitePlus;
    jest.doMock('../../lib/plus/plusClient', () => ({ ensurePlusSdkLoaded: async () => sitePlus }));
    const { loadPlus: load } = await import('./billing');
    const appended: HTMLScriptElement[] = [];
    const spy = jest.spyOn(document.head, 'appendChild').mockImplementation((node: any) => {
      appended.push(node);
      // the script runs: it sets the current SDK as window.plus, then fires load
      (window as any).plus = { create: (options: unknown) => ({ options }) };
      setTimeout(() => node.onload());
      return node;
    });
    const inst: any = await load();
    spy.mockRestore();
    expect(appended[0].src).toMatch(/^https:\/\/plus\.paziresh24\.com\/sdk\/plus\.js\?v=dabbeh-\d{4}-\d{2}-\d{2}$/);
    expect(inst.options).toEqual({ productName: 'patient_plus', baseUrl: 'https://plus.paziresh24.com' });
    expect((window as any).plus).toBe(sitePlus);
  });
});
