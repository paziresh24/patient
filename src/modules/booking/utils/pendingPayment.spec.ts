import { markBookPaid, clearPendingPayment, markPendingPaymentShown, readPendingPayment, savePendingPayment, PENDING_PAYMENT_TTL_MS, shouldOpenPendingPaymentSheet } from './pendingPayment';

describe('pendingPayment', () => {
  const factorPath = '/factor/v2/dr-x/123/';
  const t0 = 1_800_000_000_000;
  const save = () => savePendingPayment({ bookId: 'b1', centerId: '5532', paymentMethod: 'saman', factorPath }, t0);

  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
  });

  it('returns the last gateway trip of this tab', () => {
    save();
    expect(readPendingPayment(t0 + 60_000)).toMatchObject({ bookId: 'b1', factorPath, at: t0, shownElsewhere: false });
  });

  it('expires before the reserved slot is released', () => {
    save();
    expect(readPendingPayment(t0 + PENDING_PAYMENT_TTL_MS + 1)).toBeUndefined();
    expect(PENDING_PAYMENT_TTL_MS).toBeLessThan(21 * 60_000);
  });

  it('opens only on the factor page the trip started from (owner, 2026-10-08)', () => {
    save();
    const p = readPendingPayment(t0)!;
    expect(shouldOpenPendingPaymentSheet(p, factorPath)).toBe(true);
    expect(shouldOpenPendingPaymentSheet(p, '/s/tehran/')).toBe(false);
    expect(shouldOpenPendingPaymentSheet(p, '/dr/x')).toBe(false);
  });

  it('is gone once cleared (paid, cancelled or expired book)', () => {
    save();
    clearPendingPayment();
    expect(readPendingPayment(t0 + 1000)).toBeUndefined();
  });

  it('never opens on the receipt or the gateway return pages', () => {
    save();
    expect(shouldOpenPendingPaymentSheet(readPendingPayment(t0)!, '/receipt/5532/b1')).toBe(false);
  });

  it('never opens for an in-person (prepaid clinic) booking — the sheet is online-visit only', () => {
    savePendingPayment({ bookId: 'b2', centerId: '9aa4df9c-ad8c-4676-8840-29d9c4b86aab', factorPath }, t0);
    expect(shouldOpenPendingPaymentSheet(readPendingPayment(t0)!, factorPath)).toBe(false);
    expect(shouldOpenPendingPaymentSheet(readPendingPayment(t0)!, '/s/tehran/')).toBe(false);
  });

  it('is never offered once the book was paid in another tab (receipt opened elsewhere)', () => {
    save();
    markBookPaid('b1', t0);
    expect(readPendingPayment(t0 + 1000)).toBeUndefined();
  });

  it('a paid mark for another book does not hide this one', () => {
    save();
    markBookPaid('other', t0);
    expect(readPendingPayment(t0 + 1000)?.bookId).toBe('b1');
  });

  it('survives broken storage without throwing', () => {
    sessionStorage.setItem('factor_pending_payment', '{not json');
    expect(readPendingPayment(t0)).toBeUndefined();
  });
});
