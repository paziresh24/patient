import {
  classifyComplaint,
  daysSince,
  detectAbroadTimezone,
  formatScheduleRanges,
  isDayOutsideWorkhours,
  isMinuteInSchedules,
  schedulesOnDate,
  summarizeComplaintReviews,
} from './quickSuggestions';

const slot = (day: string, from_hour: string, to_hour: string, extra: Record<string, string | null> = {}) => ({
  day,
  from_hour,
  to_hour,
  from_date: null,
  to_date: null,
  ...extra,
});

// 2026-10-24 شنبه است، 2026-10-23 جمعه
describe('quickSuggestions — ساعت کاری', () => {
  const clinic = [slot('saturday', '10:00:00', '14:00:00'), slot('saturday', '17:00:00', '20:00:00')];

  it('روزی که ساعت کاری دارد بیرون از ساعت کاری نیست', () => {
    expect(isDayOutsideWorkhours({ a: clinic }, '2026-10-24')).toBe(false);
  });

  it('روزی که هیچ مرکزی ساعت ندارد پیشنهاد می‌گیرد', () => {
    expect(isDayOutsideWorkhours({ a: clinic, b: [] }, '2026-10-23')).toBe(true);
  });

  it('پزشک بدون هیچ ساعت کاری پیشنهاد «افزودن روز» نمی‌گیرد', () => {
    expect(isDayOutsideWorkhours({ a: [] }, '2026-10-23')).toBe(false);
  });

  it('بازه‌ی تاریخ‌دار بیرون از بازه حساب نمی‌شود', () => {
    const dated = [slot('saturday', '10:00:00', '12:00:00', { from_date: '2026-11-01', to_date: null })];
    expect(schedulesOnDate(dated, '2026-10-24')).toHaveLength(0);
  });

  it('ساعت الان داخل/بیرون بازه', () => {
    const today = schedulesOnDate(clinic, '2026-10-24');
    expect(isMinuteInSchedules(today, 11 * 60)).toBe(true);
    expect(isMinuteInSchedules(today, 15 * 60)).toBe(false);
    expect(isMinuteInSchedules(today, 14 * 60)).toBe(false);
    expect(formatScheduleRanges(today)).toBe('10:00 تا 14:00، 17:00 تا 20:00');
  });
});

describe('quickSuggestions — خارج از ایران و غیبت', () => {
  it('تهران خارج نیست، برلین هست', () => {
    expect(detectAbroadTimezone('Asia/Tehran', -210)).toBeNull();
    expect(detectAbroadTimezone('Iran', -210)).toBeNull();
    expect(detectAbroadTimezone('Europe/Berlin', -60)).toBe('Europe/Berlin');
  });

  it('بدون نام منطقه از اختلاف ساعت تشخیص می‌دهد', () => {
    expect(detectAbroadTimezone(undefined, -210)).toBeNull();
    expect(detectAbroadTimezone(undefined, -240)).toBe('UTC+4:00');
  });

  it('روزهای گذشته از آخرین ورود', () => {
    const now = new Date('2026-10-22T10:00:00Z');
    expect(daysSince('2026-09-22T10:00:00Z', now)).toBe(30);
    expect(daysSince(null, now)).toBeNull();
    expect(daysSince('garbage', now)).toBeNull();
  });
});

describe('quickSuggestions — گلایه‌ی بیماران', () => {
  it('عبارت‌های مشخص را می‌شناسد و «مشکلی نبود» را نه', () => {
    expect(classifyComplaint('رفتیم مطب ولی دکتر نبود')).toBe('absent');
    expect(classifyComplaint('مطب تعطیل بود و کسی خبر نداد')).toBe('absent');
    expect(classifyComplaint('دو ساعت منتظر ماندیم')).toBe('waiting');
    expect(classifyComplaint('خیلی معطل شدیم')).toBe('waiting');
    expect(classifyComplaint('مشکلی نبود، دکتر عالی بود')).toBeNull();
    expect(classifyComplaint('اصلا معطل نشدیم، بدون تأخیر')).toBeNull();
    expect(classifyComplaint('تأخیر زیاد داشت')).toBe('waiting');
  });

  it('فقط نظرهای بازه‌ی اخیر را می‌شمارد', () => {
    const now = new Date('2026-10-22T10:00:00Z');
    const summary = summarizeComplaintReviews(
      [
        { created_at: '2026-10-20 10:00:00', description: 'دکتر نیومد' },
        { created_at: '2026-10-10 10:00:00', description: 'سه ساعت معطل شدیم' },
        { created_at: '2026-10-11 10:00:00', description: 'عالی بود' },
        { created_at: '2026-05-01 10:00:00', description: 'دکتر نبود' },
      ],
      { days: 60, now },
    );
    expect(summary.total).toBe(2);
    expect(summary.byCategory).toEqual({ absent: 1, waiting: 1 });
    expect(summary.sample).toBe('دکتر نیومد');
  });

  it('فیلدهای فرم نظر (زمان انتظار و دلیل ویزیت‌نشدن) را بدون متن هم می‌شمارد', () => {
    const now = new Date('2026-10-22T10:00:00Z');
    const summary = summarizeComplaintReviews(
      [
        { created_at: '2026-10-20 10:00:00', waiting_time: 2, description: '' },
        { created_at: '2026-10-19 10:00:00', waiting_time: 1, description: 'خوب بود' },
        { created_at: '2026-10-18 10:00:00', visit_status: 'not_visited', not_visited_reasons: 'عدم حضو پزشک' },
        { created_at: '2026-10-17 10:00:00', visit_status: 'not_visited', not_visited_reasons: 'بسته بودن مطب' },
        { created_at: '2026-10-16 10:00:00', visit_status: 'not_visited', not_visited_reasons: 'پشیمان شدم' },
      ],
      { days: 60, now },
    );
    expect(summary.byCategory).toEqual({ waiting: 1, absent: 2 });
    expect(summary.sample).toBeUndefined();
  });
});
