jest.mock('@/common/apis/services/profile/getFullProfile', () => ({ getProfileData: jest.fn() }));

import React from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { getProfileData } from '@/common/apis/services/profile/getFullProfile';
import { RECEIPT_ROLLOUT_WAIT_MS, bookOwnerServer, useReceiptLuthuliRollout, getRolloutPriceList, isOfficeInRollout, receiptOwnerServer, receiptUserCenterId } from './receiptLuthuliRollout';

// shapes as served live on 2026-11-17 (drprofile /api/full-profile/<slug>/ and Luthuli's public price list)
const PROFILE = {
  data: {
    id: '330782db-15c6-11eb-9a32-005056b09c11',
    server_id: 1,
    centers: [
      { id: 'ab1c52ce-3812-43d0-b261-96ef05a50ba5', user_center_id: '3c7bfc72-a09a-4882-af1e-594e7961ae10', server_id: 1 },
      { id: '5532', user_center_id: '330b9419-15c6-11eb-9a32-005056b09c11', server_id: 1 },
    ],
  },
};
const PRICE_LIST = {
  centers: [
    { user_center_id: '330b9419-15c6-11eb-9a32-005056b09c11', rollout: false, services: [] },
    { user_center_id: '3c7bfc72-a09a-4882-af1e-594e7961ae10', rollout: true, services: [] },
  ],
};

