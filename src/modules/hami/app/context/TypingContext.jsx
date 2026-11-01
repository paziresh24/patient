/**
 * وضعیت تایپ و ضبط صوت در هر گفت‌وگو (از WebSocket).
 * برای نمایش «در حال تایپ» / «در حال ضبط صوت» کنار نام کاربر و در لیست گفت‌وگوها.
 */

import { createContext, useContext, useState, useEffect, useMemo } from "react";
import { subscribeToTypingStatus } from "../api/wsShared";

const TypingContext = createContext(null);

export function useTyping() {
  const ctx = useContext(TypingContext);
  return ctx;
}

/**
 * وضعیت تایپ/ضبط برای یک گفت‌وگو: Map<remoteId, "typing"|"recording">
 */
export function TypingProvider({ children }) {
  const [byTicket, setByTicket] = useState(() => new Map());

  useEffect(() => {
    const unsub = subscribeToTypingStatus((ticketId, remoteId, status) => {
      setByTicket((prev) => {
        // خبرِ تکراری (همان وضعیتِ قبلی) کل برنامه را از نو نمی‌سازد.
        // برای پزشکِ پرترافیک ثانیه‌ای ده‌ها خبرِ «در حال تایپ» می‌رسد.
        const current = prev.get(ticketId)?.get(remoteId) || null;
        if (current === (status || null)) return prev;
        const next = new Map(prev);
        const map = new Map(next.get(ticketId) || []);
        if (status) {
          map.set(remoteId, status);
        } else {
          map.delete(remoteId);
        }
        if (map.size > 0) {
          next.set(ticketId, map);
        } else {
          next.delete(ticketId);
        }
        return next;
      });
    });
    return unsub;
  }, []);

  const value = useMemo(
    () => ({
      getStatusForTicket: (ticketId) => {
        const map = byTicket.get(Number(ticketId));
        return map ? new Map(map) : new Map();
      },
      getStatus: (ticketId, remoteId) => {
        const map = byTicket.get(Number(ticketId));
        if (!map) return null;
        return map.get(Number(remoteId)) || null;
      },
    }),
    [byTicket]
  );

  return (
    <TypingContext.Provider value={value}>{children}</TypingContext.Provider>
  );
}
