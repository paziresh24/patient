/**
 * برش ساعت‌های پاسخ‌گویی کارت خوش‌آمد به «شروع مؤثر» (خالص، بدون import — با node:test قابل اجرا).
 *
 * قاعده (اردانی ۱۴۰۵/۰۸/۱۷): شروع مؤثر = دیرترِ «شروع شیفت»، «الان» و «زمان نوبت».
 *  - داخل شیفت و بعد از نوبت ⇒ از الان تا پایان شیفت
 *  - داخل شیفت و قبل از نوبت ⇒ از زمان نوبت تا پایان شیفت
 *  - روزهای قبل از روز نوبت ⇒ هیچ ساعتی
 * همهٔ ساعت‌ها رشتهٔ «HH:MM» به وقت تهران‌اند؛ مقایسهٔ رشته‌ای درست است.
 */

/** @param {{date:string, slots?:{from:string,to:string}[]}} day
 *  @param {string} todayStr «YYYY-MM-DD» امروزِ تهران  @param {string} nowTime «HH:MM»
 *  @param {{date:string,time:string}|null} visit روز/ساعت نوبت (وقت تهران) */
export function clipSlotsToWindow(day, todayStr, nowTime, visit = null) {
  const slots = Array.isArray(day.slots) ? day.slots : [];
  if (visit && visit.date && day.date < visit.date) return [];
  let start = "";
  if (day.date === todayStr) start = nowTime;
  if (visit && visit.date === day.date && visit.time > start) start = visit.time;
  if (!start) return slots;
  return slots
    .filter((slot) => slot.to > start)
    .map((slot) => (slot.from < start ? { ...slot, from: start } : slot));
}
