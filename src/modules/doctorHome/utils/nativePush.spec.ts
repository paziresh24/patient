import {
  isNativePushCapable,
  isNativePushEnabled,
  markNativePushEnabled,
  nativePushEnableUrl,
  rememberNativePushCapability,
  takeNativePushResult,
} from './nativePush';

describe('native push bridge', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    window.history.replaceState(null, '', '/apphome/');
  });

  it('remembers capability only for app builds opened with ?push=1', () => {
    rememberNativePushCapability();
    expect(isNativePushCapable()).toBe(false);
    window.history.replaceState(null, '', '/apphome/?application=true&push=1');
    rememberNativePushCapability();
    expect(isNativePushCapable()).toBe(true);
  });

  it('drops the «on» flag when the app reports Android notifications turned off', () => {
    markNativePushEnabled();
    window.history.replaceState(null, '', '/apphome/?application=true&push=1&notif=1');
    rememberNativePushCapability();
    expect(isNativePushEnabled()).toBe(true);
    window.history.replaceState(null, '', '/apphome/?application=true&push=1&notif=0');
    rememberNativePushCapability();
    expect(isNativePushEnabled()).toBe(false);
  });

  it('builds the app link with the return path', () => {
    expect(nativePushEnableUrl('/apphome/')).toBe('p24push://enable?return=%2Fapphome%2F');
  });

  it('reads the app answer once and strips it from the URL', () => {
    window.history.replaceState(null, '', '/apphome/?x=1#p24push=abc%3A1&granted=1');
    expect(takeNativePushResult()).toEqual({ token: 'abc:1', granted: true });
    expect(window.location.hash).toBe('');
    expect(window.location.search).toBe('?x=1');
    expect(takeNativePushResult()).toBeNull();
  });
});

describe('inline capture before the doctor-home redirect', () => {
  it('stores the marker and the app package from the launch page', () => {
    window.localStorage.clear();
    window.history.replaceState(null, '', '/apphome/?application=true&push=1');
    Object.defineProperty(document, 'referrer', { value: 'android-app://com.paziresh24.paziresh24/', configurable: true });
    // eslint-disable-next-line no-new-func
    new Function(require('./nativePush').NATIVE_PUSH_INLINE_SCRIPT)();
    expect(isNativePushCapable()).toBe(true);
    expect(nativePushEnableUrl('/_/')).toBe(
      'intent://enable?return=%2F_%2F#Intent;scheme=p24push;package=com.paziresh24.paziresh24;S.browser_fallback_url=http%3A%2F%2Flocalhost%2Fapphome%2F%3Fapplication%3Dtrue%26push%3D1;end',
    );
  });

  it('moves the app answer out of the URL before the redirect drops it', () => {
    window.history.replaceState(null, '', '/apphome/?application=true&push=1#p24push=abc%3A1&granted=1');
    // eslint-disable-next-line no-new-func
    new Function(require('./nativePush').NATIVE_PUSH_INLINE_SCRIPT)();
    expect(window.location.hash).toBe('');
    expect(window.location.search).toBe('?application=true&push=1');
    window.history.replaceState(null, '', '/_/');
    expect(takeNativePushResult()).toEqual({ token: 'abc:1', granted: true });
    expect(takeNativePushResult()).toBeNull();
  });

  it('drops the «on» flag on the launch page when Android notifications are off', () => {
    window.localStorage.clear();
    markNativePushEnabled();
    window.history.replaceState(null, '', '/apphome/?application=true&push=1&notif=0');
    // eslint-disable-next-line no-new-func
    new Function(require('./nativePush').NATIVE_PUSH_INLINE_SCRIPT)();
    expect(isNativePushEnabled()).toBe(false);
  });
});
