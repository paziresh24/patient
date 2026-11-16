import { ENV } from "../env";
import { useEffect, useRef } from "react";
import { useCurrentUser } from "../context/CurrentUserContext";
import { dropWebPushInNewApp, isPushSupported, subscribeToWebPush } from "../push/webPush";
import { isNewApp } from "@/common/utils/newAppShell";
import { canUse } from "../support/capabilities";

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
    if (!canUse("push")) return; // support has no push service
    if (!ENV.PROD) return;
    if (isNewApp()) {
      // native notifications in the new app: no web push, and an old subscription is removed
      syncedRef.current = true;
      dropWebPushInNewApp().catch(() => {});
      return;
    }
    if (!isPushSupported()) return;
    if (Notification.permission !== "granted") return;

    syncedRef.current = true;
    subscribeToWebPush().catch(() => {
      syncedRef.current = false;
    });
  }, [remoteId, loading]);

  return null;
}
