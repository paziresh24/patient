/**
 * The phone's token the app hands a widget page it opens outside the site's login (test builds: a dev origin).
 * It comes in the URL fragment (never sent to a server, never in history): read once, then the fragment is removed
 * and the token kept for this tab only.
 */
const KEY = 'p24-widget-device';

export const widgetDeviceToken = (): string | null => {
  if (typeof window === 'undefined') return null;
  try {
    const m = /(?:^#|&)device=([^&]+)/.exec(window.location.hash);
    if (m) {
      window.sessionStorage.setItem(KEY, decodeURIComponent(m[1]));
      window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
    }
    return window.sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
};