describe('receipt rollout = Luthuli office rollout', () => {
  it("maps the booking's center to its office and owner/server from the doctor's profile", () => {
    expect(receiptUserCenterId(PROFILE, 'ab1c52ce-3812-43d0-b261-96ef05a50ba5')).toBe('3c7bfc72-a09a-4882-af1e-594e7961ae10');
    expect(receiptUserCenterId(PROFILE, '5532')).toBe('330b9419-15c6-11eb-9a32-005056b09c11');
    expect(receiptOwnerServer(PROFILE)).toBe('330782db-15c6-11eb-9a32-005056b09c11_1');
    expect(receiptOwnerServer({ data: { id: 'x', server_id: 2 } })).toBe('x_2');
    expect(receiptOwnerServer({ data: { id: 'x' } })).toBe('x_1');
  });

  it('only an office on server 1, like the payment pages: a clinic/hospital center or another server has no office', () => {
    const with_ = (c: any) => ({ data: { ...PROFILE.data, centers: [{ id: 'c', user_center_id: 'u', ...c }] } });
    expect(receiptUserCenterId(with_({ server_id: 1, center_type: 1 }), 'c')).toBe('u');
    expect(receiptUserCenterId(with_({ server_id: 1 }), 'c')).toBe('u');
    expect(receiptUserCenterId(with_({ server_id: 2, center_type: 1 }), 'c')).toBeUndefined();
    expect(receiptUserCenterId(with_({ server_id: 1, center_type: 2 }), 'c')).toBeUndefined();
  });

  it('unknown center or a broken profile: no office, no owner (today’s receipt)', () => {
    for (const c of ['other', '', null, undefined]) expect(receiptUserCenterId(PROFILE, c as any)).toBeUndefined();
    for (const p of [undefined, null, {}, { data: null }, { data: { centers: 'x' } }, { status: false }]) {
      expect(receiptUserCenterId(p, 'ab1c52ce-3812-43d0-b261-96ef05a50ba5')).toBeUndefined();
      expect(receiptOwnerServer(p)).toBeUndefined();
    }
  });

  it('on only for an office Luthuli explicitly marks rollout: true', () => {
    expect(isOfficeInRollout(PRICE_LIST, '3c7bfc72-a09a-4882-af1e-594e7961ae10')).toBe(true);
    expect(isOfficeInRollout(PRICE_LIST, '330b9419-15c6-11eb-9a32-005056b09c11')).toBe(false);
    expect(isOfficeInRollout(PRICE_LIST, 'not-there')).toBe(false);
    expect(isOfficeInRollout(PRICE_LIST, undefined)).toBe(false);
    // Luthuli drops the field when its source is down: unknown, not on
    expect(isOfficeInRollout({ centers: [{ user_center_id: 'a' }] }, 'a')).toBe(false);
    expect(isOfficeInRollout({ centers: [{ user_center_id: 'a', rollout: 'true' }] }, 'a')).toBe(false);
    for (const l of [undefined, null, {}, { centers: null }, { centers: 'x' }]) expect(isOfficeInRollout(l, 'a')).toBe(false);
  });

  it('reads the public price list by owner/server and fails on a non-2xx answer', async () => {
    const fetchMock = jest.fn().mockResolvedValue({ ok: true, json: async () => PRICE_LIST });
    (global as any).fetch = fetchMock;
    await expect(getRolloutPriceList('330782db-15c6-11eb-9a32-005056b09c11_1')).resolves.toEqual(PRICE_LIST);
    expect(fetchMock.mock.calls[0][0]).toBe(
      'https://apigw.paziresh24.com/v1/luthuli-machine/providers/p24-owner-server/330782db-15c6-11eb-9a32-005056b09c11_1/price-list',
    );
    fetchMock.mockResolvedValueOnce({ ok: false, status: 503, json: async () => ({}) });
    await expect(getRolloutPriceList('x_1')).rejects.toThrow('503');
  });

  const wrapper = () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return ({ children }: any) => React.createElement(QueryClientProvider, { client }, children);
  };

  const TURN = { doctor: { id: '330782db-15c6-11eb-9a32-005056b09c11', server_id: 1, slug: 'دکتر-آیدا-اردانی-0' } };
  const DONE = { done: true, slug: 'دکتر-آیدا-اردانی-0' };
  const OFFICE_CENTER = 'ab1c52ce-3812-43d0-b261-96ef05a50ba5';
  const priceFetch = (list: any) => ((global as any).fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => list }));

  beforeEach(() => (getProfileData as jest.Mock).mockReset().mockResolvedValue(PROFILE));

  it('owner/server comes from the booking itself', () => {
    expect(bookOwnerServer(TURN)).toBe('330782db-15c6-11eb-9a32-005056b09c11_1');
    expect(bookOwnerServer({ doctor: { id: 'o', server_id: 2 } })).toBe('o_2');
    for (const t of [undefined, null, {}, { doctor: {} }, { doctor: { id: '' } }]) expect(bookOwnerServer(t)).toBeUndefined();
  });

  it('a doctor with no office in the rollout: off from the price list alone, no profile asked', async () => {
    priceFetch({ centers: [{ user_center_id: 'x', rollout: false }] });
    const r = renderHook(() => useReceiptLuthuliRollout(TURN, OFFICE_CENTER, DONE, true), { wrapper: wrapper() });
    expect(r.result.current.pending).toBe(true);
    await waitFor(() => expect(r.result.current).toEqual({ on: false, pending: false }));
    expect(getProfileData).not.toHaveBeenCalled();
  });

  it('the office in the rollout: on; another center of the same doctor: off', async () => {
    priceFetch(PRICE_LIST);
    let r = renderHook(() => useReceiptLuthuliRollout(TURN, OFFICE_CENTER, DONE, true), { wrapper: wrapper() });
    await waitFor(() => expect(r.result.current).toEqual({ on: true, pending: false }));
    expect(getProfileData).toHaveBeenCalledWith({ slug: 'دکتر-آیدا-اردانی-0' });
    r = renderHook(() => useReceiptLuthuliRollout(TURN, '5532', DONE, true), { wrapper: wrapper() });
    await waitFor(() => expect(r.result.current).toEqual({ on: false, pending: false }));
  });

  it("the booking's short slug unknown to the profile: the canonical slug once resolved", async () => {
    priceFetch(PRICE_LIST);
    (getProfileData as jest.Mock).mockImplementation(async ({ slug }: any) => {
      if (slug === 'دکتر-کوتاه') throw new Error('404');
      return PROFILE;
    });
    const turn = { doctor: { ...TURN.doctor, slug: 'دکتر-کوتاه' } };
    const r = renderHook(({ res }) => useReceiptLuthuliRollout(turn, OFFICE_CENTER, res, true), {
      wrapper: wrapper(),
      initialProps: { res: { done: false, slug: null } as any },
    });
    await waitFor(() => expect(getProfileData).toHaveBeenCalledWith({ slug: 'دکتر-کوتاه' }));
    expect(r.result.current.pending).toBe(true); // still resolving: not decided «off»
    r.rerender({ res: DONE });
    await waitFor(() => expect(r.result.current).toEqual({ on: true, pending: false }));
  });

  it('Luthuli down or disabled: off, nothing pending', async () => {
    (global as any).fetch = jest.fn().mockRejectedValue(new Error('down'));
    let r = renderHook(() => useReceiptLuthuliRollout(TURN, OFFICE_CENTER, DONE, true), { wrapper: wrapper() });
    await waitFor(() => expect(r.result.current).toEqual({ on: false, pending: false }));
    (global as any).fetch = jest.fn();
    r = renderHook(() => useReceiptLuthuliRollout(TURN, OFFICE_CENTER, DONE, false), { wrapper: wrapper() });
    expect(r.result.current).toEqual({ on: false, pending: false });
    expect((global as any).fetch).not.toHaveBeenCalled();
  });

  it('too slow: after the wait it settles on today\'s design and never switches, even if the answer comes later', async () => {
    jest.useFakeTimers();
    try {
      let answer: (v: any) => void = () => undefined;
      (global as any).fetch = jest.fn().mockReturnValue(new Promise(res => (answer = res)));
      const r = renderHook(() => useReceiptLuthuliRollout(TURN, OFFICE_CENTER, DONE, true), { wrapper: wrapper() });
      expect(r.result.current).toEqual({ on: false, pending: true });
      await act(async () => {
        jest.advanceTimersByTime(RECEIPT_ROLLOUT_WAIT_MS + 10);
      });
      expect(r.result.current).toEqual({ on: false, pending: false });
      await act(async () => {
        answer({ ok: true, json: async () => PRICE_LIST });
        jest.runOnlyPendingTimers();
      });
      await act(async () => {
        await Promise.resolve();
        jest.runOnlyPendingTimers();
      });
      expect(r.result.current).toEqual({ on: false, pending: false });
    } finally {
      jest.useRealTimers();
    }
  });

  it("a center that is not one of the doctor's offices: off as soon as the booking's slug answers, without waiting for the canonical slug", async () => {
    priceFetch(PRICE_LIST);
    const r = renderHook(() => useReceiptLuthuliRollout(TURN, 'some-hospital', { done: false, slug: null }, true, 'b1'), { wrapper: wrapper() });
    await waitFor(() => expect(r.result.current).toEqual({ on: false, pending: false }));
  });

  it('decided once per booking: a later change of inputs does not flip it; another booking starts over', async () => {
    priceFetch({ centers: [{ user_center_id: 'x', rollout: false }] });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const w = ({ children }: any) => React.createElement(QueryClientProvider, { client }, children);
    const r = renderHook(({ center, key }) => useReceiptLuthuliRollout(TURN, center, DONE, true, key), {
      wrapper: w,
      initialProps: { center: OFFICE_CENTER, key: 'b1' },
    });
    await waitFor(() => expect(r.result.current).toEqual({ on: false, pending: false }));
    // the price list now says the office is in (e.g. switched on meanwhile): the open receipt keeps its design
    client.setQueryData(['receiptRolloutPriceList', '330782db-15c6-11eb-9a32-005056b09c11_1'], PRICE_LIST);
    r.rerender({ center: OFFICE_CENTER, key: 'b1' });
    await act(async () => undefined);
    expect(r.result.current.on).toBe(false);
    // another booking opened in place: decided afresh
    r.rerender({ center: OFFICE_CENTER, key: 'b2' });
    await waitFor(() => expect(r.result.current).toEqual({ on: true, pending: false }));
  });

  it('the wait running out on one booking does not settle the next one', async () => {
    jest.useFakeTimers();
    try {
      (global as any).fetch = jest.fn().mockReturnValue(new Promise(() => undefined));
      const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      const w = ({ children }: any) => React.createElement(QueryClientProvider, { client }, children);
      const r = renderHook(({ key }) => useReceiptLuthuliRollout(TURN, OFFICE_CENTER, DONE, true, key), { wrapper: w, initialProps: { key: 'b1' } });
      await act(async () => {
        jest.advanceTimersByTime(RECEIPT_ROLLOUT_WAIT_MS + 10);
      });
      expect(r.result.current).toEqual({ on: false, pending: false });
      r.rerender({ key: 'b2' });
      expect(r.result.current.pending).toBe(true);
    } finally {
      jest.useRealTimers();
    }
  });
});
