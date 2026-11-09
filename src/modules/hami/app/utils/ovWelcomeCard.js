/**
 * توابع خالص (بدون React) برای کارت خوش‌آمد ویزیت آنلاین (tip_card، طرح v3 نیک/اردانی،
 * پیام ۲ از ۴، ۲۲ مهر ۱۴۰۵). همه‌چیز به وقت Asia/Tehran و با ساعت دستگاه حساب می‌شود.
 */
import { toPersianDigits } from "./persianDate";
import { clipSlotsToWindow } from "./ovWelcomeWindow";

const JALALI_MONTHS = [
  "فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور",
  "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند",
];

/** "امروز" به وقت Asia/Tehran، به‌شکل "YYYY-MM-DD" (میلادی، همان قالب schedule[].date). */
export function tehranTodayDateStr(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tehran",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const map = {};
  for (const p of parts) map[p.type] = p.value;
  return `${map.year}-${map.month}-${map.day}`;
}

/** ساعت:دقیقهٔ الان به وقت Asia/Tehran، به‌شکل "HH:MM". */
export function tehranNowTimeStr(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Tehran",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now);
  const map = {};
  for (const p of parts) map[p.type] = p.value;
  const hour = map.hour === "24" ? "00" : map.hour;
  return `${hour}:${map.minute}`;
}

function dateStrToUtcMidnight(dateStr) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr || "");
  if (!m) return NaN;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

/** تعداد روز (dateStr - todayStr)، هر دو "YYYY-MM-DD". */
export function daysFromToday(dateStr, now = new Date()) {
  const a = dateStrToUtcMidnight(dateStr);
  const b = dateStrToUtcMidnight(tehranTodayDateStr(now));
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  return Math.round((a - b) / 86400000);
}

/** امروز/فردا/پس‌فردا/weekday — طبق قاعدهٔ طرح v3. */
export function relativeDayLabel(dateStr, weekday, now = new Date()) {
  const diff = daysFromToday(dateStr, now);
  if (diff === 0) return "امروز";
  if (diff === 1) return "فردا";
  if (diff === 2) return "پس‌فردا";
  return weekday || "";
}

/** "1405/07/30" → "۳۰ مهر" */
export function jalaliDayMonth(jalaliDateStr) {
  const m = /^\d{3,4}\/(\d{2})\/(\d{2})$/.exec(jalaliDateStr || "");
  if (!m) return "";
  const month = JALALI_MONTHS[Number(m[1]) - 1];
  if (!month) return "";
  return `${toPersianDigits(Number(m[2]))} ${month}`;
}

function clockParts(hhmm) {
  const m = /^(\d{2}):(\d{2})/.exec(hhmm || "");
  return m ? { hour: Number(m[1]), minute: m[2] } : null;
}

function hourLabel(hour) {
  if (hour === 0) return "بامداد";
  if (hour >= 1 && hour <= 11) return "صبح";
  if (hour === 12) return "ظهر";
  return null;
}

/** "08:00" → { time: "۸:۰۰", label: "صبح" } ، "14:00" → { time: "۱۴:۰۰", label: null } (طرح v4: ستون‌بندی ردیف‌ها). */
export function formatClockParts(hhmm) {
  const parts = clockParts(hhmm);
  if (!parts) return { time: "", label: null };
  return {
    time: `${toPersianDigits(parts.hour)}:${toPersianDigits(parts.minute)}`,
    label: hourLabel(parts.hour),
  };
}

/** "13:30" → "۱۳:۳۰" (بدون برچسب؛ خط نوبت). */
export function formatClockPlain(hhmm) {
  const parts = clockParts(hhmm);
  if (!parts) return "";
  const hourStr = String(parts.hour).padStart(2, "0");
  return toPersianDigits(`${hourStr}:${parts.minute}`);
}

/** تاریخ/ساعت محلی (وقت تهران) را از رشتهٔ ISO با آفست (مثل visit.at) جدا می‌کند. */
export function splitLocalIso(iso) {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(iso || "");
  return m ? { date: m[1], time: m[2] } : null;
}

/**
 * روزهای گذشته حذف؛ ساعت هر روز به «شروع مؤثر» بریده می‌شود: دیرترِ شروع شیفت، الان و زمان نوبت
 * (visitAt = card.visit.at، ISO تهران). بازه‌ای که پایانش گذشته حذف می‌شود.
 */
export function filterFutureSchedule(schedule, now = new Date(), visitAt = null) {
  const todayStr = tehranTodayDateStr(now);
  const nowTime = tehranNowTimeStr(now);
  const visit = visitAt ? splitLocalIso(visitAt) : null;
  return (Array.isArray(schedule) ? schedule : [])
    .filter((day) => day && dateStrToUtcMidnight(day.date) >= dateStrToUtcMidnight(todayStr))
    // روزِ قبل از روز نوبت پاسخی ندارد (حتی «در مرخصی» هم نمایش داده نمی‌شود)
    .filter((day) => !visit || day.date >= visit.date)
    .map((day) => ({ ...day, slots: clipSlotsToWindow(day, todayStr, nowTime, visit) }))
    .filter((day) => day.on_leave || day.slots.length > 0);
}

/**
 * ردیف برجسته: اگر الان داخل یکی از بازه‌هاست همان (isNow=true)، وگرنه اولین بازهٔ آینده
 * (isNow=false). فرض: schedule از قبل به ترتیب زمانی است.
 */
export function findHighlightedRow(filteredSchedule, now = new Date()) {
  const todayStr = tehranTodayDateStr(now);
  const nowTime = tehranNowTimeStr(now);
  const today = filteredSchedule.find((d) => d.date === todayStr);
  if (today && !today.on_leave) {
    const slotIndex = (today.slots || []).findIndex((s) => s.from <= nowTime && nowTime <= s.to);
    if (slotIndex >= 0) {
      return { dayIndex: filteredSchedule.indexOf(today), slotIndex, isNow: true };
    }
  }
  for (let dayIndex = 0; dayIndex < filteredSchedule.length; dayIndex += 1) {
    const day = filteredSchedule[dayIndex];
    if (day.on_leave || !(day.slots || []).length) continue;
    return { dayIndex, slotIndex: 0, isNow: false };
  }
  return null;
}

function daySignature(day) {
  return JSON.stringify({ on_leave: !!day.on_leave, slots: day.slots || [] });
}

/**
 * بیش از ۳ روز: سه روز اول جدا، بعد روزهای پشت‌سرهم با ساعت یکسان در یک ردیف گروهی («پنج‌شنبه –
 * شنبه»)، حداکثر ۴ خط، بقیه با «و N روز دیگر». خروجی: آرایه‌ای از ردیف‌های آمادهٔ نمایش.
 */
export function groupScheduleRows(filteredSchedule, now = new Date()) {
  const days = filteredSchedule || [];
  if (days.length <= 3) {
    return days.map((day) => ({ type: "day", day }));
  }

  const rows = days.slice(0, 3).map((day) => ({ type: "day", day }));
  const rest = days.slice(3);

  const firstGroup = [rest[0]];
  const signature = daySignature(rest[0]);
  let i = 1;
  while (i < rest.length && daySignature(rest[i]) === signature) {
    firstGroup.push(rest[i]);
    i += 1;
  }

  rows.push({
    type: "group",
    fromDay: firstGroup[0],
    toDay: firstGroup[firstGroup.length - 1],
    now,
  });

  const remainingCount = rest.length - firstGroup.length;
  if (remainingCount > 0) {
    rows.push({ type: "more", count: remainingCount });
  }

  return rows;
}
