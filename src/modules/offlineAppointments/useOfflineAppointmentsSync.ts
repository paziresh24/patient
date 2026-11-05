import { useEffect } from 'react';
import { useApplication } from '@/common/hooks/useApplication';
import { isDoctorDeviceCached } from '@/common/utils/doctorDeviceCache';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { syncOfflineAppointments } from './sync';

/**
 * App only: copies the signed-in patient's latest appointments to the device on every launch,
 * whenever the app returns to the foreground and whenever the connection comes back.
 */
export const useOfflineAppointmentsSync = () => {
  const isApplication = useApplication();
  const isLogin = useUserInfoStore(state => state.isLogin);
  const userId = useUserInfoStore(state => state.info?.id);

  useEffect(() => {
    if (!isApplication || !isLogin || !userId || isDoctorDeviceCached()) return;

    const sync = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) void syncOfflineAppointments(String(userId));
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
