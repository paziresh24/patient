/**
 * 2FA TOTP API: status, setup, verify-setup, disable, verify-totp (session).
 */

import { apiFetch } from "./client";
import { toUserMessage } from "../utils/userMessage";

export async function getTwoFaStatus() {
  const res = await apiFetch("/users/me/two-fa/status");
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(toUserMessage(data?.message, "خطا در دریافت وضعیت"));
    err.status = res.status;
    throw err;
  }
  return { enabled: !!data.enabled };
}

export async function setupTwoFa() {
  const res = await apiFetch("/users/me/two-fa/setup", { method: "POST" });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(toUserMessage(data?.message, "خطا در راه‌اندازی"));
    err.status = res.status;
    throw err;
  }
  return { qrDataUrl: data.qrDataUrl, secretBase32: data.secretBase32 };
}

export async function verifySetupTwoFa(code) {
  const res = await apiFetch("/users/me/two-fa/verify-setup", {
    method: "POST",
    body: JSON.stringify({ code: String(code).trim().replace(/\s/g, "") }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(toUserMessage(data?.message, "کد نامعتبر است"));
    err.status = res.status;
    throw err;
  }
  return data;
}

export async function disableTwoFa(code) {
  const res = await apiFetch("/users/me/two-fa/disable", {
    method: "POST",
    body: JSON.stringify({ code: String(code).trim().replace(/\s/g, "") }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(toUserMessage(data?.message, "کد نامعتبر است"));
    err.status = res.status;
    throw err;
  }
  return data;
}

export async function verifyTotp(code) {
  const res = await apiFetch("/auth/verify-totp", {
    method: "POST",
    body: JSON.stringify({ code: String(code).trim().replace(/\s/g, "") }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(toUserMessage(data?.message, "کد نامعتبر است"));
    err.status = res.status;
    throw err;
  }
  return data;
}
