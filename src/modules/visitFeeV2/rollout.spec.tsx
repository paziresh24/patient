import React from 'react';
/**
 * «آزادسازی حق ویزیت» per office, decided by Luthuli's `rollout` key on the public price list — for every
 * patient, no preview flag. Anything else (false, absent, not priced, consult, Luthuli down) ⇒ today's flow.
 */
import { act, render } from '@testing-library/react';
import {
  __resetRealPrice,
  isVisitFeeV2Book,
  isVisitFeeV2On,
  registerVisitFeeV2Doctor,
  rememberVisitFeeV2Book,
  setRealService,
  useVisitFeeV2On,
} from './realPrice';
import { isVisitPricePreviewOn, sampleVisitPrice, usePresenceBoxPreview, useFactorPreviewAmount, useVisitPriceOn } from '@/modules/visitPricePreview/visitPricePreview';

const SLUG = 'دکتر-نمونهٔ-رول-اوت';
const OWNER = '11111111-2222-3333-4444-555555555555';
const UC = 'uc-office';
const UC2 = 'uc-other-office';
const OFFICE = { id: 'center-1', user_center_id: UC, server_id: 1, center_type: 1 };

const priceList = (rollout: boolean | undefined, extra: any[] = []) => ({
  owner_id: OWNER,
  server_id: 1,
  enrolled: true,
  centers: [
    {
      user_center_id: UC,
      ...(rollout === undefined ? {} : { rollout }),
      services: [
        { service_id: 'visit', list_price: { amount: 2000000 }, category: 'in_person_visit', payment_method: 'online', pricing_rules: [] },
        { service_id: 'unpriced', category: 'in_person_visit', payment_method: 'online', pricing_rules: [] },
      ],
    },
    ...extra,
  ],
});

let calls: { url: string; init?: RequestInit }[];
const mockFetch = (body: any | (() => Promise<any>)) => {
  global.fetch = jest.fn((url: any, init?: RequestInit) => {
    calls.push({ url: String(url), init });
    if (typeof body === 'function') return body();
    return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body) });
  }) as any;
};
const flush = () => act(() => new Promise(r => setTimeout(r, 0)));

beforeEach(() => {
  __resetRealPrice();
  sessionStorage.clear();
  localStorage.clear();
  document.cookie = 'visit_price_preview=; path=/; max-age=0';
  window.history.replaceState({}, '', `/booking/${encodeURIComponent(SLUG)}/`);
  calls = [];
});

const decide = async (body: any, center: any = OFFICE, serviceId = 'visit') => {
  mockFetch(body);
  registerVisitFeeV2Doctor(SLUG, OWNER, 1);
  await flush();
  return isVisitFeeV2On(SLUG, center, serviceId);
};

