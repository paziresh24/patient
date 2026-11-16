import { isLocalDevHost } from './isLocalDevHost';
import { isPWA } from './isPwa';
import { isNewApp } from './newAppShell';
import { ensureAppServiceWorker } from '@/modules/offline/appServiceWorker';

const SW_PATH = '/doctor-shell-sw.js';
const CACHE_NAME = 'p24-doctor-shell-v1';

const isServiceWorkerSupported = () => typeof window !== 'undefined' && 'serviceWorker' in navigator;

export const ensureDoctorShellCache = () => {
  // New app: one worker for everything (offline pages + doctor home shell + messenger pushes), see public/app-sw.js.
  if (isNewApp()) {
    void ensureAppServiceWorker({ isDoctorDevice: true });
    return;
  }
  if (!isServiceWorkerSupported() || isLocalDevHost() || !isPWA()) return;

  void navigator.serviceWorker.register(SW_PATH, { scope: '/' }).catch(() => undefined);
};

export const clearDoctorShellCache = async () => {
  if (!isServiceWorkerSupported()) return;

  const registrations = await navigator.serviceWorker.getRegistrations();
  await Promise.all(
    registrations
      .filter(registration => registration.active?.scriptURL.includes('doctor-shell-sw.js'))
      .map(registration => registration.unregister()),
  );

  if ('caches' in window) {
    await caches.delete(CACHE_NAME); // also the doctor mark of the new app's worker (public/app-sw.js)
  }
};

export const prefetchDoctorShellDocuments = () => {
  if (typeof window === 'undefined') return;

  ['/apphome/', '/_/'].forEach(path => {
    try {
      const link = document.createElement('link');
      link.rel = 'prefetch';
      link.href = path;
      document.head.appendChild(link);
    } catch {
      // ignore
    }
  });
};
