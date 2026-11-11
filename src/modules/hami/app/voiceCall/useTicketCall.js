/** تماسِ مربوط به یک پیام سامانه، از فهرست تماس‌های گفت‌وگو (با system_message_id) */

import { useEffect, useState } from "react";
import { getTicketVoiceCallsSync, listTicketVoiceCalls, subscribeToTicketVoiceCallsInvalidation } from "../api/voiceCall";

const findCall = (calls, messageId) => calls.find((c) => String(c.systemMessageId) === String(messageId)) || null;

/** what is already known before any request: the bubble is drawn in the same frame as the messages */
function knownCall(ticketId, messageId) {
  if (ticketId == null || messageId == null) return undefined;
  const calls = getTicketVoiceCallsSync(ticketId);
  if (!calls) return undefined;
  const call = findCall(calls, messageId);
  // a call newer than the saved list: still loading, not «no call»
  return call ?? undefined;
}

export function useTicketCall(ticketId, messageId) {
  const key = `${ticketId}:${messageId}`;
  const [found, setFound] = useState(() => {
    const call = knownCall(ticketId, messageId);
    return call === undefined ? { key: null, call: null } : { key, call };
  });

  useEffect(() => {
    if (ticketId == null || messageId == null) return undefined;
    let cancelled = false;
    const load = () =>
      listTicketVoiceCalls(ticketId).then((calls) => {
        if (cancelled) return;
        const call = findCall(calls, messageId);
        setFound({ key, call });
      });
    load();
    const off = subscribeToTicketVoiceCallsInvalidation((tid) => {
      if (tid === String(ticketId)) load(); // invalidate already dropped the cached request: every row shares one new one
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
