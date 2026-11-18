import { useEffect } from 'react';
import useIsNewAppShell from '@/common/hooks/useIsNewAppShell';
import { isDoctorDeviceCached } from '@/common/utils/doctorDeviceCache';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { ensureAppServiceWorker } from '@/modules/offline/appServiceWorker';

// The sync itself (appointment, doctor and photo requests) runs only for a signed-in user of the new app, so it
// is loaded only then instead of with every page. docs/performance.md §۳.۲۶
const runSync = (userId: string) =>
  import('./sync').then(({ syncOfflineAppointments }) => syncOfflineAppointments(userId)).catch(() => undefined);

/**
 * New Android app only (version_code ≥ 9100): copies the signed-in patient's latest appointments to the device on every launch,
 * whenever the app returns to the foreground and whenever the connection comes back.
 */
export const useOfflineAppointmentsSync = () => {
  const isApplication = useIsNewAppShell(); // new Android app only (version_code ≥ 9100)
  const isLogin = useUserInfoStore(state => state.isLogin);
  const userId = useUserInfoStore(state => state.info?.id);

  useEffect(() => {
    if (!isApplication || !isLogin || !userId) return;

    // entering the app signed in: install the whole-site worker (pages kept for offline use)
    void ensureAppServiceWorker({ isDoctorDevice: isDoctorDeviceCached() });

    const sync = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) void runSync(String(userId));
    };
    sync();
    document.addEventListener('visibilitychange', sync);
    window.addEventListener('online', sync);
    return () => {
      document.removeEventListener('visibilitychange', sync);
      window.removeEventListener('online', sync);
    };
  }, [isApplication, isLogin, userId]);
};
