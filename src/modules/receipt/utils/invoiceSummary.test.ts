import { buildInvoiceSummary, ONLINE_TOTAL_NOTE, VAT_ROW_TITLE } from './invoiceSummary';
import type { BookingInvoice } from '../apis/bookingInvoice';

const onlineServices = [{ id: 's1', title: 'ویزیت', service_free_price: 990000, discount: 0, cost: 1490000 }];

const invoice = (overrides: Partial<BookingInvoice> = {}): BookingInvoice => ({
  book_id: 'b1',
  ref_id: '2583103388',
  center_id: '5532',
  currency: 'IRR',
  state: 'paid',
  base_amount: 1490000,
  discount_amount: 0,
  vat_amount: 44700,
  paid_amount: 1534700,
  consistent: true,
  canceled_at: null,
  ...overrides,
});

describe('buildInvoiceSummary', () => {
  it('flag off keeps the legacy invoice', () => {
    const s = buildInvoiceSummary(onlineServices, '5532', { status: 'off' });
    expect(s.services[0].price).toBe(990000);
    expect(s.total).toBe(1490000);
    expect(s.extraRows).toEqual([]);
  });

  it('online visit shows VAT and the paid total (ticket 818110)', () => {
    const s = buildInvoiceSummary(onlineServices, '5532', { status: 'success', data: invoice() });
    expect(s.services[0].price).toBe(1490000);
    expect(s.extraRows).toEqual([{ key: 'vat', title: VAT_ROW_TITLE, amount: 44700 }]);
    expect(s.total).toBe(1534700);
  });

  it('partial discount shows discount and VAT separately', () => {
    const services = [{ id: 's1', title: 'ویزیت', cost: 910000 }];
    const data = invoice({ base_amount: 910000, discount_amount: 91000, vat_amount: 18200, paid_amount: 837200 });
    const s = buildInvoiceSummary(services, '5532', { status: 'success', data });
    expect(s.extraRows.map(r => r.amount)).toEqual([-91000, 18200]);
    expect(s.total).toBe(837200);
  });

  it('full discount prints zero paid', () => {
    const services = [{ id: 's1', title: 'ویزیت', cost: 100010 }];
    const data = invoice({ base_amount: 100010, discount_amount: 100010, vat_amount: 0, paid_amount: 0 });
    const s = buildInvoiceSummary(services, '5532', { status: 'success', data });
    expect(s.total).toBe(0);
  });

  it('while loading there is no total to print', () => {
    const s = buildInvoiceSummary(onlineServices, '5532', { status: 'loading' });
    expect(s.loading).toBe(true);
    expect(s.total).toBeNull();
  });

  it('online visit without Katibe data never prints the receipt cost as the total', () => {
    const s = buildInvoiceSummary(onlineServices, '5532', { status: 'error' });
    expect(s.total).toBeNull();
    expect(s.note).toBe(ONLINE_TOTAL_NOTE);
  });

  it('inconsistent or mismatched data is not trusted', () => {
    expect(buildInvoiceSummary(onlineServices, '5532', { status: 'success', data: invoice({ consistent: false }) }).total).toBeNull();
    expect(buildInvoiceSummary(onlineServices, '5532', { status: 'success', data: invoice({ base_amount: 1 }) }).total).toBeNull();
    expect(buildInvoiceSummary(onlineServices, '5532', { status: 'success', data: invoice({ state: 'canceled' }) }).total).toBeNull();
  });

  it('in-person booking without Katibe data falls back to the booked cost', () => {
    const services = [{ id: 's1', title: 'ویزیت', service_free_price: 8951000, cost: 1000000 }];
    const s = buildInvoiceSummary(services, '188', { status: 'error' });
    expect(s.services[0].price).toBe(1000000);
    expect(s.total).toBe(1000000);
  });
});
