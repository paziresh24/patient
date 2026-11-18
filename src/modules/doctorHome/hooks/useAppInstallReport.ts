import { reportAppInstall } from '@/common/apis/services/notifications/inbox';
import { isNewApp } from '@/common/utils/newAppShell';
import { useEffect } from 'react';

const SENT_KEY = 'p24-app-install-reported';

const read = (store: () => Storage, key: string) => {
  try {
    return store().getItem(key);
  } catch {
    return null;
  }
};

/**
 * Inside the Android app, tell the notifications service once per session that this account has the app,
 * which version, and whether Android lets it show notifications. Install stats then include people who
 * never linked notifications. Analytics only: a failure is ignored and retried next session.
 */
export const useAppInstallReport = (isLogin: boolean) => {
  useEffect(() => {
    if (!isLogin || typeof window === 'undefined' || !isNewApp()) return;
    if (read(() => window.sessionStorage, SENT_KEY)) return;
    try {
      window.sessionStorage.setItem(SENT_KEY, '1');
    } catch {
      // private mode: still report once for this page
    }
    const code = Number(read(() => window.localStorage, 'app:version_code'));
    const name = read(() => window.localStorage, 'app:version_name');
    const os = read(() => window.localStorage, 'p24-os-notifications');
    reportAppInstall({
      platform: 'android',
      ...(Number.isInteger(code) && code > 0 ? { version_code: code } : {}),
      ...(name ? { version_name: name.slice(0, 40) } : {}),
      ...(os === '1' || os === '0' ? { os_notifications: os === '1' } : {}),
    }).catch(() => undefined);
  }, [isLogin]);
};
