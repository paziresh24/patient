import { render } from '@testing-library/react';
import DoctorRulesPanel from './DoctorRulesPanel';

jest.mock('next/config', () => () => ({ publicRuntimeConfig: {} }));

/**
 * متن قوانین ویزیت آنلاین سایت باید با صفحهٔ منتشرشدهٔ پنل (nelson-front RulesPage) و پلکان جریمهٔ چت بی‌پاسخ یکی باشد.
 * معیار کاهش/پاک‌شدن سابقه عمداً در هیچ متنی که پزشک می‌بیند نیست (تصمیم آیدا ۱۳ آبان با نظر ساجدی).
 */
const text = () => render(<DoctorRulesPanel onClose={() => {}} />).container.textContent ?? '';

describe('DoctorRulesPanel — قوانین چت بی‌پاسخ و پلکان', () => {
  it('قانون قدیمی «۳ روز متوالی ⇒ توقف» نیست', () => {
    const t = text();
    expect(t).not.toContain('۳ روز متوالی');
    expect(t).not.toContain('نوبت‌دهی به بیماران متوقف خواهد شد');
  });

  it('سه بند «۳ روز» به مدت تنظیم «بستن گفتگو» تغییر کرده است', () => {
    const t = text();
    expect(t).not.toContain('تا ۳ روز پس از ویزیت');
    expect(t).not.toContain('حداکثر تا ۳ روز می‌توانند');
    expect(t.match(/تا مدتی که پزشک در تنظیمات «بستن گفتگو» تعیین کرده است/g)?.length).toBeGreaterThanOrEqual(3);
  });

  it('مهلت ۲ ساعته، غیرفعال‌شدن و فعال‌شدن دوباره آمده است', () => {
    const t = text();
    expect(t).toContain('پاسخگویی به چت بیماران ویزیت آنلاین');
    expect(t).toContain('حداکثر ۲ ساعت پس از زمان نوبت');
    expect(t).toContain('اگر چت بیمار بی‌پاسخ بماند');
    expect(t).toContain('نوبت‌دهی آنلاین شما موقتاً غیرفعال می‌شود');
    expect(t).toContain('پس از پاسخ به همهٔ چت‌ها، نوبت‌دهی خودکار فعال می‌شود');
  });

  it('غیرفعال‌سازی دستی پشتیبانی: پایان مدت خودکار فعال نمی‌کند (پلکان همچنان خودکار)', () => {
    const t = text();
    expect(t).toContain('نقض قوانین ویزیت آنلاین');
    expect(t).toContain('نوبت‌دهی خودکار فعال نمی‌شود؛ باید خودتان از پنل فعالش کنید');
    expect(t).toContain('پس از پایان مدت، نوبت‌دهی به‌طور خودکار فعال می‌شود.');
  });

  it('پلکان تکرار با مدت‌های v2 آمده است', () => {
    const t = text();
    expect(t).toContain('در صورت تکرار چت بی‌پاسخ');
    expect(t).toContain('دفعهٔ چهارم: تا ۳ روز غیرفعال می‌ماند');
    expect(t).toContain('دفعهٔ پنجم: تا ۱ هفته');
    expect(t).toContain('دفعهٔ ششم: تا ۱ ماه');
    expect(t).toContain('دفعهٔ هفتم و بیشتر: تا ۳ ماه');
    expect(t).toContain('در هر شبانه‌روز حداکثر یک دفعه شمرده می‌شود');
  });

  it('معیار کاهش و پاک‌شدن سابقه در متن نیست', () => {
    const t = text();
    expect(t).not.toContain('پاک شدن سابقه');
    expect(t).not.toContain('۱۰ پاسخ');
    expect(t).not.toContain('۶۰ روز');
    expect(t).not.toContain('یک مرحله از سابقه');
  });
});
