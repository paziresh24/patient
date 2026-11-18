import { useDoctorDeviceCached } from '@/common/hooks/useDoctorDeviceCached';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import { hasPendingSettingsSync } from '../utils/settingsSyncPending';

const SettingsSyncRunner = dynamic(() => import('./settingsSyncRunner'), { ssr: false });

/**
 * Should the settings queues run on this device? Only someone signed in (or a doctor's device, whose doctor home
 * shows from cache before sign-in is confirmed) can make a settings change, and anything a refresh left behind is
 * in localStorage. For everyone else — a guest on the home page — the runner had nothing to send: it only wrote
 * a «LOAD» line in its debug log (p24-sync-log). docs/performance.md §۳.۲۶
 */
export const shouldRunSettingsSync = ({ isLogin, doctorDevice, pending }: { isLogin: boolean; doctorDevice: boolean; pending: boolean }) =>
  isLogin || doctorDevice || pending;

/** Mounts SettingsSyncRunner (as before, from the app root) once it has something to do, and keeps it mounted. */
export const SettingsSyncGate = () => {
  const isLogin = useUserInfoStore(state => state.isLogin);
  const doctorDevice = useDoctorDeviceCached();
  const [pending, setPending] = useState(false);
  const [active, setActive] = useState(false);

  // After mount, like the runner's own start: the server render and the first client render stay the same.
  useEffect(() => setPending(hasPendingSettingsSync()), []);

  useEffect(() => {
    if (!active && shouldRunSettingsSync({ isLogin, doctorDevice, pending })) setActive(true);
  }, [active, isLogin, doctorDevice, pending]);

  return active ? <SettingsSyncRunner /> : null;
};

export default SettingsSyncGate;
