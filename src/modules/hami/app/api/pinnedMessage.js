import { getApiUrl } from "./client";
import { toUserMessage } from "../utils/userMessage";

/** سنجاق یا برداشتن سنجاق یک پیام بالای گفت‌وگو. messageId=null یعنی برداشتن. */
export async function setTicketPinnedMessage(ticketId, messageId) {
  const res = await fetch(getApiUrl(`/tickets/${ticketId}/pinned-message`), {
    method: "PUT",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message_id: messageId ?? null }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(toUserMessage(data?.message, "سنجاق پیام انجام نشد."));
  return data?.data?.pinned_message ?? null;
}
