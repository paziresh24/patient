import { getApiUrl } from "../api/client";
import { clearTicketLocallyRead, markTicketLocallyRead } from "./locallyReadTickets";

/** رویدادِ داخلیِ صفحه: چند گفت‌وگو خوانده یا خوانده‌نشده شدند (از همین دستگاه یا دستگاهِ دیگرِ همین کاربر) */
export const TICKETS_SEEN_EVENT = "hamiTicketsSeenChanged";

export function applyTicketsSeenLocally(ticketIds, seen) {
  const ids = (ticketIds || []).map(Number).filter((n) => n > 0);
  if (!ids.length) return;
  ids.forEach((id) => (seen ? markTicketLocallyRead(id) : clearTicketLocallyRead(id)));
  try {
    window.dispatchEvent(new CustomEvent(TICKETS_SEEN_EVENT, { detail: { ticketIds: ids, seen: !!seen } }));
  } catch {
    // محیط بدون window
  }
}

/** گفت‌وگوها را با هم خوانده (seen=true) یا خوانده‌نشده (seen=false) می‌کند. */
export async function bulkSetTicketsSeen(ticketIds, seen) {
  const ids = [...new Set((ticketIds || []).map(Number).filter((n) => n > 0))];
  if (!ids.length) return [];
  applyTicketsSeenLocally(ids, seen);
  const res = await fetch(getApiUrl("/tickets/seen-bulk"), {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ticket_ids: ids, seen: !!seen }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    // برگرداندنِ حالتِ قبلی روی صفحه؛ متنِ خطای سرور انگلیسی است و به کاربر نشان داده نمی‌شود
    applyTicketsSeenLocally(ids, !seen);
    throw new Error("انجام نشد. دوباره تلاش کنید.");
  }
  return data?.data?.ticket_ids || ids;
}

/** نسخه‌ی تازه‌ی فهرست، بعد از تغییرِ خوانده‌شدن */
export function patchTicketsSeen(tickets, ticketIds, seen) {
  const set = new Set((ticketIds || []).map(Number));
  let changed = false;
  const next = (tickets || []).map((t) => {
    if (!set.has(Number(t.id))) return t;
    changed = true;
    return seen
      ? { ...t, seen: true, unread_count: 0, marked_unread: false }
      : { ...t, marked_unread: true };
  });
  return changed ? next : tickets;
}
