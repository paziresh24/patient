import { getApiUrl } from "./client";
import { toUserMessage } from "../utils/userMessage";

/** لفو نوبت بیمار توسط پزشک، از همان گفت‌وگو. فقط پزشکِ همین گفت‌وگو اجازه دارد. */
export async function cancelTicketBooking(ticketId) {
  const res = await fetch(getApiUrl(`/tickets/${ticketId}/cancel-booking`), {
    method: "PUT",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(toUserMessage(data?.message, "لفو نوبت انجام نشد."));
  return data;
}
