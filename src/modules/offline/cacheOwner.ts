import { clearAppDataCache } from '@/modules/hami/app/utils/appDataCache';
import { clearOfflineAppointments } from '@/modules/offlineAppointments/storage';
import { clearAppServiceWorkerData } from './appServiceWorker';
import { clearLastUser } from './offlineSession';

const OWNER_KEY = 'p24-offline-cache-owner';

/** Forget everything saved for offline use: appointments, chats, saved pages. */
export const clearAllOfflineData = () => {
  clearOfflineAppointments();
  clearLastUser();
  void clearAppServiceWorkerData();
  void clearAppDataCache();
  try {
    localStorage.removeItem(OWNER_KEY);
  } catch {
    // storage blocked
  }
};

/**
 * Whose data is on this device. Called every time a user is known: if the copies belong to someone else (an account
 * switch, or a session that expired without a logout) they are dropped before the new user can see them.
 * Returns true when a clear happened.
 */
export const reconcileOfflineDataOwner = (userId?: string | number | null): boolean => {
  if (typeof window === 'undefined' || userId == null || userId === '') return false;
  const id = String(userId);
  try {
    const owner = localStorage.getItem(OWNER_KEY);
    if (owner && owner !== id) {
      clearAllOfflineData();
      localStorage.setItem(OWNER_KEY, id);
      return true;
    }
    if (!owner) localStorage.setItem(OWNER_KEY, id);
  } catch {
    // storage blocked: nothing is saved either
  }
  return false;
};
