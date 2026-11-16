/**
 * نقطه‌ی خواندنِ لیست گفتگوها، مثل تلگرام و واتس‌اپ: با برگشتن از یک چت به لیست،
 * همان‌جایی که بودیم بمانیم، نه بالای لیست. فقط برای همین نشست مرورگر/اپ.
 *
 * به‌جای یک عدد خامِ scrollTop (که با آمدن یک ردیف‌ تازه از بالا — مثلاً خبرِ
 * اطلاع‌رسانی که با تأخیر لود می‌شود — جابه‌جا و نادقیق می‌شود)، همان تیکتی که
 * بالای دید بود + فاصله‌اش از بالای لیست نگه‌داری می‌شود؛ درست مثل chatScrollMemory.js
 * برای خودِ یک گفتگو.
 */
import { scopedKey } from "../support/mode";
const BASE_KEY = "hami_tickets_list_scroll_v2";
const key = () => scopedKey(BASE_KEY);

export function saveTicketsListAnchor(ticketId, offset) {
  if (ticketId == null) return;
  try {
    sessionStorage.setItem(key(), JSON.stringify({ ticketId: String(ticketId), offset: Math.round(offset) || 0 }));
  } catch {
    // حافظه‌ی مرورگر در دسترس نیست؛ مهم نیست
  }
}

export function readTicketsListAnchor() {
  try {
    const raw = sessionStorage.getItem(key());
    if (!raw) return null;
    const v = JSON.parse(raw);
    if (!v || v.ticketId == null) return null;
    return { ticketId: String(v.ticketId), offset: Number(v.offset) || 0 };
  } catch {
    return null;
  }
}

/** اولین ردیفِ تیکت که متیکن از بالای دیدِ لیست پایین‌تر است */
export function findTopVisibleTicketRow(listEl) {
  if (!listEl) return null;
  const listTop = listEl.getBoundingClientRect().top;
  const nodes = listEl.querySelectorAll("[data-ticket-row-id]");
  for (const node of nodes) {
    const r = node.getBoundingClientRect();
    if (r.bottom > listTop) {
      return { ticketId: node.getAttribute("data-ticket-row-id"), offset: r.top - listTop };
    }
  }
  return null;
}
