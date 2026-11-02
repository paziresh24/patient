/**
 * «فرستادن برای پزشک» و «پنهان از پزشک‌ها» (آزمایشی).
 * هر مورد پرونده یک نشانی کوتاه دارد (item ref): file:<id>، visit:<ticket>، rx:<ticket>،
 * entry:<id>، mtype:<نوع شاخص>، cond:<نام بیماری یا حساسیت>.
 * پیام از همان مسیر همیشگی پیام حامی فرستاده می‌شود، پس اعلان و هر چیز دیگرش مثل یک پیام عادی است.
 */

import { apiFetch } from "./client";
import { healthRecordMarker } from "./healthRecord";

/** پیام عادی بیمار که یک مورد پرونده را با خودش دارد. */
export function isItemShareMessage(msg) {
  return healthRecordMarker(msg)?.type === "item_share";
}

async function request(path, options = {}, fallbackMessage = "انجام نشد.") {
  const res = await apiFetch(path, options);
  const body = await res.json().catch(() => ({}));
  if (!res.ok || String(body?.status ?? "").toUpperCase() === "ERROR") {
    const err = new Error(body?.message || fallbackMessage);
    err.status = res.status;
    err.code = body?.code ?? null;
    throw err;
  }
  return body?.data ?? {};
}

const json = (method, body) => ({ method, body: JSON.stringify(body ?? {}) });

export const itemRef = {
  file: (id) => `file:${id}`,
  visit: (ticketId) => `visit:${ticketId}`,
  rx: (ticketId) => `rx:${ticketId}`,
  entry: (id) => `entry:${id}`,
  mtype: (type) => `mtype:${type}`,
  cond: (name) => `cond:${String(name || "").trim()}`,
};

export function fetchShareTargets() {
  return request("/health-record/share-targets");
}

export function fetchShares() {
  return request("/health-record/shares");
}

export function revokeShare(shareId) {
  return request(`/health-record/shares/${shareId}`, { method: "DELETE" });
}

export function fetchItemVisibility() {
  return request("/health-record/item-visibility");
}

/** hiddenFrom: "all" | "none" | [grant ids] */
export function setItemVisibility(ref, hiddenFrom) {
  return request("/health-record/item-visibility", json("PUT", { item_ref: ref, hidden_from: hiddenFrom }));
}

/** پزشک: همان یک موردی که در این گفت‌وگو برایش فرستاده شده. */
export function fetchSharedItem(ticketId, shareId) {
  return request(`/tickets/${ticketId}/health-record/shares/${shareId}`);
}

/** فرستادن متن از مسیر همیشگی پیام حامی (همان کاری که دکمه‌ی ارسال می‌کند). */
async function sendNormalMessage(ticketId, content) {
  const res = await apiFetch(`/tickets/${ticketId}`, json("POST", { content }));
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body?.message || "پیام فرستاده نشد.");
  }
}

/**
 * سه قدم: ساختن (سرور مورد و گفت‌وگو را می‌سنجد و متن کارت را می‌دهد)، فرستادن پیام عادی، وصل کردن.
 * تا قدم سوم انجام نشود پزشک هیچ چیزی نمی‌بیند.
 */
export async function shareItem(ref, ticketId) {
  const { share, content } = await request("/health-record/shares", json("POST", { item_ref: ref, ticket_id: ticketId }));
  await sendNormalMessage(ticketId, content);
  // پیام گاهی چند لحظه بعد در دسترس است.
  let lastErr = null;
  for (let i = 0; i < 3; i += 1) {
    try {
      return await request(`/health-record/shares/${share.id}/bind`, { method: "POST" });
    } catch (err) {
      lastErr = err;
      if (err.code !== "MESSAGE_NOT_FOUND") throw err;
      await new Promise((r) => setTimeout(r, 600 * (i + 1)));
    }
  }
  throw lastErr;
}
