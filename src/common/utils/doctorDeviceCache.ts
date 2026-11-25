import { APP_SPLASH_DOCTOR_HOME_KEY, APP_SPLASH_MIN_VERSION_CODE } from './appSplash';
import { unregisterAppLaunchShell } from './appLaunchShell';
import { NEW_APP_SHELL_ATTR, isNewApp } from './newAppShell';
import { APP_SW_URL } from './appSwUrl';
import { isDoctorHomeRedirectPath } from './doctorHomePaths';
import { clearDoctorShellCache, ensureDoctorShellCache, prefetchDoctorShellDocuments } from './doctorShellCache';
import { isCentersUserNotFound } from '@/common/apis/services/doctor/centersByUserId';

export const DOCTOR_DEVICE_CACHE_EVENT = 'p24:doctor-device-cache';
export const DOCTOR_DEVICE_CACHE_KEY = 'doctor-home-device';

const notifyDoctorDeviceCache = () => {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(DOCTOR_DEVICE_CACHE_EVENT));
};
/** Set on <html> before React so CSS can hide boot loading without hydration mismatch. */
export const DOCTOR_DEVICE_DOM_ATTR = 'data-doctor-device';

const syncDoctorDeviceDomAttr = (enabled: boolean) => {
  if (typeof document === 'undefined') return;
  try {
    if (enabled) document.documentElement.setAttribute(DOCTOR_DEVICE_DOM_ATTR, '1');
    else document.documentElement.removeAttribute(DOCTOR_DEVICE_DOM_ATTR);
  } catch {
    // ignore
  }
};

export const setDoctorDeviceCache = () => {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(DOCTOR_DEVICE_CACHE_KEY, '1');
  } catch {
    // storage can be blocked (private mode / webview) — the DOM flag still applies
  }
  syncDoctorDeviceDomAttr(true);
  ensureDoctorShellCache();
  // older app builds: the doctor worker replaces the launch one; the new app keeps its single worker
  if (!isNewApp()) void unregisterAppLaunchShell().catch(() => undefined);
  prefetchDoctorShellDocuments();
  notifyDoctorDeviceCache();
};

export const clearDoctorDeviceCache = () => {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(DOCTOR_DEVICE_CACHE_KEY);
  } catch {
    // storage can be blocked (private mode / webview)
  }
  syncDoctorDeviceDomAttr(false);
  void clearDoctorShellCache();
  notifyDoctorDeviceCache();
};

export const isDoctorDeviceCached = () => {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(DOCTOR_DEVICE_CACHE_KEY) === '1';
  } catch {
    // storage blocked (private mode / webview) throws SecurityError — treat as not cached
    return false;
  }
};

export const isDoctorDeviceMarkedInDom = () =>
  typeof document !== 'undefined' && document.documentElement.getAttribute(DOCTOR_DEVICE_DOM_ATTR) === '1';

/** Mobile cold load / refresh only — desktop never auto-redirects. */
export const shouldRedirectCachedDoctorHome = () => {
  if (typeof window === 'undefined') return false;
  if (!isDoctorDeviceCached()) return false;
  if (!window.matchMedia('(max-width: 767px)').matches) return false;
  return isDoctorHomeRedirectPath(window.location.pathname);
};

export const redirectCachedDoctorHome = () => {
  if (!shouldRedirectCachedDoctorHome()) return false;
  if ((window as unknown as Record<string, unknown>)[APP_SPLASH_DOCTOR_HOME_KEY]) return true;
  window.location.replace('/_/');
  return true;
};

/** Marks <html data-doctor-device="1"> before React when LS flag is set (all paths). */
export const DOCTOR_HOME_INLINE_DEVICE_MARK_SCRIPT =
  "(function(){try{var k='" +
  DOCTOR_DEVICE_CACHE_KEY +
  "';if(localStorage.getItem(k)==='1')document.documentElement.setAttribute('" +
  DOCTOR_DEVICE_DOM_ATTR +
  "','1');}catch(e){}})();";

/**
 * Runs before React hydrates — mobile only; handles trailingSlash (/apphome/). Must come after NEW_APP_SHELL_INLINE_SCRIPT:
 * inside the new app (its <html> attribute) the doctor shares the whole-site worker app-sw.js, older builds keep doctor-shell-sw.js.
 */
export const DOCTOR_HOME_INLINE_REDIRECT_SCRIPT =
  "(function(){try{var k='" +
  DOCTOR_DEVICE_CACHE_KEY +
  "';if(localStorage.getItem(k)!=='1')return;if(!window.matchMedia('(max-width:767px)').matches)return;var p=location.pathname;if(p.length>1&&p.charAt(p.length-1)==='/')p=p.slice(0,-1);if(!p)p='/';if(p!=='/'&&p!=='/apphome')return;var h='/_/';var q=location.search;var splash=p==='/apphome'&&/[?&]application=true(&|$)/.test(q)&&(+((/[?&]version_code=(\\d+)/.exec(q)||[])[1])>=" +
  APP_SPLASH_MIN_VERSION_CODE +
  ");try{var l=document.createElement('link');l.rel='prefetch';l.href=h;document.head.appendChild(l);}catch(e){}try{var hn=location.hostname;if(hn!=='localhost'&&hn!=='127.0.0.1'&&hn!=='local.paziresh24.com'&&'serviceWorker' in navigator){navigator.serviceWorker.register(document.documentElement.hasAttribute('" + NEW_APP_SHELL_ATTR + "')?'" + APP_SW_URL + "':'/doctor-shell-sw.js',{scope:'/'}).catch(function(){});}}catch(e){}if(splash){window." +
  APP_SPLASH_DOCTOR_HOME_KEY +
  "=h;return;}location.replace(h);}catch(e){}})();";

export type DoctorCentersResult = unknown[] | null | { readonly notFound: true };

/**
 * Definitive demotion evidence for the sticky device flag: centers known-empty, or
 * drprofile answered "no such doctor" (400/404 sentinel). Unknown (null — network/5xx)
 * never demotes; sticky doctor fields veto. Bug: a patient inheriting a previous
 * doctor's `doctor-home-device` flag kept the doctor menu (مراجعین من) forever,
 * because the 400/no-record path never reached the cleanup branch.
 */
export const shouldClearStaleDoctorDevice = (
  centersResult: DoctorCentersResult,
  user?: { is_doctor?: boolean; provider?: { job_title?: string | null } | null },
) => {
  if (user?.is_doctor === true) return false;
  if (user?.provider?.job_title === 'doctor') return false;
  if (Array.isArray(centersResult)) return centersResult.length === 0;
  return isCentersUserNotFound(centersResult);
};
