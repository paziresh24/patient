import { faSeat } from './constants';

describe('faSeat', () => {
  it('says the place in line in words, never «نفر ۲۰ ام»', () => {
    expect(faSeat(1)).toBe('نفر اول');
    expect(faSeat(2)).toBe('نفر دوم');
    expect(faSeat(3)).toBe('نفر سوم');
    expect(faSeat(13)).toBe('نفر سیزدهم');
    expect(faSeat(20)).toBe('نفر بیستم');
    expect(faSeat(21)).toBe('نفر بیست و یکم');
    expect(faSeat(30)).toBe('نفر سی‌ام');
    expect(faSeat(0)).toBe('نفر اول');
  });
});
