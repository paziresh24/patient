import { useCallback, useEffect, useState } from "react";

const SEND_ON_ENTER_KEY = "hami_send_on_enter";
const SEND_ON_ENTER_EVENT = "hami:send-on-enter-changed";

function readSendOnEnter() {
  try {
    const stored = localStorage.getItem(SEND_ON_ENTER_KEY);
    return stored === null ? true : stored === "true";
  } catch {
    return true;
  }
}

/** تنظیم «ارسال با Enter»، هماهنگ بین هر تب و هر صفحه‌ای که همزمان باز است */
export function useSendOnEnter() {
  const [sendOnEnter, setSendOnEnterState] = useState(readSendOnEnter);

  useEffect(() => {
    const onChange = (e) => {
      setSendOnEnterState(e?.detail ?? readSendOnEnter());
    };
    const onStorage = (e) => {
      if (e.key === SEND_ON_ENTER_KEY) setSendOnEnterState(readSendOnEnter());
    };
    window.addEventListener(SEND_ON_ENTER_EVENT, onChange);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(SEND_ON_ENTER_EVENT, onChange);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const setSendOnEnter = useCallback((next) => {
    setSendOnEnterState((prev) => {
      const value = typeof next === "function" ? next(prev) : next;
      try {
        localStorage.setItem(SEND_ON_ENTER_KEY, String(value));
      } catch {
        // ignore
      }
      window.dispatchEvent(new CustomEvent(SEND_ON_ENTER_EVENT, { detail: value }));
      return value;
    });
  }, []);

  const toggleSendOnEnter = useCallback(() => {
    setSendOnEnter((prev) => !prev);
  }, [setSendOnEnter]);

  return [sendOnEnter, setSendOnEnter, toggleSendOnEnter];
}
