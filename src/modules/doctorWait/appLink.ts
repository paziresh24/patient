/** The Android app (a TWA on www.paziresh24.com). Its manifest lists the site, and the site's manifest lists it. */
export const APP_PACKAGE = 'com.paziresh24.paziresh24';
const APP_HOST = 'www.paziresh24.com';

/**
 * Whether our app is on this phone: true / false from Chrome (getInstalledRelatedApps, which works because
 * the site's web manifest names the app and the app's asset statements name the site), null when the
 * browser cannot tell (another browser, an older Chrome, an app build without the statements).
 */
export const appInstalled = async (): Promise<boolean | null> => {
  const nav = typeof navigator === 'undefined' ? null : (navigator as Navigator & { getInstalledRelatedApps?: () => Promise<Array<{ id?: string }>> });
  if (typeof nav?.getInstalledRelatedApps !== 'function') return null;
  try {
    const apps = await nav.getInstalledRelatedApps();
    return apps.some(app => app?.id === APP_PACKAGE);
  } catch {
    return null;
  }
};

/**
 * Opens `path` inside the app; when the app is not there, Chrome goes to `fallback` instead (an Android
 * intent link with browser_fallback_url). Must run from a tap (Chrome needs a user gesture for it).
 */
export const appIntentUrl = (path: string, fallback: string) =>
  `intent://${APP_HOST}${path}#Intent;scheme=https;package=${APP_PACKAGE};S.browser_fallback_url=${encodeURIComponent(fallback)};end`;

/** Kept apart so tests can watch where the page goes. */
export const goTo = (url: string) => {
  window.location.href = url;
};
