import { ageFrom, isoToPersianText, jalaliToGregorian, normaliseBirth, persianToIso } from './birthDate';

describe('birthDate', () => {
  it('converts Persian dates to Gregorian', () => {
    expect(jalaliToGregorian(1372, 12, 3)).toEqual([1994, 2, 22]);
    expect(jalaliToGregorian(1403, 1, 1)).toEqual([2024, 3, 20]);
    expect(jalaliToGregorian(1399, 12, 30)).toEqual([2021, 3, 20]);
  });
  it('reads a typed Persian date, Persian digits too, and refuses a future or broken one', () => {
    expect(persianToIso('۱۳۷۲/۱۲/۰۳')).toBe('1994-02-22');
    expect(persianToIso('1397/3/12')).toBe('2018-06-02');
    expect(persianToIso('1372/13/01')).toBeUndefined();
    expect(persianToIso('1500/01/01', new Date('2026-11-24'))).toBeUndefined();
    expect(persianToIso('abc')).toBeUndefined();
  });
  it('normalises the inquiry ISO and the account Persian date', () => {
    expect(normaliseBirth('1990-01-01')).toBe('1990-01-01');
    expect(normaliseBirth('1990-01-01T00:00:00.000Z')).toBe('1990-01-01');
    expect(normaliseBirth('1372/12/03')).toBe('1994-02-22');
    expect(normaliseBirth(undefined)).toBeUndefined();
  });
  it('counts full years', () => {
    const today = new Date('2026-11-24T00:00:00Z');
    expect(ageFrom('2018-06-02', today)).toBe(8);
    expect(ageFrom('2011-11-25', today)).toBe(14);
    expect(ageFrom('2011-11-24', today)).toBe(15);
    expect(ageFrom(undefined, today)).toBeUndefined();
  });
  it('shows a Gregorian date as Persian', () => {
    expect(isoToPersianText('1994-02-22')).toBe('۱۳۷۲/۱۲/۰۳');
  });
});
