import {
  isNativePushCapable,
  nativePushEnableUrl,
  rememberNativePushCapability,
  takeNativePushResult,
} from './nativePush';

describe('native push bridge', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.history.replaceState(null, '', '/apphome/');
  });

  it('remembers capability only for app builds opened with ?push=1', () => {
    rememberNativePushCapability();
    expect(isNativePushCapable()).toBe(false);
    window.history.replaceState(null, '', '/apphome/?application=true&push=1');
    rememberNativePushCapability();
    expect(isNativePushCapable()).toBe(true);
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
