import { getApiUrl, isApiSuccessResponse, normalizeApiUserMessage } from "./client";

/**
 * Forward a message to another ticket.
 * @param {number|string} messageId
 * @param {number|string} targetTicketId
 * @returns {Promise<{ ok: boolean, data?: object, message?: string }>}
 */
export async function forwardMessageToTicket(messageId, targetTicketId) {
  const res = await fetch(getApiUrl(`/messages/${messageId}/forward`), {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ target_ticket_id: Number(targetTicketId) }),
  });
  const data = await res.json().catch(() => ({}));
  if (!isApiSuccessResponse(res, data)) {
    return {
      ok: false,
      message:
        normalizeApiUserMessage(data?.message) || "بازارسال پیام انجام نشد. لطفاً دوباره تلاش کنید.",
    };
  }
  return { ok: true, data: data?.data ?? null, message: normalizeApiUserMessage(data?.message) };
}

/**
 * Forward multiple messages to another ticket (preserves order).
 * @param {Array<number|string>} messageIds
 * @param {number|string} targetTicketId
 * @returns {Promise<{ ok: boolean, data?: object, message?: string }>}
 */
export async function forwardMessagesToTicket(messageIds, targetTicketId) {
  const ids = (messageIds || [])
    .map((id) => Number(id))
    .filter((id) => id && !Number.isNaN(id));
  if (ids.length === 0) {
    return { ok: false, message: "هیچ پیام معتبری برای بازارسال انتخاب نشده است." };
  }
  if (ids.length === 1) {
    return forwardMessageToTicket(ids[0], targetTicketId);
  }

  const res = await fetch(getApiUrl("/messages/forward"), {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      message_ids: ids,
      target_ticket_id: Number(targetTicketId),
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!isApiSuccessResponse(res, data)) {
    return {
      ok: false,
      message:
        normalizeApiUserMessage(data?.message) || "بازارسال پیام‌ها انجام نشد. لطفاً دوباره تلاش کنید.",
    };
  }
  return { ok: true, data: data?.data ?? null, message: normalizeApiUserMessage(data?.message) };
}
