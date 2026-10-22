import { fromBrowserPath } from "../utils/hamiPaths";
/**
 * زدن روی اعلان وقتی برنامه از قبل باز است: سرویس‌ورکر همان پنجره را جلو می‌آورد و این‌جا
 * داخلِ خودِ برنامه به نشانی اعلان می‌رویم، بدون بار شدنِ دوباره‌ی صفحه.
 */

import { useEffect } from "react";
import { useNavigate } from "react-router-dom";

export default function NotificationNavigation() {
  const navigate = useNavigate();

  useEffect(() => {
    if (typeof navigator === "undefined" || !navigator.serviceWorker) return undefined;
    const onMessage = (event) => {
      const data = event?.data;
      if (!data || data.type !== "hami:open-url" || typeof data.url !== "string") return;
      let target;
      try {
        target = new URL(data.url, window.location.origin);
      } catch {
        return;
      }
      if (target.origin !== window.location.origin) return;
      navigate(`${fromBrowserPath(target.pathname)}${target.search}${target.hash}`);
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    return () => navigator.serviceWorker.removeEventListener("message", onMessage);
  }, [navigate]);

  return null;
}
