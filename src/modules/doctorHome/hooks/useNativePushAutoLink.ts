import { getNotificationPreferences, linkedPhoneId, registerAndroidDevice } from '@/common/apis/services/notifications/inbox';
import { useEffect } from 'react';
import {
  NATIVE_PUSH_RESULT_EVENT,
  autoLinkTried,
  clearNativePushEnabled,
  isAutoLinkPending,
  isNativePushCapable,
  isNativePushEnabled,
  isOsNotificationsOn,
  launchedByLinkingApp,
  markAutoLinkTried,
  markNativePushEnabled,
  nativePushEnableUrl,
  rememberNativePushCapability,
  setAutoLinkPending,
  takeNativePushResult,
} from '../utils/nativePush';

/**
 * On any page of the app: when Android already lets the app show notifications, link this phone to the
 * account without asking. The app's enable step shows nothing when the permission is there (it only hands
 * over the phone's token), so the user sees no question and no sheet. Asking stays for phones where
 * Android has notifications off (the chats sheet, profile settings).
 */
/**
 * Off (2026-11-18): on a doctor's Xiaomi the app opened for a moment and then Google Play, every launch, from the
 * day the silent link shipped; the cause is not proven yet. Until it is, the phone is linked only when the user
 * asks (the chats sheet, profile settings); the app's answer to such a request is still handled below.
 */
const SILENT_LINK_ENABLED = false;

export const useNativePushAutoLink = (isLogin: boolean) => {
  useEffect(() => {
    if (!isLogin || typeof window === 'undefined') return undefined;
    rememberNativePushCapability();

    const handle = () => {
      if (!isAutoLinkPending()) return;
      const result = takeNativePushResult();
      if (!result) return;
      setAutoLinkPending(false);
      if (!result.granted || !result.token) return;
      registerAndroidDevice(result.token)
        .then(() => markNativePushEnabled())
        .catch(() => undefined);
    };
    window.addEventListener(NATIVE_PUSH_RESULT_EVENT, handle);
    handle();

    const link = () => {
      if (autoLinkTried()) return;
      markAutoLinkTried();
      setAutoLinkPending(true);
      window.location.href = nativePushEnableUrl(window.location.pathname + window.location.search);
    };

    // only when the app that opened this page answers the link (never from what localStorage remembers of an older install)
    if (isNativePushCapable() && isOsNotificationsOn() && launchedByLinkingApp()) {
      // not linked, or linked before the page kept the phone's id (logout could not unlink it): link again, silently
      if (!isNativePushEnabled() || !linkedPhoneId()) link();
      else {
        // «on» here but the server has no phone for this account (app reinstalled, token revoked): link again
        getNotificationPreferences()
          .then(prefs => {
            if (prefs.android_device !== false) return;
            clearNativePushEnabled();
            link();
          })
          .catch(() => undefined);
      }
    }
    return () => window.removeEventListener(NATIVE_PUSH_RESULT_EVENT, handle);
  }, [isLogin]);
};
