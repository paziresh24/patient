/**
 * The localStorage keys of the two settings queues (settingsSync / smsSync), here so the app root can tell —
 * without loading the queues — whether anything is still waiting to be sent. docs/performance.md §۳.۲۳
 */
export const SETTINGS_SYNC_STORAGE_KEY = 'p24-settings-sync';
export const SMS_SYNC_STORAGE_KEY = 'p24-sms-wanted';
/** The SMS queue of older builds; smsSync removes it when it loads. */
export const LEGACY_SMS_OUTBOX_KEY = 'p24-sms-outbox';

/** True when a refresh or a closed tab left a settings change (or an old SMS queue) on this device. */
export const hasPendingSettingsSync = () => {
  if (typeof window === 'undefined') return false;
  try {
    const storage = window.localStorage;
    if (storage.getItem(SMS_SYNC_STORAGE_KEY) != null || storage.getItem(LEGACY_SMS_OUTBOX_KEY) != null) return true;
    const raw = storage.getItem(SETTINGS_SYNC_STORAGE_KEY);
    if (raw == null) return false;
    const ops = JSON.parse(raw);
    // Unreadable or not a list: let the queue itself decide, as before.
    return !Array.isArray(ops) || ops.length > 0;
  } catch {
    return true;
  }
};
