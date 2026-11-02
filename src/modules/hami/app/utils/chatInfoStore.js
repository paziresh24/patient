/**
 * اطلاعات گفت‌وگوی باز (نوبت امروز) برای خط نوبت زیر سرصفحه.
 * TicketDataTags می‌نویسد، ChatPage می‌خواند.
 */
import { useSyncExternalStore } from "react";

let state = { ticketId: null, todayAppointment: null };
const listeners = new Set();

export function setChatInfo(next) {
  if (state.ticketId === next.ticketId && state.todayAppointment?.time === next.todayAppointment?.time) return;
  state = next;
  listeners.forEach((fn) => fn());
}

export function useChatInfo() {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => state,
    () => state
  );
}

export function openChatInfoSheet(detail = {}) {
  window.dispatchEvent(new CustomEvent("openChatInfoSheet", { detail }));
}

const FA = "۰۱۲۳۴۵۶۷۸۹";
const AR = "٠١٢٣٤٥٦٧٨٩";
function toLatin(v) {
  return String(v || "").replace(/[۰-۹٠-٩]/g, (d) => {
    const i = FA.indexOf(d);
    return String(i >= 0 ? i : AR.indexOf(d));
  });
}

/** امروز به تاریخ شمسی: [سال، ماه، روز] */
function todayJalali() {
  const parts = new Intl.DateTimeFormat("en-US-u-ca-persian", {
    year: "numeric",
    month: "numeric",
    day: "numeric",
    timeZone: "Asia/Tehran",
  }).formatToParts(new Date());
  const get = (t) => Number(parts.find((p) => p.type === t)?.value);
  return [get("year"), get("month"), get("day")];
}

/** از برچسب‌های گفت‌وگو، اگر نوبتی برای امروز هست، ساعتش را برمی‌گرداند */
export function findTodayAppointment(tags) {
  const [y, m, d] = todayJalali();
  for (const t of tags || []) {
    const v = toLatin(t?.value);
    const date = v.match(/(\d{4})\/(\d{1,2})\/(\d{1,2})/);
    const time = v.match(/(\d{1,2}):(\d{2})/);
    if (!date || !time) continue;
    if (Number(date[1]) === y && Number(date[2]) === m && Number(date[3]) === d) {
      return { time: `${time[1].padStart(2, "0")}:${time[2]}`.replace(/\d/g, (c) => FA[c]), date: `${y}-${m}-${d}` };
    }
  }
  return null;
}
