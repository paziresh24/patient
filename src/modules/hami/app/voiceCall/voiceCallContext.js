import { createContext, useContext, useSyncExternalStore } from "react";

export const VoiceCallContext = createContext(null);

/** null یعنی Provider نصب نیست — دکمه‌ها باید خودشان را پنهان کنند */
export function useVoiceCall() {
  return useContext(VoiceCallContext);
}

/** رویدادی که «تماس امن» قدیمی را باز می‌کند (TicketDataTags گوش می‌دهد) */
export const OPEN_SAFE_CALL_EVENT = "hami:voiceCall:openSafeCall";

export const CALL_RING_TIMEOUT_MS = 45000;

/* ---------- آیا تماس امن برای این گفت‌وگو هست؟ ---------- */
// TicketDataTags دکمه‌ی تماس امن را می‌شناسد و همین‌جا خبر می‌دهد.
// دکمه‌ی هدر از همین می‌فهمد انتخاب‌گر را نشان دهد یا نه.

const safeCallByTicket = new Map();
const safeCallListeners = new Set();

export function setSafeCallAvailable(ticketId, available) {
  if (ticketId == null) return;
  const key = String(ticketId);
  if (safeCallByTicket.get(key) === !!available) return;
  safeCallByTicket.set(key, !!available);
  safeCallListeners.forEach((cb) => cb());
}

function subscribeSafeCall(cb) {
  safeCallListeners.add(cb);
  return () => safeCallListeners.delete(cb);
}

export function useSafeCallAvailable(ticketId) {
  return useSyncExternalStore(
    subscribeSafeCall,
    () => (ticketId == null ? false : safeCallByTicket.get(String(ticketId)) === true),
    () => false
  );
}

export function openSafeCall(ticketId) {
  window.dispatchEvent(new CustomEvent(OPEN_SAFE_CALL_EVENT, { detail: { ticketId } }));
}
