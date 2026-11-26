import {
  daysSince,
  detectAbroadTimezone,
  formatScheduleRanges,
  isDayOutsideWorkhours,
  isMinuteInSchedules,
  schedulesOnDate,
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

import { buildVacationPresets, dayWorkhourState, mergedDayRanges } from './quickSuggestions';

describe('quickSuggestions — روز کوتاه و گزینه‌های تعطیلی', () => {
  const slot2 = (day: string, from_hour: string, to_hour: string) => ({ day, from_hour, to_hour, from_date: null, to_date: null });

  it('جمعه‌ی ۵ دقیقه‌ای «کوتاه» است، روز بی‌ساعت «off»', () => {
    const online = [slot2('friday', '16:20:00', '16:25:00'), slot2('thursday', '08:00:00', '14:00:00')];
    expect(dayWorkhourState({ online }, '2026-10-23')).toMatchObject({ state: 'short', minutes: 5 });
    expect(dayWorkhourState({ online }, '2026-10-24')).toMatchObject({ state: 'off', minutes: 0 });
    expect(dayWorkhourState({ online }, '2026-10-22')).toMatchObject({ state: 'normal' });
    expect(dayWorkhourState({ online: [] }, '2026-10-22')).toBeNull();
  });

  it('بازه‌های هم‌پوشان دو خدمت یکی می‌شوند', () => {
    expect(mergedDayRanges([slot2('x', '08:00', '14:00'), slot2('x', '13:00', '15:00'), slot2('x', '18:00', '21:00')])).toEqual([
      { from: 480, to: 900 },
      { from: 1080, to: 1260 },
    ]);
  });

  it('گزینه‌ها از شیفت‌های باقی‌مانده‌ی امروز ساخته می‌شوند', () => {
    const ranges = [{ from: 480, to: 840 }, { from: 1080, to: 1260 }];
    const presets = buildVacationPresets(ranges, { nowMinute: 600 });
    expect(presets.map(p => p.label)).toEqual(['از الان تا آخر روز', 'بقیه‌ی شیفت 10:00 تا 14:00', 'شیفت 18:00 تا 21:00', 'تمام روز']);
    expect(presets[0].hint).toBe('ساعت کاری باقی‌مانده: 10:00 تا 14:00، 18:00 تا 21:00');
    // روز آینده: «از الان» ندارد، شیفت‌ها کامل‌اند
    expect(buildVacationPresets(ranges, { nowMinute: null }).map(p => p.id)).toEqual(['shift-480', 'shift-1080', 'full']);
    // یک شیفت: شیفتِ جدا تکراری است
    expect(buildVacationPresets([{ from: 480, to: 840 }], { nowMinute: null }).map(p => p.id)).toEqual(['full']);
  });
});

import { recentWaitingImproved } from './quickSuggestions';

describe('quickSuggestions — روند و اصلاح', () => {
  it('پنج نظر اخیر همه کمتر از نیم ساعت = معطلی اصلاح شده', () => {
    const recent = [1, 2, 3, 4, 5].map(i => ({ created_at: `2026-10-1${i} 10:00:00`, waiting_time: 0 }));
    expect(recentWaitingImproved([...recent, { created_at: '2026-09-01 10:00:00', waiting_time: 3 }])).toBe(true);
    expect(recentWaitingImproved([...recent.slice(0, 4), { created_at: '2026-10-20 10:00:00', waiting_time: 2 }])).toBe(false);
    expect(recentWaitingImproved(recent.slice(0, 3))).toBe(false);
  });
});

import { suggestionPriority } from './quickSuggestions';

describe('quickSuggestions — اولویت', () => {
  it('آسیب مستقیم به بیمار بالاتر از یادآوری‌ها', () => {
    const keys = ['long-absence', 'short-day:x', 'day-off:x', 'sanje:in_person_waiting:60', 'abroad:Asia/Kabul', 'sanje:inperson_absence:3'];
    const sorted = [...keys].sort((a, b) => suggestionPriority(a, { daysAhead: 0 }) - suggestionPriority(b, { daysAhead: 0 }));
    expect(sorted).toEqual(['sanje:inperson_absence:3', 'abroad:Asia/Kabul', 'day-off:x', 'sanje:in_person_waiting:60', 'short-day:x', 'long-absence']);
    expect(suggestionPriority('day-off:x', { daysAhead: 5 })).toBeGreaterThan(suggestionPriority('short-day:x', { daysAhead: 5 }));
  });
});
