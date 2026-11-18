const mockGet = jest.fn();

jest.mock('@growthbook/growthbook-react', () => ({ useFeatureIsOn: () => true }));
jest.mock('@/common/apis/client', () => ({ apiGatewayClient: { get: (...args: unknown[]) => mockGet(...args) } }));
jest.mock('@/common/services/splunk', () => ({ splunkInstance: () => ({ sendEvent: jest.fn() }) }));

import { getBookingInvoiceByAny } from './useRefundReceipt';

const ok = { data: { status: true, data: { paid_amount: 90000, payment: null, canceled_at: null, refund: null } } };
const http = (status: number) => Object.assign(new Error(`HTTP ${status}`), { response: { status } });
const askedIds = () => mockGet.mock.calls.map(c => String(c[0]).split('/bookings/')[1].replace('/invoice', ''));

beforeEach(() => mockGet.mockReset());

describe('getBookingInvoiceByAny (ref_id برای چک‌اوت جدید، book_id برای مسیر قدیم)', () => {
  it('اگر اولین شناسه 404 بود، شناسهٔ بعدی را می‌پرسد', async () => {
    mockGet.mockRejectedValueOnce(http(404)).mockResolvedValueOnce(ok);
    const r = await getBookingInvoiceByAny(['c555f2a5614bd86', '0515be9c-e30f']);
    expect(r?.paid_amount).toBe(90000);
    expect(askedIds()).toEqual(['c555f2a5614bd86', '0515be9c-e30f']);
  });

  it('با اولین شناسهٔ موفق می‌ایستد', async () => {
    mockGet.mockResolvedValueOnce(ok);
    await getBookingInvoiceByAny(['c555f2a5614bd86', 'other']);
    expect(mockGet).toHaveBeenCalledTimes(1);
  });

  it('خطای غیر از 404 (مثلاً ۴۰۳ بدون ورود) فوراً می‌ایستد', async () => {
    mockGet.mockRejectedValueOnce(http(403));
    await expect(getBookingInvoiceByAny(['a', 'b'])).rejects.toMatchObject({ response: { status: 403 } });
    expect(mockGet).toHaveBeenCalledTimes(1);
  });

  it('همهٔ شناسه‌ها 404: همان 404 برمی‌گردد (نوبت پرداخت‌شدهٔ کتیبه نیست)', async () => {
    mockGet.mockRejectedValue(http(404));
    await expect(getBookingInvoiceByAny(['a', 'b'])).rejects.toMatchObject({ response: { status: 404 } });
    expect(mockGet).toHaveBeenCalledTimes(2);
  });
});
