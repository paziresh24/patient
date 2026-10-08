import {
  buildTopupUrl,
  clearPendingTopup,
  computeTopupAmountRial,
  loadPendingTopup,
  savePendingTopup,
  stripTopupParams,
} from './topupFirst';

describe('computeTopupAmountRial', () => {
  it('sends the whole invoice, never minus the wallet balance', () => {
    expect(computeTopupAmountRial(1_090_000)).toBe(1_090_000);
  });
  it('adds the optional extra top-up', () => {
    expect(computeTopupAmountRial(1_090_000, 1_000_000)).toBe(2_090_000);
  });
  it('treats bad input as zero', () => {
    expect(computeTopupAmountRial(NaN, -5)).toBe(0);
  });
});

describe('topup urls', () => {
  const page = 'https://www.paziresh24.com/factor/v2/dr-x/12/?a=1';
  it('builds a Katibe topup url with success and cancel return links', () => {
    const url = new URL(buildTopupUrl({ amountRial: 500_000, uuid: 'u1', pageUrl: page }));
    expect(url.pathname).toBe('/katibe/v1/topups');
    expect(url.searchParams.get('amount')).toBe('500000');
    expect(url.searchParams.get('uuid')).toBe('u1');
    const ok = new URL(url.searchParams.get('returnlink')!);
    expect(ok.searchParams.get('topup_return')).toBe('success');
    expect(ok.searchParams.get('topup_uuid')).toBe('u1');
    expect(ok.searchParams.get('a')).toBe('1');
    expect(new URL(url.searchParams.get('cancel_returnlink')!).searchParams.get('topup_return')).toBe('cancel');
  });
  it('passes center, gateway, tax and discount like the legacy booking topup', () => {
    const url = new URL(
      buildTopupUrl({ amountRial: 3_502_000, uuid: 'u1', pageUrl: page, centerId: '5532', paymentMethod: 'saman', taxRial: 102_000, discountRial: 0 }),
    );
    expect(url.searchParams.get('center_id')).toBe('5532');
    expect(url.searchParams.get('payment_method')).toBe('saman');
    expect(url.searchParams.get('tax_amount')).toBe('102000');
    expect(url.searchParams.get('discount_amount')).toBe('0');
  });
  it('strips the return params', () => {
    expect(stripTopupParams(`${page}&topup_return=success&topup_uuid=u1`)).toBe(page);
  });
});

describe('pending topup storage', () => {
  const pending = { uuid: 'u1', centerId: '5532', serviceId: 's', userCenterId: 'uc', requiredRial: 10, createdAt: 1000 };
  afterEach(clearPendingTopup);
  it('loads only a matching, fresh entry', () => {
    savePendingTopup(pending);
    expect(loadPendingTopup('u1', 2000)).toEqual(pending);
    expect(loadPendingTopup('other', 2000)).toBeNull();
    expect(loadPendingTopup('u1', 1000 + 2 * 60 * 60 * 1000)).toBeNull();
  });
});
