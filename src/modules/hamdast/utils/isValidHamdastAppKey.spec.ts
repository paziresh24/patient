import { isValidHamdastAppKey, isValidHamdastPageKey } from './isValidHamdastAppKey';

describe('isValidHamdastAppKey', () => {
  it('accepts real hamdast slugs', () => {
    expect(isValidHamdastAppKey('khedmat')).toBe(true);
    expect(isValidHamdastAppKey('hamyar-24')).toBe(true);
  });

  it('rejects the JS-undefined URL segment that was 500ing GSSP', () => {
    expect(isValidHamdastAppKey('undefined')).toBe(false);
    expect(isValidHamdastAppKey('null')).toBe(false);
    expect(isValidHamdastAppKey('')).toBe(false);
    expect(isValidHamdastAppKey(undefined)).toBe(false);
  });
});

describe('isValidHamdastPageKey', () => {
  it('rejects gozargah-upgrade leaking into the catch-all as pageKey only when empty/undefined', () => {
    expect(isValidHamdastPageKey('gozargah')).toBe(true);
    expect(isValidHamdastPageKey('undefined')).toBe(false);
  });
});
