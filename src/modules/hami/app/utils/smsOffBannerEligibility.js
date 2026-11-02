import { getNotificationSettings } from "../api/notificationSettings";
import { getPushNotificationStatus } from "./pushNotificationSettings";

let cachedEligible = null;
let pendingCheck = null;

export function invalidateSmsOffBannerEligibility() {
  cachedEligible = null;
}

export async function resolveSmsOffBannerEligibility() {
  if (cachedEligible !== null) return cachedEligible;

  if (!pendingCheck) {
    pendingCheck = (async () => {
      try {
        const pushStatus = await getPushNotificationStatus();
        if (!pushStatus.enabled) return false;
        const settings = await getNotificationSettings();
        return !!settings.smsNotificationsEnabled;
      } catch {
        return false;
      }
    })();
  }

  try {
    cachedEligible = await pendingCheck;
    return cachedEligible;
  } finally {
    pendingCheck = null;
  }
}
