import { getClosedTextOverride } from './closedTextOverride';

describe('getClosedTextOverride', () => {
  it('returns the custom text only for the listed profile', () => {
    expect(getClosedTextOverride('دکتر-داود-شفیعی-2')).toBe(
      'زمان نوبت دهی در بیمارستان فوق تخصصی قلب شهید دکتر چمران به پایان رسیده است.',
    );
    expect(getClosedTextOverride('دکتر-داود-شفیعی-1')).toBeUndefined();
    expect(getClosedTextOverride('دکتر-دیگر-1')).toBeUndefined();
    expect(getClosedTextOverride(undefined)).toBeUndefined();
  });
});
