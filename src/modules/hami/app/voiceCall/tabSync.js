/**
 * هماهنگیِ زبانه‌ها برای تماس.
 *
 * فقط یک زبانه وارد تماس می‌شود: همان که کاربر در آن تماس گرفت یا جواب داد. آن زبانه تماس را
 * «برمی‌دارد» (claim) و بقیه‌ی زبانه‌ها زنگ را قطع می‌کنند و فقط نشان می‌دهند تماس در زبانه‌ی دیگری است.
 *
 * پیام‌ها:
 *   { t: "claim", callId, at, info }   این زبانه تماس را دارد
 *   { t: "release", callId }           این زبانه تماس را رها کرد (پایان، بسته شدن، تازه شدن)
 *   { t: "who" }                       زبانه‌ی تازه می‌پرسد کسی تماس دارد؟ صاحبش دوباره claim می‌فرستد
 */

function randomId() {
  try {
    const a = new Uint32Array(2);
    crypto.getRandomValues(a);
    return Array.from(a, (n) => n.toString(36)).join("").slice(0, 12);
  } catch {
    return Math.random().toString(36).slice(2, 14);
  }
}

/** شناسه‌ی همین زبانه، فقط حروف و عدد (برای هویتِ LiveKit هم استفاده می‌شود) */
export const TAB_ID = randomId().replace(/[^a-z0-9]/g, "").slice(0, 12) || "tab";

const CHANNEL = "hami-voice-call";

/**
 * @param {(msg: object) => void} onMessage
 * @returns {{ post: (msg: object) => void, close: () => void }}
 */
export function openTabSync(onMessage) {
  if (typeof window === "undefined" || typeof window.BroadcastChannel !== "function") {
    return { post: () => {}, close: () => {} };
  }
  let ch = null;
  try {
    ch = new window.BroadcastChannel(CHANNEL);
  } catch {
    return { post: () => {}, close: () => {} };
  }
  ch.onmessage = (e) => {
    const msg = e?.data;
    if (!msg || typeof msg !== "object" || msg.tab === TAB_ID) return;
    try {
      onMessage(msg);
    } catch {
      // ignore
    }
  };
  return {
    post: (msg) => {
      try {
        ch.postMessage({ ...msg, tab: TAB_ID });
      } catch {
        // ignore
      }
    },
    close: () => {
      try {
        ch.close();
      } catch {
        // ignore
      }
    },
  };
}
