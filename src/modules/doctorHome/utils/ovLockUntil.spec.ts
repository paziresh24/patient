import { formatOvLockUntil, lockedUntilMessage } from './ovLockUntil';

describe('formatOvLockUntil', () => {
  const now = new Date('2026-11-03T08:00:00Z'); // ۱۱:۳۰ تهران

  it('همان روز تهران → «ساعت … امروز»', () => {
    expect(formatOvLockUntil('2026-11-03T15:00:00Z', now)).toMatch(/^ساعت .+ امروز$/);
  });

  it('فردای تهران → «ساعت … فردا»', () => {
    expect(formatOvLockUntil('2026-11-04T09:00:00Z', now)).toMatch(/^ساعت .+ فردا$/);
  });

  it('دورتر → فقط تاریخ شمسی با سال، بدون ساعت', () => {
    const out = formatOvLockUntil('2026-11-20T09:00:00Z', now);
    expect(out).toBeTruthy();
    expect(out).not.toContain('ساعت');
    expect(out).toContain('۱۴۰۵');
  });

  it('قفل یک‌ساله → سال ۱۴۰۶ در متن می‌آید', () => {
    expect(formatOvLockUntil('2027-11-03T20:30:00Z', now)).toBe('۱۳ آبان ۱۴۰۶');
  });

  it('مرز نیمه‌شب تهران درست حساب می‌شود (۲۰:۴۰Z = ۰۰:۱۰ بامداد فردای تهران)', () => {
    expect(formatOvLockUntil('2026-11-03T20:40:00Z', now)).toMatch(/فردا$/);
  });

  it('تاریخ نامعتبر → null', () => {
    expect(formatOvLockUntil('abc', now)).toBeNull();
  });

  it('متن قفل', () => {
    expect(lockedUntilMessage('ساعت ۱۴:۰۰ امروز')).toBe(
      'به‌دلیل نقض قوانین ویزیت آنلاین پذیرش۲۴، نوبت‌دهی ویزیت آنلاین شما تا ساعت ۱۴:۰۰ امروز غیرفعال است و پس از آن به‌طور خودکار فعال می‌شود.',
    );
  });
});
