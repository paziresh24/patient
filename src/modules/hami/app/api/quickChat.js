/**
 * Quick chat availability API (backend-driven).
 */

import { getApiUrl } from "./client";
import { toUserMessage } from "../utils/userMessage";

function extractStatus(payload) {
  if (typeof payload?.data?.status === "boolean") return payload.data.status;
  if (typeof payload?.status === "boolean") return payload.status;
  return null;
}

export async function getQuickChatStatus() {
  const res = await fetch(getApiUrl("/quick-chat/status"), {
    method: "GET",
    credentials: "include",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(toUserMessage(data?.message, "خطا در دریافت وضعیت گفت‌وگوی سریع"));
  }
  const status = extractStatus(data);
  if (typeof status !== "boolean") {
    throw new Error("پاسخ سرویس گفت‌وگوی سریع نامعتبر است");
  }
  return { status };
}

export async function updateQuickChatStatus(status) {
  const res = await fetch(getApiUrl("/quick-chat/status"), {
    method: "PUT",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status: !!status }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(toUserMessage(data?.message, "خطا در ذخیره وضعیت گفت‌وگوی سریع"));
  }
  const resolvedStatus = extractStatus(data);
  return { status: typeof resolvedStatus === "boolean" ? resolvedStatus : !!status };
}
