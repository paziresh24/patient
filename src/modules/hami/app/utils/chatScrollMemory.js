/**
 * جای خواندنِ هر گفت‌وگو، مثل تلگرام: اگر کاربر بالاتر از آخرین پیام بود، دفعه‌ی بعد همان‌جا باز شود.
 * فقط روی همین دستگاه (localStorage). پیامی که لنگر است + فاصله‌اش از بالای صفحه.
 */
import { scopedKey } from "../support/mode";
const BASE_KEY = "hami_chat_scroll_v1";
const key = () => scopedKey(BASE_KEY);
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_ENTRIES = 200;

function readAll() {
  try {
    const raw = localStorage.getItem(key());
    const obj = raw ? JSON.parse(raw) : {};
    return obj && typeof obj === "object" ? obj : {};
  } catch {
    return {};
  }
}

function writeAll(obj) {
  try {
    const entries = Object.entries(obj).sort((a, b) => (b[1]?.at || 0) - (a[1]?.at || 0));
    localStorage.setItem(key(), JSON.stringify(Object.fromEntries(entries.slice(0, MAX_ENTRIES))));
  } catch {
    // حافظه‌ی مرورگر در دسترس نیست؛ مهم نیست
  }
}

export function saveChatScroll(ticketId, messageKey, offset) {
  if (ticketId == null || messageKey == null) return;
  const all = readAll();
  all[String(ticketId)] = { key: String(messageKey), offset: Math.round(offset) || 0, at: Date.now() };
  writeAll(all);
}

export function clearChatScroll(ticketId) {
  if (ticketId == null) return;
  const all = readAll();
  if (!(String(ticketId) in all)) return;
  delete all[String(ticketId)];
  writeAll(all);
}

export function readChatScroll(ticketId) {
  if (ticketId == null) return null;
  const v = readAll()[String(ticketId)];
  if (!v || !v.key || Date.now() - (v.at || 0) > MAX_AGE_MS) return null;
  return v;
}

/** اولین پیامی که پایینش از بالای دیدِ لیست پایین‌تر است */
export function findTopVisibleMessage(listEl, topInset = 0) {
  if (!listEl) return null;
  const listTop = listEl.getBoundingClientRect().top + topInset;
  const nodes = listEl.querySelectorAll("[data-message-id]");
  for (const node of nodes) {
    const r = node.getBoundingClientRect();
    if (r.bottom > listTop) {
      return { key: node.getAttribute("data-message-id"), offset: r.top - listTop };
    }
  }
  return null;
}
