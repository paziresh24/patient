import { ENV } from "../env";
import { useEffect, useRef } from "react";
import { apiFetch } from "../api/client";
import { useCurrentUser } from "../context/CurrentUserContext";

/** فقط وقتی Firebase (google-services.json) روی اندروید تنظیم شده باشد فعال کنید. */
function isNativePushEnabled() {
  return ENV.VITE_NATIVE_PUSH_ENABLED === "true";
}

async function registerTokenOnBackend({ token, platform, appVersion, deviceId }) {
  if (!token) return;
  await apiFetch("/push/native/token", {
    method: "POST",
    body: JSON.stringify({
      token,
      platform,
      appVersion,
      deviceId,
    }),
  });
}

export default function NativePushRegistration() {
  const { remoteId, loading } = useCurrentUser();
  const startedRef = useRef(false);

  useEffect(() => {
    if (loading || !remoteId) {
      startedRef.current = false;
      return undefined;
    }
    if (startedRef.current) return undefined;
    if (!window.Capacitor?.isNativePlatform?.()) return undefined;
    if (!isNativePushEnabled()) return undefined;

    startedRef.current = true;
    let regListener = null;
    let errorListener = null;
    let active = true;

    (async () => {
      try {
        const [{ PushNotifications }, { App }] = await Promise.all([
          import("@capacitor/push-notifications"),
          import("@capacitor/app"),
        ]);

        const appInfo = await App.getInfo().catch(() => null);
        const platform = window.Capacitor?.getPlatform?.() === "ios" ? "ios" : "android";
        const appVersion = appInfo?.version || null;
        const deviceId = null;

        regListener = await PushNotifications.addListener("registration", (token) => {
          registerTokenOnBackend({
            token: token?.value || "",
            platform,
            appVersion,
            deviceId,
          }).catch(() => {});
        });

        errorListener = await PushNotifications.addListener("registrationError", () => {});

        const perm = await PushNotifications.requestPermissions();
        if (perm.receive !== "granted") return;
        if (!active) return;
        await PushNotifications.register();
      } catch {
        // ignore errors to avoid affecting app boot
      }
    })();

    return () => {
      active = false;
      regListener?.remove?.();
      errorListener?.remove?.();
    };
  }, [remoteId, loading]);

  return null;
}
