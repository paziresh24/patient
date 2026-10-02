import { pushSearchHistory } from './searchHistory';

describe('pushSearchHistory', () => {
  beforeEach(() => localStorage.clear());
  const read = () => JSON.parse(localStorage.getItem('history') ?? '[]');

  it('جستجوی خالی را ذخیره نمی‌کند', () => {
    pushSearchHistory('');
    pushSearchHistory('   ');
    pushSearchHistory(undefined);
    expect(read()).toEqual([]);
  });

  it('تکراری را به آخر منتقل می‌کند', () => {
    pushSearchHistory('قلب');
    pushSearchHistory('پوست');
    pushSearchHistory('قلب');
    expect(read()).toEqual(['پوست', 'قلب']);
  });
});
