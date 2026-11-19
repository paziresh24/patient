import { ENV } from "../env";
/**
 * API client for backend - base URL and fetch with credentials
 * On 401 (session invalid/expired), یک رویداد NEED_LOGIN_EVENT می‌فرستد تا مودال ورود باز شود.
 * روی /stories/:id درخواست‌های خواندن استوری 401 را بدون باز کردن مودال ورود عبور می‌دهند.
 */

import { isPublicStoryApiRequest } from "../utils/storyPublicAccess";
import { isUserFacingText } from "../utils/userMessage";
import { isSupportMode, SUPPORT_API_BASE, SUPPORT_HOSTNAME } from "../support/mode";
import { isServedBySupport, unsupportedResponse } from "../support/capabilities";

/** The site the messenger's lists are scoped by on the backend: the old hami-front's own. */
export const MESSENGER_HOSTNAME = "hami.paziresh24.com";

const HAMI_BASE_URL =
  ENV.VITE_BACKEND_API_URI || "https://hami-back.paziresh24.com/api/external";

/** The backend the messenger talks to: Hami's, or — on the support pages — the support web services. */
function getBaseUrl() {
  return isSupportMode() ? SUPPORT_API_BASE : HAMI_BASE_URL;
}

function resolveBackendOrigin() {
  if (ENV.VITE_BACKEND_WS_ORIGIN) {
    return ENV.VITE_BACKEND_WS_ORIGIN.replace(/\/$/, "");
  }
  if (ENV.VITE_BACKEND_PROXY_TARGET) {
    return ENV.VITE_BACKEND_PROXY_TARGET.replace(/\/$/, "");
  }
  const BASE_URL = getBaseUrl();
  if (BASE_URL.startsWith("/")) {
    return typeof window !== "undefined" ? window.location.origin : "";
  }
  try {
    return new URL(BASE_URL).origin;
  } catch {
    return "https://hami-back.paziresh24.com";
  }
}

export function getApiUrl(path) {
  let p = path.startsWith("/") ? path : `/${path}`;
  // the support backend scopes the ticket list by site (its departments and settings) with a hostname query:
  // always the support site's, whatever site the messenger itself runs on (the list code adds its own host)
  if (isSupportMode() && /^\/tickets(\?|$)/.test(p)) {
    p = p.replace(/([?&])hostname=[^&]*&?/, "$1").replace(/[?&]$/, "");
    p += `${p.includes("?") ? "&" : "?"}hostname=${encodeURIComponent(SUPPORT_HOSTNAME)}`;
  } else if (!isSupportMode() && /[?&]hostname=/.test(p)) {
    // The messenger used to be its own site (hami-front on hami.paziresh24.com) and the backend scopes
    // a list by that site: under www it also returns the user's chats as a patient with other doctors
    // (a doctor saw them, and their pins, on top of their patients'). Whatever site the messenger runs
    // on now, every hostname-scoped call asks as the messenger's site — exactly the old front's lists.
    p = p.replace(/([?&])hostname=[^&]*/, `$1hostname=${encodeURIComponent(MESSENGER_HOSTNAME)}`);
  }
  const BASE_URL = getBaseUrl();
  const base = BASE_URL.replace(/\/$/, "");
  if (base.startsWith("/")) {
    // the site runs with trailingSlash: true — without the slash every call through this
    // same-origin door was answered with a 308 first and sent again (one more round trip each)
    return `${base}${p.replace(/^([^?#]*?)\/?(?=[?#]|$)/, "$1/")}`;
  }
  return `${base}${p}`;
}

function isOurApiUrl(url) {
  const BASE_URL = getBaseUrl();
  try {
    if (BASE_URL.startsWith("/") && typeof window !== "undefined") {
      const req = typeof url === "string" ? new URL(url, window.location.origin) : url;
      return req.pathname.startsWith(BASE_URL);
    }
    const base = new URL(BASE_URL);
    const req = typeof url === "string" ? new URL(url, base) : url;
    return req.host === base.host;
  } catch {
    return false;
  }
}

