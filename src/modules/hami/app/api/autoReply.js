/**
 * Auto-reply settings API (for users who are assignee on at least one ticket).
 */

import { apiFetch } from "./client";
import { toUserMessage } from "../utils/userMessage";

export async function getAutoReplySettings() {
  const res = await apiFetch("/auto-reply-settings");
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(toUserMessage(data?.message, "خطا در دریافت تنظیمات"));
    err.status = res.status;
    throw err;
  }
  return data?.data ?? {};
}

export async function updateAutoReplySettings(payload) {
  const res = await apiFetch("/auto-reply-settings", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(toUserMessage(data?.message, "خطا در ذخیره تنظیمات"));
    err.status = res.status;
    throw err;
  }
  return data?.data ?? {};
}

/** PATCH /auto-reply-settings/clinical-copilot — toggle پیشنهاد پاسخ for assignee */
export async function updateClinicalCopilotEnabled(enabled) {
  const res = await apiFetch("/auto-reply-settings/clinical-copilot", {
    method: "PATCH",
    body: JSON.stringify({ enabled: !!enabled }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(toUserMessage(data?.message, "خطا در ذخیره تنظیمات"));
    err.status = res.status;
    throw err;
  }
  return data?.data ?? {};
}
