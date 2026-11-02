/**
 * لینک‌های اکشن بازیابی گفت‌وگو (luthuli): فراخوانی fire-and-forget هستند، نه صفحه
 * برای باز کردن. اینجا تشخیص URL و فراخوانی fetch آن‌ها است.
 */

const SAGA_DOMAINS = ["paziresh24.com", "p24cloud.ir"];

const SAGA_PATH_RE =
  /^\/v1\/chat-recovery\/[^/]+\/(saga\/(confirm|execute|decline|wait|cancel-only|cancel-confirm)|go-to-new-chat)\/?$/;

function matchesSagaDomain(hostname) {
  const h = String(hostname || "").toLowerCase();
  return SAGA_DOMAINS.some((domain) => h === domain || h.endsWith(`.${domain}`));
}

/** آیا این لینک یکی از اکشن‌های saga بازیابی گفت‌وگوست؟ */
export function isChatRecoverySagaUrl(href) {
  if (!href || typeof window === "undefined") return false;
  let url;
  try {
    url = new URL(href, window.location.origin);
  } catch {
    return false;
  }
  if (url.protocol !== "https:") return false;
  if (!matchesSagaDomain(url.hostname)) return false;
  return SAGA_PATH_RE.test(url.pathname);
}

const DEFAULT_TIMEOUT_MS = 120000;
const MAX_HOPS = 2;

/**
 * اکشن saga را fetch می‌کند (با کوکی نشست). اگر پاسخ به یک saga دیگر redirect/next
 * بدهد، حداکثر MAX_HOPS بار دنبال می‌شود. ریجکت فقط برای خطای واقعی سرور/شبکه یا
 * timeout است؛ تماس‌گیرنده تصمیم می‌گیرد که timeout را چطور به کاربر نشان دهد.
 */
export async function runChatRecoverySaga(initialHref, { timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  let href = initialHref;
  let hops = 0;
  let json = null;

  while (href && hops <= MAX_HOPS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let response;
    try {
      response = await fetch(href, {
        credentials: "include",
        headers: { Accept: "application/json" },
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }

    try {
      json = await response.json();
    } catch {
      json = null;
    }

    if (!response.ok) {
      const error = new Error(json?.message || `HTTP ${response.status}`);
      error.status = response.status;
      error.payload = json;
      throw error;
    }

    const next = json?.redirect_url || json?.next_url || null;
    if (next && isChatRecoverySagaUrl(next) && hops < MAX_HOPS) {
      href = next;
      hops += 1;
      continue;
    }

    return { json, redirectUrl: next && !isChatRecoverySagaUrl(next) ? next : null };
  }

  return { json, redirectUrl: null };
}
