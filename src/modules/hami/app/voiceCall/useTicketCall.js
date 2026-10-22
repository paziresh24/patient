/** تماسِ مربوط به یک پیام سامانه، از فهرست تماس‌های گفتگو (با system_message_id) */

import { useEffect, useState } from "react";
import { listTicketVoiceCalls, subscribeToTicketVoiceCallsInvalidation } from "../api/voiceCall";

export function useTicketCall(ticketId, messageId) {
  const [found, setFound] = useState({ key: null, call: null });
  const key = `${ticketId}:${messageId}`;

  useEffect(() => {
    if (ticketId == null || messageId == null) return undefined;
    let cancelled = false;
    const load = (force) =>
      listTicketVoiceCalls(ticketId, { force }).then((calls) => {
        if (cancelled) return;
        const call = calls.find((c) => String(c.systemMessageId) === String(messageId)) || null;
        setFound({ key, call });
      });
    load(false);
    const off = subscribeToTicketVoiceCallsInvalidation((tid) => {
      if (tid === String(ticketId)) load(true);
    });
    return () => {
      cancelled = true;
      off();
    };
  }, [ticketId, messageId, key]);

  // undefined = هنوز در حال بارگذاری، null = تماسی پیدا نشد
  return found.key === key ? found.call : undefined;
}

/** متن تماس از دید کاربر فعلی */
export function callLabel(status, out) {
  switch (status) {
    case "ended":
    case "accepted":
      return out ? "تماس خروجی" : "تماس ورودی";
    case "missed":
      return out ? "تماس بدون پاسخ" : "تماس بی‌پاسخ";
    case "cancelled":
      return out ? "تماس لغوشده" : "تماس بی‌پاسخ";
    case "rejected":
      return out ? "تماس رد شد" : "تماس ردشده";
    case "failed":
      return "تماس برقرار نشد";
    default:
      return "تماس";
  }
}
