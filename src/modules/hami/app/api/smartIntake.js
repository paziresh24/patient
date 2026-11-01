/**
 * Smart Intake API helpers (preview, playground, suggestions, ticket session).
 */

import { afterTicketLoad } from "../utils/ticketLoadGate";
import { apiFetch } from "./client";
import { toUserMessage } from "../utils/userMessage";

async function parseJson(res) {
  return res.json().catch(() => ({}));
}

function throwApiError(data, res, fallback) {
  const err = new Error(data?.message || fallback);
  err.status = res.status;
  err.code = data?.code;
  err.details = data?.details;
  throw err;
}

/**
 * POST /smart-intake/playbook-suggestions
 * @param {{ force?: boolean }} [options]
 */
export async function getPlaybookSuggestions(options = {}) {
  const res = await apiFetch("/smart-intake/playbook-suggestions", {
    method: "POST",
    body: JSON.stringify({ force: !!options.force }),
  });
  const data = await parseJson(res);
  if (!res.ok) {
    const rateLimited =
      res.status === 429 ||
      data?.code === "SUGGESTIONS_RATE_LIMIT" ||
      /rate limit|10 minutes|try again later/i.test(String(data?.message || ""));
    const message = rateLimited
      ? "درخواست فعال‌سازی دستیار هوشمند حداکثر هر ۱۰ دقیقه یک‌بار مجاز است. لطفاً کمی بعد دوباره تلاش کنید."
      : toUserMessage(data?.message, "خطا در دریافت پیشنهادها");
    const err = new Error(message);
    err.status = res.status;
    err.code = data?.code;
    err.details = data?.details;
    throw err;
  }
  return data?.data ?? {};
}

/**
 * POST /smart-intake/preview
 * @param {object} playbook
 */
export async function previewIntake(playbook) {
  const res = await apiFetch("/smart-intake/preview", {
    method: "POST",
    body: JSON.stringify({ playbook }),
  });
  const data = await parseJson(res);
  if (!res.ok) throwApiError(data, res, "خطا در پیش‌نمایش سوال");
  return data?.data ?? {};
}

/**
 * POST /smart-intake/playground/session
 * @param {object} playbook
 * @param {string} [sessionId]
 */
export async function initPlaygroundSession(playbook, sessionId = null) {
  const body = { playbook };
  if (sessionId) body.session_id = sessionId;
  const res = await apiFetch("/smart-intake/playground/session", {
    method: "POST",
    body: JSON.stringify(body),
  });
  const data = await parseJson(res);
  if (!res.ok) throwApiError(data, res, "خطا در شروع شبیه‌ساز");
  return data?.data ?? {};
}

/**
 * POST /smart-intake/playground/message
 * @param {string} sessionId
 * @param {string} message
 */
export async function sendPlaygroundMessage(sessionId, message) {
  const res = await apiFetch("/smart-intake/playground/message", {
    method: "POST",
    body: JSON.stringify({
      session_id: sessionId,
      user_message: message,
    }),
  });
  const data = await parseJson(res);
  if (!res.ok) throwApiError(data, res, "خطا در ارسال پیام آزمایشی");
  return data?.data ?? {};
}

/**
 * GET /tickets/:id/intake-session
 * @param {number|string} ticketId
 */
export async function getTicketIntakeSession(ticketId) {
  await afterTicketLoad(ticketId);
  const res = await apiFetch(`/tickets/${ticketId}/intake-session`);
  const data = await parseJson(res);
  if (!res.ok) throwApiError(data, res, "خطا در دریافت جلسه راهنما");
  return data?.data ?? { session: null };
}
