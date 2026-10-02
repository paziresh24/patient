import { compactTopTitle } from './topTitle';

describe('compactTopTitle', () => {
  it('«حدود» را برمی‌دارد', () => {
    expect(compactTopTitle('<span>اولین نوبت: <b>حدود ۳ ساعت دیگر</b></span>')).toBe('<span><span class="top-title-optional">اولین </span>نوبت: <b>۳ ساعت دیگر</b></span>');
  });

  it('«کمتر از سه ساعت دیگر» را کوتاه می‌کند', () => {
    expect(compactTopTitle('اولین نوبت: <b>کمتر از سه ساعت دیگر</b>')).toBe('<span class="top-title-optional">اولین </span>نوبت: <b>تا ۳ ساعت دیگر</b>');
    expect(compactTopTitle('اولین نوبت: <b>کمتر از ۱ ساعت دیگر</b>')).toBe('<span class="top-title-optional">اولین </span>نوبت: <b>تا ۱ ساعت دیگر</b>');
  });

  it('بقیه‌ی متن‌ها دست‌نخورده می‌مانند', () => {
    const html = '<span>پاسخ: <b>آنلاین و آماده مشاوره</b></span>';
    expect(compactTopTitle(html)).toBe(html);
    expect(compactTopTitle(undefined)).toBe('');
  });
});
