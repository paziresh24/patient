/**
 * احراز هویت Gozargah (apigw.paziresh24.com) — multipart/form-data مطابق وب‌سرویس اصلی
 */

import { getApiUrl } from "./client";

export const GOZARGAH_API_BASE = "https://apigw.paziresh24.com/gozargah";

const TERMINAL_ID_COOKIE = "hami_terminal_id";
const TERMINAL_ID_MAX_AGE_SEC = 60 * 60 * 24 * 400; // ~۱۳ ماه

function readCookie(name) {
  if (typeof document === "undefined") return null;
  const prefix = `${encodeURIComponent(name)}=`;
  const parts = document.cookie.split("; ");
  for (const part of parts) {
    if (part.startsWith(prefix)) {
      return decodeURIComponent(part.slice(prefix.length));
    }
  }
  return null;
}

function writeCookie(name, value, maxAgeSec) {
  if (typeof document === "undefined") return;
  const secure = typeof location !== "undefined" && location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${encodeURIComponent(name)}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAgeSec}; SameSite=Lax${secure}`;
}

/** فرمت شبیه uniqid با entropy: hami-69c57c0e6834e0.81975957 */
function generateHamiTerminalId() {
  const sec = Math.floor(Date.now() / 1000);
  const usec = Math.floor((Date.now() % 1000) * 1000 + Math.random() * 1000) % 0x100000;
  const hex = `${sec.toString(16)}${usec.toString(16).padStart(5, "0")}`;
  const entropy = Math.floor(Math.random() * 1e8)
    .toString()
    .padStart(8, "0");
  return `hami-${hex}.${entropy}`;
}

export function getGozargahTerminalId() {
  const existing = readCookie(TERMINAL_ID_COOKIE);
  if (existing && /^hami-[0-9a-f]+\.\d{8}$/i.test(existing)) {
    return existing;
  }
  const created = generateHamiTerminalId();
  writeCookie(TERMINAL_ID_COOKIE, created, TERMINAL_ID_MAX_AGE_SEC);
  return created;
}

const JSON_HEADERS = {
  accept: "application/json, text/plain, */*",
  "accept-timezone": "Asia/Tehran",
};

function formBody(cell) {
  const fd = new FormData();
  fd.append("cell", cell);
  fd.append("terminal_id", getGozargahTerminalId());
  return fd;
}

export async function gozargahRegister(cell) {
  return fetch(`${GOZARGAH_API_BASE}/register`, {
    method: "POST",
    credentials: "include",
    headers: JSON_HEADERS,
    body: formBody(cell),
  });
}

export async function gozargahResetPassword(cell) {
  return fetch(`${GOZARGAH_API_BASE}/resetpassword`, {
    method: "POST",
    credentials: "include",
    headers: JSON_HEADERS,
    body: formBody(cell),
  });
}

export async function gozargahLogin(cell, password) {
  const fd = new FormData();
  fd.append("username", cell);
  fd.append("password", password);
  fd.append("terminal_id", getGozargahTerminalId());
  // ورود از بک‌اند خود حامی، نه از n8n ساپورت (که قبلاً پشت apigw/v1/hami/login بود).
  return fetch(getApiUrl("/auth/login"), {
    method: "POST",
    credentials: "include",
    // فقط accept: سرآیند accept-timezone در CORS بک‌اند حامی مجاز نیست و preflight را رد می‌کند.
    headers: { accept: JSON_HEADERS.accept },
    body: fd,
  });
}

/** استخراج has_static_password از بدنهٔ JSON در صورت وجود */
export function readHasStaticPassword(payload) {
  if (!payload || typeof payload !== "object") return undefined;
  const r = payload.result;
  if (r && typeof r === "object" && typeof r.has_static_password === "boolean") {
    return r.has_static_password;
  }
  return undefined;
}
