import { shouldShowProfileHeadRateBox } from './shouldShowProfileHeadRateBox';

describe('shouldShowProfileHeadRateBox', () => {
  it('hides only when the university/partner flag is explicitly false', () => {
    expect(shouldShowProfileHeadRateBox(false)).toBe(false);
  });

  it('shows when the flag is on (paziresh24 and opted-in partners)', () => {
    expect(shouldShowProfileHeadRateBox(true)).toBe(true);
  });

  it('shows when the flag is absent so non-university hosts stay unchanged', () => {
    expect(shouldShowProfileHeadRateBox(undefined)).toBe(true);
    expect(shouldShowProfileHeadRateBox()).toBe(true);
  });
});
