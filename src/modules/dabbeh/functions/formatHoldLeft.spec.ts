import { formatHoldLeft } from './formatHoldLeft';

describe('formatHoldLeft', () => {
  it('says minutes and seconds in words', () => {
    expect(formatHoldLeft(17 * 60 + 52)).toBe('۱۷ دقیقه و ۵۲ ثانیه');
    expect(formatHoldLeft(20 * 60)).toBe('۲۰ دقیقه');
    expect(formatHoldLeft(61)).toBe('۱ دقیقه و ۱ ثانیه');
    expect(formatHoldLeft(52)).toBe('۵۲ ثانیه');
    expect(formatHoldLeft(1.9)).toBe('۱ ثانیه');
  });

  it('is null once nothing is left (or the time is unknown)', () => {
    expect(formatHoldLeft(0)).toBeNull();
    expect(formatHoldLeft(-5)).toBeNull();
    expect(formatHoldLeft(Number.NaN)).toBeNull();
  });
});
