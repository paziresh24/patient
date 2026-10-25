// نماد کنار پیام‌های سامانه: از روی نوع رویداد (system) و اگر کلی بود، از روی متن پیام
export const PATHS = {
  phone: "M5 4h4l2 5l-2.5 1.5a11 11 0 0 0 5 5l1.5 -2.5l5 2v4a2 2 0 0 1 -2 2a16 16 0 0 1 -15 -15a2 2 0 0 1 2 -2",
  phoneOff: "M3 21l18 -18 M5.6 13.4a16 16 0 0 1 -2.6 -7.4a2 2 0 0 1 2 -2h4l2 5l-2.5 1.5c.2 .4 .4 .8 .7 1.2 M12.5 15.6c.5 .3 1 .6 1.5 .9l1.5 -2.5l5 2v4a2 2 0 0 1 -2 2c-3.1 -.2 -6 -1.3 -8.4 -3",
  lock: "M5 13a2 2 0 0 1 2 -2h10a2 2 0 0 1 2 2v6a2 2 0 0 1 -2 2h-10a2 2 0 0 1 -2 -2z M8 11v-4a4 4 0 1 1 8 0v4",
  lockOpen: "M5 13a2 2 0 0 1 2 -2h10a2 2 0 0 1 2 2v6a2 2 0 0 1 -2 2h-10a2 2 0 0 1 -2 -2z M8 11v-5a4 4 0 0 1 8 0",
  userShare: "M8 7a4 4 0 1 0 8 0a4 4 0 0 0 -8 0 M6 21v-2a4 4 0 0 1 4 -4h3 M16 22l5 -5 M21 21.5v-4.5h-4.5",
  edit: "M7 7h-1a2 2 0 0 0 -2 2v9a2 2 0 0 0 2 2h9a2 2 0 0 0 2 -2v-1 M20.4 6.6a2.1 2.1 0 0 0 -3 -3l-8.4 8.4v3h3z M16 5l3 3",
  merge: "M7 18a2 2 0 1 0 0 -4a2 2 0 0 0 0 4z M7 6a2 2 0 1 0 0 -4a2 2 0 0 0 0 4z M17 14a2 2 0 1 0 0 -4a2 2 0 0 0 0 4z M7 6v8 M7 6a5 5 0 0 0 5 5h3",
  file: "M14 3v4a1 1 0 0 0 1 1h4 M17 21h-10a2 2 0 0 1 -2 -2v-14a2 2 0 0 1 2 -2h7l5 5v11a2 2 0 0 1 -2 2z M9 13h6 M9 17h6",
  clock: "M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0 -18 0 M12 7v5l3 3",
  check: "M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0 -18 0 M9 12l2 2l4 -4",
  x: "M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0 -18 0 M10 10l4 4m0 -4l-4 4",
  info: "M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0 -18 0 M12 9h.01 M11 12h1v4h1",
  calendar: "M4 7a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2z M16 3v4 M8 3v4 M4 11h16 M11 15h1v3",
  ban: "M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0 -18 0 M5.7 5.7l12.6 12.6",
};

function plainText(body) {
  return String(body || "").replace(/<[^>]*>/g, " ");
}

/** { icon, tone } برای یک پیام سامانه */
export function systemMessageKind(message) {
  const type = String(message?.system || "").toUpperCase();
  const text = plainText(message?.body);

  if (type === "OFF_HOURS_NOTICE") return { icon: "clock", tone: "amber" };
  if (type === "RETURN_VISIT_OFFER") return { icon: "calendar", tone: "blue" };
  if (type === "RETURN_VISIT_RESOLVED") return { icon: "check", tone: "green" };
  if (type === "VOICE_CALL") {
    return /بی.?پاسخ|لغو|رد شد|ناموفق|قطع/.test(text)
      ? { icon: "phoneOff", tone: "red" }
      : { icon: "phone", tone: "green" };
  }
  if (type === "HEALTH_RECORD") return { icon: "file", tone: "purple" };
  if (type === "REOPEN_REQUEST") return { icon: "lockOpen", tone: "amber" };
  if (type === "REOPEN_APPROVED") return { icon: "lockOpen", tone: "green" };
  if (type === "OWNER_TRANSFERRED") return { icon: "userShare", tone: "purple" };
  if (type === "ASSIGNED" || type === "UNASSIGNED" || /ارجاع/.test(text)) return { icon: "userShare", tone: "purple" };
  if (type === "TITLE_CHANGE" || /را به «.*» تغییر داد/.test(text)) return { icon: "edit", tone: "blue" };
  if (/ادغام/.test(text)) return { icon: "merge", tone: "purple" };
  if (/رد شد/.test(text)) return { icon: "x", tone: "red" };
  if (/بازگشایی|باز شد/.test(text)) return { icon: "lockOpen", tone: "green" };
  if (/بسته/.test(text)) return { icon: "lock", tone: "gray" };
  if (/در حال انجام|در انتظار|منتظر/.test(text)) return { icon: "clock", tone: "amber" };
  if (/پاسخ داده|انجام شد|تایید|تأیید/.test(text)) return { icon: "check", tone: "green" };
  return { icon: "info", tone: "gray" };
}

const TONE = {
  green: "bg-emerald-50 text-emerald-700",
  red: "bg-red-50 text-red-800",
  blue: "bg-blue-50 text-blue-800",
  amber: "bg-amber-100 text-amber-800",
  purple: "bg-violet-100 text-violet-700",
  gray: "bg-slate-100 text-slate-600",
};

export default function SystemMessageIcon({ message }) {
  const { icon, tone } = systemMessageKind(message);
  return (
    <span className={`message-item__system-icon inline-flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full ${TONE[tone] || TONE.gray}`} aria-hidden="true">
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <path d={PATHS[icon]} />
      </svg>
    </span>
  );
}
