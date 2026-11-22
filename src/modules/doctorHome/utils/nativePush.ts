/**
 * Native (Android app) notifications bridge — see labs/paziresh24-twa PushEnableActivity.
 * App builds that can turn on native push open the site with `?push=1`; the site sends the user
 * to p24push://enable, and the app reopens its launch URL with `#p24push=<token>&granted=0|1`.
 */
const CAPABLE_KEY = 'p24-native-push-capable';
const PACKAGE_KEY = 'p24-app-package';
export const ENABLED_KEY = 'p24-native-push-enabled';
const RESULT_KEY = 'p24-native-push-result';
/** Android's own notification setting as the app reported it on launch: '1' on, '0' off (absent: old app). */
const OS_KEY = 'p24-os-notifications';
/** sessionStorage: this very app launch reported Android's notification setting (only a new app build does). */
const LAUNCH_OS_KEY = 'p24-os-notifications-launch';
/** sessionStorage: a silent link (no question asked) is waiting for the app's answer. */
const AUTO_KEY = 'p24-native-push-auto';
/** The app's launch URL: widget=1 a home-screen widget is placed (newer builds: widgets=<count>); widget_pin=1 the launcher can add one (AppStatus). */
const WIDGET_KEY = 'p24-app-widget';
const WIDGET_PIN_KEY = 'p24-app-widget-pin';
/** Fired on window when the app hands over its answer live (TWA message channel). */
export const NATIVE_PUSH_RESULT_EVENT = 'p24push';

const storage = {
  get: (key: string) => {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set: (key: string, value: string) => {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // private mode: the card simply shows again next time
    }
  },
};

/**
 * Same as rememberNativePushCapability, inlined in <head> by _document: the app's launch page
 * (/apphome?…&push=1) is redirected to doctor home by an inline script before React mounts, so the
 * marker and the TWA referrer must be stored before that redirect runs. The app's `#p24push=…`
 * answer is moved to sessionStorage and removed from the URL here too: the redirect drops the hash,
 * and the FCM token must not stay in the address bar (Next.js would restore it on hydration).
 * New app builds instead post the answer over the TWA message channel without any navigation;
 * only source-less messages (the app's channel, not frames such as widgets) are accepted.
 */
export const NATIVE_PUSH_INLINE_SCRIPT = String.raw`try{if(/[?&]push=1(&|$)/.test(location.search))localStorage.setItem('${CAPABLE_KEY}','1');var n=/[?&]notif=([01])(&|$)/.exec(location.search);if(n){localStorage.setItem('${OS_KEY}',n[1]);sessionStorage.setItem('${LAUNCH_OS_KEY}','1');if(n[1]==='0')localStorage.removeItem('${ENABLED_KEY}')}var w=/[?&]widget=([01])(&|$)/.exec(location.search);if(w)localStorage.setItem('${WIDGET_KEY}',w[1]);var wc=/[?&]widgets=(\d+)(&|$)/.exec(location.search);if(wc)localStorage.setItem('${WIDGET_KEY}',+wc[1]>0?'1':'0');var wp=/[?&]widget_pin=([01])(&|$)/.exec(location.search);if(wp)localStorage.setItem('${WIDGET_PIN_KEY}',wp[1]);var m=/^android-app:\/\/(com\.paziresh24\.paziresh24[\w.]*)/.exec(document.referrer);if(m){localStorage.setItem('${PACKAGE_KEY}',m[1]);sessionStorage.setItem('${LAUNCH_OS_KEY}','1')}if(location.hash.indexOf('#p24push=')===0){sessionStorage.setItem('${RESULT_KEY}',location.hash.slice(1));history.replaceState(history.state,'',location.pathname+location.search)}addEventListener('message',function(e){if(e.source!==null)return;var h=function(d){if(typeof d==='string'&&d.indexOf('p24push=')===0){sessionStorage.setItem('${RESULT_KEY}',d);dispatchEvent(new Event('${NATIVE_PUSH_RESULT_EVENT}'))}};if(e.ports&&e.ports[0])e.ports[0].onmessage=function(m){h(m.data)};h(e.data)})}catch(e){}`;

