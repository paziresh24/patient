/** دستهٔ اعلان «آماده دریافت ویزیت» — با وب‌سرویس push هم‌نام است. */
export const VISIT_READINESS_ALERT_CATEGORY = "visit_readiness";

const STORAGE_KEY = "hami:showVisitReadinessAlerts";

/** پیش‌فرض: روشن (true). فقط اگر کاربر صراحتاً خاموش کرده باشد false برمی‌گردد. */
export function getVisitReadinessAlertsEnabled() {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    if (v === null) return true;
    return v === "true";
  } catch {
    return true;
  }
}

export function setVisitReadinessAlertsEnabled(enabled) {
  try {
    localStorage.setItem(STORAGE_KEY, enabled ? "true" : "false");
  } catch {
    // ignore
  }
}
