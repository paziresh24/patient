import { apiFetch } from "./client";
import { toUserMessage } from "../utils/userMessage";

/** ویزیت آنلاین چت‌اول، سمت بیمار. هر تابع {ok, data, code, message} برمی‌گرداند و هرگز throw نمی‌کند. */
async function call(path, options) {
  const res = await apiFetch(path, options);
  const body = await res.json().catch(() => ({}));
  if (res.ok && String(body?.status).toUpperCase() !== "ERROR") return { ok: true, data: body?.data ?? {} };
  return {
    ok: false,
    status: res.status,
    code: body?.code || null,
    message: toUserMessage(body?.message, "انجام نشد. دوباره تلاش کنید."),
  };
}

const post = (path, body) => call(path, { method: "POST", body: JSON.stringify(body || {}) });

export const startOnlineVisitChat = (slug) => post("/online-visit-chats/start", { slug });
export const getOnlineVisitPayInfo = (ticketId) => call(`/online-visit-chats/by-ticket/${encodeURIComponent(ticketId)}/pay-info`, { method: "GET" });
export const finishOnlineVisitChat = (reference, bookId) => post(`/online-visit-chats/${encodeURIComponent(reference)}/finish`, { book_id: bookId });
export const failOnlineVisitChat = (reference, reason) => post(`/online-visit-chats/${encodeURIComponent(reference)}/fail`, { reason });
export const retryOnlineVisitChat = (reference) => post(`/online-visit-chats/${encodeURIComponent(reference)}/retry`);
