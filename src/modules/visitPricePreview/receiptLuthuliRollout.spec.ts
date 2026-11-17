jest.mock('@/common/apis/services/profile/getFullProfile', () => ({ getProfileData: jest.fn() }));

import React from 'react';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { getProfileData } from '@/common/apis/services/profile/getFullProfile';
import { useReceiptLuthuliRollout, getRolloutPriceList, isOfficeInRollout, receiptOwnerServer, receiptUserCenterId } from './receiptLuthuliRollout';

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

  it('the hook: on for the office in the rollout, off for another center, off when disabled or when Luthuli fails', async () => {
    (getProfileData as jest.Mock).mockResolvedValue(PROFILE);
    (global as any).fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => PRICE_LIST });
    let r = renderHook(() => useReceiptLuthuliRollout('دکتر-آیدا-اردانی-0', 'ab1c52ce-3812-43d0-b261-96ef05a50ba5', true), { wrapper: wrapper() });
    await waitFor(() => expect(r.result.current).toBe(true));
    expect(getProfileData).toHaveBeenCalledWith({ slug: 'دکتر-آیدا-اردانی-0' });

    r = renderHook(() => useReceiptLuthuliRollout('دکتر-آیدا-اردانی-0', '5532', true), { wrapper: wrapper() });
    await waitFor(() => expect((global as any).fetch).toHaveBeenCalledTimes(2));
    expect(r.result.current).toBe(false);

    (getProfileData as jest.Mock).mockClear();
    r = renderHook(() => useReceiptLuthuliRollout('دکتر-آیدا-اردانی-0', 'ab1c52ce-3812-43d0-b261-96ef05a50ba5', false), { wrapper: wrapper() });
    expect(r.result.current).toBe(false);
    expect(getProfileData).not.toHaveBeenCalled();

    (global as any).fetch = jest.fn().mockRejectedValue(new Error('down'));
    r = renderHook(() => useReceiptLuthuliRollout('دکتر-آیدا-اردانی-0', 'ab1c52ce-3812-43d0-b261-96ef05a50ba5', true), { wrapper: wrapper() });
    await waitFor(() => expect((global as any).fetch).toHaveBeenCalled());
    expect(r.result.current).toBe(false);
  });
});
