/**
 * Notification settings API (SMS preferences).
 */

import { apiFetch } from "./client";
import { toUserMessage } from "../utils/userMessage";

export async function getNotificationSettings() {
  const res = await apiFetch("/users/me/notification-settings");
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(toUserMessage(data?.message, "خطا در دریافت تنظیمات"));
    err.status = res.status;
    throw err;
  }
  return {
    smsNotificationsEnabled: data?.data?.sms_notifications_enabled !== false,
  };
}

export async function updateNotificationSettings({ smsNotificationsEnabled }) {
  const res = await apiFetch("/users/me/notification-settings", {
    method: "PUT",
    body: JSON.stringify({
      sms_notifications_enabled: !!smsNotificationsEnabled,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(toUserMessage(data?.message, "خطا در ذخیره تنظیمات"));
    err.status = res.status;
    throw err;
  }
  return {
    smsNotificationsEnabled: data?.data?.sms_notifications_enabled !== false,
  };
}