/** Call once per page load: remembers that we run inside a push-capable app build. */
export const rememberNativePushCapability = () => {
  if (typeof window === 'undefined') return;
  const query = new URLSearchParams(window.location.search);
  if (query.get('push') === '1') storage.set(CAPABLE_KEY, '1');
  // The app reports Android's real setting on launch: turned off there means off here too.
  const os = query.get('notif');
  if (os === '0' || os === '1') storage.set(OS_KEY, os);
  if (os === '0') clearNativePushEnabled();
  for (const [param, key] of [['widget', WIDGET_KEY], ['widget_pin', WIDGET_PIN_KEY]] as const) {
    const v = query.get(param);
    if (v === '0' || v === '1') storage.set(key, v);
  }
  // newer app builds say how many widgets are on the home screen
  const count = query.get('widgets');
  if (count !== null && /^\d+$/.test(count)) storage.set(WIDGET_KEY, Number(count) > 0 ? '1' : '0');
  const app = /^android-app:\/\/([\w.]+)/.exec(document.referrer)?.[1];
  if (app?.startsWith('com.paziresh24.paziresh24')) storage.set(PACKAGE_KEY, app);
};

export const isNativePushCapable = () => typeof window !== 'undefined' && storage.get(CAPABLE_KEY) === '1';

export const isNativePushEnabled = () => typeof window !== 'undefined' && storage.get(ENABLED_KEY) === '1';

export const markNativePushEnabled = () => storage.set(ENABLED_KEY, '1');

/**
 * The app that opened THIS page is a build that answers p24push:// (it reported Android's setting on this launch).
 * localStorage alone is not enough: it outlives the app — after the new app is replaced by an older one, or in Chrome
 * itself — and a p24push link nobody answers sent the user to Google Play (2026-11-18, a doctor could not open the app).
 */
export const launchedByLinkingApp = () => {
  if (typeof window === 'undefined') return false;
  try {
    // The app's launch URL says notif=0|1; a page the app opens from a widget, a notification or a link has no such
    // query, but Chrome gives it the app as referrer (android-app://<package>/) — the inline script keeps it per tab.
    return (
      window.sessionStorage.getItem(LAUNCH_OS_KEY) === '1' ||
      /[?&]notif=[01](&|$)/.test(window.location.search) ||
      /^android-app:\/\/com\.paziresh24\.paziresh24/.test(document.referrer)
    );
  } catch {
    return false;
  }
};

/** The app said Android lets it show notifications (only new app builds say it). */
export const isOsNotificationsOn = () => typeof window !== 'undefined' && storage.get(OS_KEY) === '1';

