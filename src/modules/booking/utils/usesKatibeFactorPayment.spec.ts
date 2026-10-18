import { CENTERS } from '@/common/types/centers';
import { usesKatibeFactorPayment } from './usesKatibeFactorPayment';

describe('usesKatibeFactorPayment', () => {
  it('is true for online visit (5532) even when the earnest flag is off', () => {
    expect(usesKatibeFactorPayment(CENTERS.CONSULT, false)).toBe(true);
  });

  it('is true for a non-consult center when the earnest Katibe flag is on', () => {
    expect(usesKatibeFactorPayment('12345', true)).toBe(true);
  });

  it('is false for hospital/clinic centers without the earnest Katibe flag', () => {
    expect(usesKatibeFactorPayment('999', false)).toBe(false);
    expect(usesKatibeFactorPayment('', false)).toBe(false);
  });
});