describe('rollout key ⇒ new flow for every patient', () => {
  it('rollout true + priced service + in-person office ⇒ v2, without the preview flag', async () => {
    expect(isVisitPricePreviewOn()).toBe(false);
    expect(await decide(priceList(true))).toBe(true);
    // the public, cookie-less route (CDN cacheable)
    expect(calls[0].url).toBe(`https://apigw.paziresh24.com/v1/luthuli-machine/providers/p24-owner-server/${OWNER}_1/price-list`);
    expect(calls[0].init?.credentials).toBe('omit');
  });
  it('rollout false ⇒ legacy', async () => {
    expect(await decide(priceList(false))).toBe(false);
  });
  it('rollout absent ⇒ legacy', async () => {
    expect(await decide(priceList(undefined))).toBe(false);
  });
  it('the chosen service has no Luthuli price ⇒ legacy', async () => {
    expect(await decide(priceList(true), OFFICE, 'unpriced')).toBe(false);
    expect(isVisitFeeV2On(SLUG, OFFICE, 'not-in-luthuli')).toBe(false);
  });
  it('the online-visit centre (5532) ⇒ legacy, even when Luthuli lists it rolled out', async () => {
    expect(await decide(priceList(true), { ...OFFICE, id: '5532' })).toBe(false);
  });
  it('a non-office clinic or another server ⇒ legacy', async () => {
    expect(await decide(priceList(true), { ...OFFICE, center_type: 2 })).toBe(false);
    expect(isVisitFeeV2On(SLUG, { ...OFFICE, server_id: 2 }, 'visit')).toBe(false);
  });
  it('another office of the same doctor that is not rolled out ⇒ legacy there', async () => {
    const other = { user_center_id: UC2, rollout: false, services: [{ service_id: 'visit', list_price: { amount: 1 }, category: 'in_person_visit' }] };
    expect(await decide(priceList(true, [other]), { ...OFFICE, user_center_id: UC2 })).toBe(false);
    expect(isVisitFeeV2On(SLUG, OFFICE, 'visit')).toBe(true);
  });
  it('Luthuli fails (5xx or network) ⇒ legacy', async () => {
    expect(await decide(() => Promise.resolve({ ok: false, status: 502, json: () => Promise.resolve({}) }))).toBe(false);
    __resetRealPrice();
    expect(await decide(() => Promise.reject(new Error('offline')))).toBe(false);
  });
  it('still loading ⇒ legacy (nothing is decided on an unknown key)', () => {
    mockFetch(() => new Promise(() => {}));
    registerVisitFeeV2Doctor(SLUG, OWNER, 1);
    expect(isVisitFeeV2On(SLUG, OFFICE, 'visit')).toBe(false);
  });
  it('the booking hook follows the key once it arrives', async () => {
    mockFetch(priceList(true));
    let on: boolean | undefined;
    const Probe = () => {
      on = useVisitFeeV2On(SLUG, OWNER, 1, OFFICE, 'visit');
      return null;
    };
    render(<Probe />);
    expect(on).toBe(false);
    await flush();
    expect(on).toBe(true);
  });
});

describe('what the patient sees, rolled-out office, preview off', () => {
  it('profile price box shows the Luthuli price for every visitor', async () => {
    mockFetch(priceList(true));
    window.history.replaceState({}, '', `/dr/${encodeURIComponent(SLUG)}/`);
    registerVisitFeeV2Doctor(SLUG, OWNER, 1);
    let box: any;
    const Probe = () => {
      box = usePresenceBoxPreview(SLUG);
      return null;
    };
    render(<Probe />);
    await flush();
    expect(box).not.toBeNull();
    expect(sampleVisitPrice(SLUG)).toMatchObject({ price: 200000, places: ['online'], real: { serviceId: 'visit' } });
  });
  it('booking steps (patient card, amount next to «ادامه») are on for the rolled-out office only', async () => {
    mockFetch(priceList(true));
    registerVisitFeeV2Doctor(SLUG, OWNER, 1);
    setRealService(SLUG, 'visit', UC);
    let on: boolean | undefined;
    const Probe = () => {
      on = useVisitPriceOn(SLUG);
      return null;
    };
    render(<Probe />);
    await flush();
    expect(on).toBe(true);
    act(() => setRealService(SLUG, 'visit', ''));
    expect(on).toBe(false);
  });
  it('rollout false ⇒ nothing shown and no sample for the patient', async () => {
    mockFetch(priceList(false));
    window.history.replaceState({}, '', `/dr/${encodeURIComponent(SLUG)}/`);
    registerVisitFeeV2Doctor(SLUG, OWNER, 1);
    let box: any = 'unset';
    const Probe = () => {
      box = usePresenceBoxPreview(SLUG);
      return null;
    };
    render(<Probe />);
    await flush();
    expect(box).toBeNull();
  });
  it('factor and receipt price the booking only when it really went the v2 way', async () => {
    mockFetch(priceList(true));
    registerVisitFeeV2Doctor(SLUG, OWNER, 1);
    setRealService(SLUG, 'visit', UC);
    await flush();
    let amount: number | null | undefined;
    const Probe = () => {
      amount = useFactorPreviewAmount(SLUG);
      return null;
    };
    window.history.replaceState({}, '', '/factor/center-1/legacy-book/');
    const { unmount } = render(<Probe />);
    expect(amount).toBeNull(); // a legacy booking of the same doctor: today's invoice, untouched
    unmount();
    rememberVisitFeeV2Book('v2-book', { slug: SLUG, owner_server: `${OWNER}_1`, user_center_id: UC, service_id: 'visit' });
    expect(isVisitFeeV2Book('v2-book')).toBe(true);
    window.history.replaceState({}, '', '/factor/center-1/v2-book/');
    render(<Probe />);
    expect(amount).toBe(200000);
  });
});