const NEED_TWO_FA_EVENT = "hami:needTwoFa";

/** نشست نامعتبر یا منقضی — نمایش مودال ورود (به‌جای هدایت به URL لاگین) */
export const NEED_LOGIN_EVENT = "hami:needLogin";

/** «https://apigw…/v1/hami/tickets/5?x=1» → «/tickets/5» (null if it is not a call to the messenger's backend). */
function apiPathOf(url) {
  try {
    const base = new URL(getBaseUrl(), window.location.origin);
    const req = new URL(url, base);
    if (req.host !== base.host || !req.pathname.startsWith(base.pathname.replace(/\/$/, ""))) return null;
    return req.pathname.slice(base.pathname.replace(/\/$/, "").length) || "/";
  } catch {
    return null;
  }
}

function installAuthInterceptor() {
  const originalFetch = window.fetch;
  window.fetch = function (input, init) {
    const method = init?.method || (typeof input === "object" && input?.method) || "GET";
    // support mode: a call the support backend does not serve never leaves the phone
    if (isSupportMode()) {
      const apiPath = apiPathOf(typeof input === "string" ? input : input?.url ?? "");
      if (apiPath != null && !isServedBySupport(method, apiPath)) return Promise.resolve(unsupportedResponse());
    }
    return originalFetch.call(this, input, init).then(async (res) => {
      const url = typeof input === "string" ? input : input?.url ?? "";
      if (res.status === 401 && isOurApiUrl(url)) {
        if (!isPublicStoryApiRequest(url, method)) {
          window.dispatchEvent(new CustomEvent(NEED_LOGIN_EVENT));
        }
        return res;
      }
      if (res.status === 403 && isOurApiUrl(url)) {
        try {
          const clone = res.clone();
          const data = await clone.json().catch(() => ({}));
          if (data && data.needTwoFa === true) {
            window.dispatchEvent(new CustomEvent(NEED_TWO_FA_EVENT));
          }
        } catch {
          // ignore
        }
      }
      return res;
    });
  };
}

export { NEED_TWO_FA_EVENT };

installAuthInterceptor();

/** WebSocket URL for real-time messages (wss when page is HTTPS, ws when HTTP). */
export function getWebSocketUrl() {
  const origin = resolveBackendOrigin();
  try {
    const u = new URL(origin || "https://hami-back.paziresh24.com");
    const protocol = u.protocol === "https:" ? "wss:" : "ws:";
    return `${protocol}//${u.host}/ws`;
  } catch {
    return "wss://hami-back.paziresh24.com/ws";
  }
}

const API_SUCCESS_STATUSES = new Set(["SUCCESS", "OK", "UPDATED", "CREATED"]);
const API_ERROR_STATUSES = new Set(["ERROR", "FAIL", "FAILED"]);

/** پاسخ موفق API (مثلاً PUT تیکت با status: UPDATED) */
export function isApiSuccessResponse(res, data) {
  if (!res?.ok) return false;
  const status = String(data?.status ?? "").toUpperCase();
  if (API_ERROR_STATUSES.has(status)) return false;
  if (API_SUCCESS_STATUSES.has(status)) return true;
  return res.ok && !data?.status;
}

/** پیام خام API را برای نمایش به کاربر آماده می‌کند؛ پیام‌های انگلیسی عمومی را حذف می‌کند */
export function normalizeApiUserMessage(message) {
  if (!message || typeof message !== "string") return null;
  const trimmed = message.trim();
  const lower = trimmed.toLowerCase();
  if (
    lower === "successfully done." ||
    lower === "successfully done" ||
    lower === "success" ||
    lower === "ok"
  ) {
    return null;
  }
  // پیام انگلیسی سرور به کاربر نمی‌رسد. متن فارسیِ همان کار جایش می‌نشیند.
  if (!isUserFacingText(trimmed)) return null;
  return trimmed;
}

export async function apiFetch(path, options = {}) {
  const url = getApiUrl(path);
  const res = await fetch(url, {
    ...options,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
  });
  return res;
}
