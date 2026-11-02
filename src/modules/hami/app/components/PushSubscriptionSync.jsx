import { ENV } from "../env";
import { useEffect, useRef } from "react";
import { useCurrentUser } from "../context/CurrentUserContext";
import { isPushSupported, subscribeToWebPush } from "../push/webPush";

/**
 * وقتی کاربر لاگین است و قبلاً اجازه نوتیف داده، subscription را با بک‌اند همگام می‌کند.
 */
export default function PushSubscriptionSync() {
  const { remoteId, loading } = useCurrentUser();
  const syncedRef = useRef(false);

  useEffect(() => {
    if (loading || !remoteId) {
      syncedRef.current = false;
      return;
    }
    if (syncedRef.current) return;
    if (!ENV.PROD) return;
    if (!isPushSupported()) return;
    if (Notification.permission !== "granted") return;

    syncedRef.current = true;
    subscribeToWebPush().catch(() => {
      syncedRef.current = false;
    });
  }, [remoteId, loading]);

  return null;
}