describe('sample doctors stay preview-only', () => {
  it('no price without the preview; the sample with it', () => {
    window.history.replaceState({}, '', '/dr/sample-doctor/');
    let box: any = 'unset';
    const Probe = () => {
      box = usePresenceBoxPreview('sample-doctor');
      return null;
    };
    const { unmount } = render(<Probe />);
    expect(box).toBeNull();
    unmount();
    window.history.replaceState({}, '', '/dr/sample-doctor/?visit_price_preview=1');
    render(<Probe />);
    expect(box).not.toBeNull();
    expect(sampleVisitPrice('sample-doctor')?.real).toBeUndefined();
  });
  it('a never-registered doctor asks Luthuli nothing', () => {
    mockFetch(priceList(true));
    sampleVisitPrice('sample-doctor');
    expect(calls).toHaveLength(0);
  });
});

describe('rollback and broken storage', () => {
  it('the in-tab price list expires (~60s, as the CDN) so a rollback reaches an open tab', async () => {
    const now = jest.spyOn(Date, 'now');
    try {
      now.mockReturnValue(1_000_000);
      expect(await decide(priceList(true))).toBe(true);
      mockFetch(priceList(false));
      now.mockReturnValue(1_000_000 + 30_000);
      expect(isVisitFeeV2On(SLUG, OFFICE, 'visit')).toBe(true); // still fresh: no request
      expect(calls).toHaveLength(1);
      now.mockReturnValue(1_000_000 + 61_000);
      isVisitFeeV2On(SLUG, OFFICE, 'visit'); // stale: asks again
      await flush();
      expect(isVisitFeeV2On(SLUG, OFFICE, 'visit')).toBe(false);
      expect(calls).toHaveLength(2);
    } finally {
      now.mockRestore();
    }
  });
  it('sessionStorage unavailable: booking/factor/receipt never fall back to another office', async () => {
    const other = { user_center_id: UC2, rollout: true, services: [{ service_id: 'visit', list_price: { amount: 1 }, category: 'in_person_visit' }] };
    mockFetch(priceList(true, [other]));
    registerVisitFeeV2Doctor(SLUG, OWNER, 1);
    await flush();
    const get = jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    const set = jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied');
    });
    try {
      for (const path of [`/booking/${encodeURIComponent(SLUG)}/`, '/factor/c/legacy/', '/receipt/c/legacy/']) {
        window.history.replaceState({}, '', path);
        expect(sampleVisitPrice(SLUG)?.real).toBeUndefined(); // no office chosen ⇒ nothing real
      }
      // the 5532 / non-rolled-out booking said so, and it holds without storage
      window.history.replaceState({}, '', `/booking/${encodeURIComponent(SLUG)}/`);
      setRealService(SLUG, 'visit', '');
      expect(sampleVisitPrice(SLUG)?.real).toBeUndefined();
      setRealService(SLUG, 'visit', UC2);
      expect(sampleVisitPrice(SLUG)?.real).toBeDefined(); // remembered in memory
      window.history.replaceState({}, '', `/dr/${encodeURIComponent(SLUG)}/`);
      expect(sampleVisitPrice(SLUG)?.real).toBeDefined(); // the profile may show the doctor's rolled-out price
    } finally {
      get.mockRestore();
      set.mockRestore();
    }
  });
});
