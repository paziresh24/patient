/**
 * Clinical AI Copilot API helpers.
 */

import { afterTicketLoad } from "../utils/ticketLoadGate";
import { apiFetch } from "./client";
import { toUserMessage } from "../utils/userMessage";

async function parseJson(res) {
  return res.json().catch(() => ({}));
}

/**
 * GET /tickets/:id/copilot-suggestions
 * @param {number|string} ticketId
 */
export async function getCopilotSuggestions(ticketId) {
  await afterTicketLoad(ticketId);
  const res = await apiFetch(`/tickets/${ticketId}/copilot-suggestions`);
  const data = await parseJson(res);
  if (!res.ok) {
    const err = new Error(toUserMessage(data?.message, "خطا در دریافت پیشنهاد هوشمند"));
    err.status = res.status;
    err.code = data?.code;
    throw err;
  }
  return data?.data ?? null;
}

/**
 * POST /tickets/:id/copilot-suggestions/refresh (async 202)
 * @param {number|string} ticketId
 */
export async function refreshCopilotSuggestions(ticketId) {
  const res = await apiFetch(`/tickets/${ticketId}/copilot-suggestions/refresh`, {
    method: "POST",
    body: JSON.stringify({}),
  });
  const data = await parseJson(res);
  if (!res.ok && res.status !== 202) {
    const err = new Error(toUserMessage(data?.message, "خطا در به‌روزرسانی پیشنهاد هوشمند"));
    err.status = res.status;
    err.code = data?.code;
    throw err;
  }
  return data?.data ?? null;
}
