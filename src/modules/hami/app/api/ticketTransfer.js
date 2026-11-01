import { getApiUrl } from "./client";
import { toUserMessage } from "../utils/userMessage";

async function post(path, body, fallback) {
  const res = await fetch(getApiUrl(path), {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(toUserMessage(data?.message, fallback));
  return data?.data ?? null;
}

async function get(path) {
  const res = await fetch(getApiUrl(path), { credentials: "include" });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(toUserMessage(data?.message, "دریافت اطلاعات انجام نشد."));
  return data?.data ?? null;
}

/** آیا به صاحب گفت‌وگو پیشنهاد انتقال به بیمار بدهیم؟ { suggest, masked_mobile } */
export function getTransferSuggestion(ticketId) {
  return get(`/tickets/${ticketId}/transfer/suggestion`);
}

/** مرحله‌ی اول: کد تأیید به موبایل گیرنده پیامک می‌شود. { otp_required, challenge } */
export function requestTransferCode(ticketId, mobile, { toBookedPatient = false } = {}) {
  const body = toBookedPatient ? { to_booked_patient: true } : { mobile };
  return post(`/tickets/${ticketId}/transfer/code`, body, "ارسال کد تأیید انجام نشد.");
}

/** مرحله‌ی دوم: انتقال گفت‌وگو. فقط صاحب گفت‌وگو، فقط یک بار. */
export function transferTicket(ticketId, { mobile, code, challenge, toBookedPatient = false }) {
  const body = toBookedPatient ? { to_booked_patient: true, code, challenge } : { mobile, code, challenge };
  return post(`/tickets/${ticketId}/transfer`, body, "انتقال گفت‌وگو انجام نشد.");
}
