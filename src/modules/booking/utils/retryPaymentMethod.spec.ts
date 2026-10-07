import { pickRetryPaymentMethod } from './retryPaymentMethod';

describe('pickRetryPaymentMethod', () => {
  const methods = ['saman', 'mellat', 'snapp', 'wallet'];

  it('switches a failed bank gateway to another bank', () => {
    expect(pickRetryPaymentMethod('saman', methods)).toBe('mellat');
    expect(pickRetryPaymentMethod('mellat', methods)).toBe('saman');
  });

  it('keeps the bank when it is the only one', () => {
    expect(pickRetryPaymentMethod('saman', ['saman', 'snapp'])).toBe('saman');
  });

  it('never moves a non-bank method (installments, wallet) to a bank', () => {
    expect(pickRetryPaymentMethod('snapp', methods)).toBe('snapp');
    expect(pickRetryPaymentMethod('wallet', methods)).toBe('wallet');
  });

  it('keeps the previous method when the list is unknown', () => {
    expect(pickRetryPaymentMethod('saman', [])).toBe('saman');
    expect(pickRetryPaymentMethod(undefined, methods)).toBeUndefined();
  });
});
