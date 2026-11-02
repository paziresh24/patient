/**
 * Chat lifecycle settings API (for assignees).
 */

import { apiFetch } from "./client";
import { toUserMessage } from "../utils/userMessage";

async function parseSettingsResponse(res) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(toUserMessage(data?.message, "خطا در دریافت تنظیمات"));
    err.status = res.status;
    throw err;
  }
  return data?.data ?? {};
}

export async function getChatLifecycleSettings() {
  const res = await apiFetch("/chat-lifecycle-settings");
  return parseSettingsResponse(res);
}

export async function updateChatLifecycleSettings(payload) {
  const res = await apiFetch("/chat-lifecycle-settings", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
  return parseSettingsResponse(res);
}

export async function getChatLifecycleUserOverride(userRemoteId) {
  const res = await apiFetch(`/chat-lifecycle-settings/users/${userRemoteId}`);
  return parseSettingsResponse(res);
}

export async function updateChatLifecycleUserOverride(userRemoteId, payload) {
  const res = await apiFetch(`/chat-lifecycle-settings/users/${userRemoteId}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
  return parseSettingsResponse(res);
}

export async function clearChatLifecycleUserOverride(userRemoteId) {
  const res = await apiFetch(`/chat-lifecycle-settings/users/${userRemoteId}`, {
    method: "DELETE",
  });
  return parseSettingsResponse(res);
}

export const CLOSED_CHAT_MODE_OPTIONS = [
  {
    value: "DIRECT_REPLY",
    label: "می تواند مستقیم پیام بفرستد",
    description: "با همان پیام، گفت‌وگو دوباره باز می‌شود.",
  },
  {
    value: "REQUEST_ONLY",
    label: "اول از شما اجازه بگیرد",
    description: "درخواست بازگشایی می‌فرستد؛ شما قبول یا رد می‌کنید.",
  },
  {
    value: "READ_ONLY",
    label: "دیگر نتواند ادامه بدهد",
    description: "نه پیام جدید، نه درخواست بازگشایی.",
  },
];