const session = {
  get: (key: string) => {
    try {
      return window.sessionStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set: (key: string, value: string | null) => {
    try {
      if (value === null) window.sessionStorage.removeItem(key);
      else window.sessionStorage.setItem(key, value);
    } catch {
      // storage blocked: the silent link simply is not tried
    }
  },
};
/** A silent link is waiting for the app's answer: that answer is not shown to the user. */
export const isAutoLinkPending = () => typeof window !== 'undefined' && session.get(AUTO_KEY) === '1';
export const setAutoLinkPending = (on: boolean) => session.set(AUTO_KEY, on ? '1' : null);
/** Once per app session, so a phone that cannot be linked is not sent to the app over and over. */
const AUTO_TRIED_KEY = 'p24-native-push-auto-tried';
/**
 * localStorage: when this phone last tried a silent link. The session mark alone is not enough: when the app cannot
 * hand its answer back over the message channel it reopens the launch page in a NEW browser session, and that session
 * linked again — an endless page → app → page loop that kept the app from opening (2026-11-18, the owner's phone and a
 * doctor's Xiaomi). So a silent try happens at most once per AUTO_RETRY_MS on this phone; asking stays available.
 */
const AUTO_AT_KEY = 'p24-native-push-auto-at';
export const AUTO_RETRY_MS = 6 * 60 * 60 * 1000;
export const autoLinkTried = () => {
  if (typeof window === 'undefined') return false;
  if (session.get(AUTO_TRIED_KEY) === '1') return true;
  const at = Number(storage.get(AUTO_AT_KEY) ?? 0);
  return Date.now() - at < AUTO_RETRY_MS;
};
export const markAutoLinkTried = () => {
  session.set(AUTO_TRIED_KEY, '1');
  storage.set(AUTO_AT_KEY, String(Date.now()));
};

export const clearNativePushEnabled = () => {
  try {
    window.localStorage.removeItem(ENABLED_KEY);
  } catch {
    // storage blocked: nothing to clear
  }
};

/** `code`: one-time hand-off code for when the app can't answer over the message channel. */
export const nativePushEnableUrl = (returnPath: string, code?: string) => {
  const query = `enable?return=${encodeURIComponent(returnPath)}${code ? `&code=${code}` : ''}`;
  const pkg = storage.get(PACKAGE_KEY);
  // An explicit package avoids a chooser when both the store app and a dev build are installed.
  return pkg ? `intent://${query}#Intent;scheme=p24push;package=${pkg};${stayHereFallback()}end` : `p24push://${query}`;
};

/**
 * Where Chrome goes when the installed app does not answer the link: back to this page. Without it Chrome opens the
 * package's Google Play page, which looked like the app throwing the user into Play.
 */
const stayHereFallback = () => {
  try {
    return `S.browser_fallback_url=${encodeURIComponent(window.location.href.split('#')[0])};`;
  } catch {
    return '';
  }
};

/** Reads and removes the app's `#p24push=…` answer (stashed by the inline script); null when there is none. */
export const takeNativePushResult = (): { token: string; granted: boolean } | null => {
  if (typeof window === 'undefined') return null;
  let raw: string | null = null;
  try {
    raw = window.sessionStorage.getItem(RESULT_KEY);
    window.sessionStorage.removeItem(RESULT_KEY);
  } catch {
    /* storage blocked: fall back to the URL */
  }
  if (window.location.hash.startsWith('#p24push=')) {
    raw = raw ?? window.location.hash.slice(1);
    window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
  }
  if (!raw) return null;
  const params = new URLSearchParams(raw);
  return { token: params.get('p24push') ?? '', granted: params.get('granted') === '1' };
};

/** 128-bit random hex, the secret under which the app may hand the token over via the server. */
export const newHandoffCode = () =>
  Array.from(window.crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');

/** App builds from this version on open Android's notification settings via p24push://settings. */
export const NATIVE_PUSH_SETTINGS_MIN_VERSION_CODE = 9101;

export const canOpenNativePushSettings = () => {
  if (typeof window === 'undefined' || !isNativePushCapable()) return false;
  return Number(storage.get('app:version_code')) >= NATIVE_PUSH_SETTINGS_MIN_VERSION_CODE;
};

/** Android's notification settings for this app (sound, vibration, each category). */
export const nativePushSettingsUrl = () => {
  const pkg = storage.get(PACKAGE_KEY);
  return pkg ? `intent://settings#Intent;scheme=p24push;package=${pkg};${stayHereFallback()}end` : 'p24push://settings';
};

/** Web → app command (push/AppCommandActivity): p24push://do/<command>?<query>, through the linking app's package when known. */
export const nativeAppCommandUrl = (command: string, params: Record<string, string | number | boolean | undefined> = {}) => {
  const query = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined) query.set(k, String(v));
  const q = query.toString();
  const path = `do/${command}${q ? `?${q}` : ''}`;
  const pkg = storage.get(PACKAGE_KEY);
  return pkg ? `intent://${path}#Intent;scheme=p24push;package=${pkg};${stayHereFallback()}end` : `p24push://${path}`;
};

/**
 * Home-screen widgets, as the app that opened this page reported them on launch (only app builds with widgets say it).
 * canPin: this app can ask the launcher to add one (p24push://do/widget); placed: one is on the home screen already.
 */
export const appWidgetStatus = () => {
  const inApp = launchedByLinkingApp();
  return {
    canPin: inApp && storage.get(WIDGET_PIN_KEY) === '1',
    placed: storage.get(WIDGET_KEY) === '1',
  };
};

/**
 * Something a home-screen widget shows changed here (e.g. online visit on/off): ask the app to redraw its widgets now.
 * Only inside an app build that answers p24push links (elsewhere such a link would open Google Play); an app that does
 * not know «widget-refresh» ignores it, and its widgets catch up on their own next refresh.
 */
export const notifyWidgetsChanged = () => {
  if (!launchedByLinkingApp() || !appWidgetStatus().placed) return;
  try {
    window.location.href = nativeAppCommandUrl('widget-refresh');
  } catch {
    // the widget refreshes on its own later
  }
};
