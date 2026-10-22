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

/** مرحله‌ی اول: کد تأیید به موبایل گیرنده پیامک می‌شود. { otp_required, challenge } */
export function requestTransferCode(ticketId, mobile) {
  return post(`/tickets/${ticketId}/transfer/code`, { mobile }, "ارسال کد تأیید انجام نشد.");
}

/** مرحله‌ی دوم: انتقال گفتگو. فقط صاحب گفتگو، فقط یک بار. */
export function transferTicket(ticketId, { mobile, code, challenge }) {
  return post(`/tickets/${ticketId}/transfer`, { mobile, code, challenge }, "انتقال گفتگو انجام نشد.");
}
