import { getApiUrl } from "./client";

// گزارش از بک‌اند خود حامی، نه از n8n ساپورت (قبلاً apigw/v2/hami/report-a-message).
const REPORT_MESSAGE_URL = getApiUrl("/messages/report");

export async function reportMessage(payload) {
  const res = await fetch(REPORT_MESSAGE_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    credentials: "include",
    body: JSON.stringify(payload),
  });

  let data;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  const backendMessage =
    data?.message || data?.msg || data?.data?.message || data?.data?.msg;

  if (!res.ok) {
    const message =
      backendMessage ||
      (res.status >= 500
        ? "خطای داخلی سرور در ثبت گزارش."
        : "خطا در ارسال گزارش پیام.");
    const err = new Error(message);
    err.status = res.status;
    throw err;
  }

  return {
    message: backendMessage || "گزارش پیام با موفقیت ثبت شد.",
    data,
  };
}

export function buildReportMessagePayload({
  ticketId,
  ticket,
  message,
  previousMessage,
  nextMessage,
  reason,
}) {
  return {
    ticket_id: ticketId ?? ticket?.id ?? null,
    message_id: message?.id ?? message?._messageKey ?? null,
    reason,
    current_message: message,
    previous_message: previousMessage || null,
    next_message: nextMessage || null,
  };
}
