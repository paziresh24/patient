import { renderHook } from '@testing-library/react';
import { useNativePushAutoLink } from './useNativePushAutoLink';
import { NATIVE_PUSH_RESULT_EVENT, isNativePushEnabled } from '../utils/nativePush';

const mockRegister = jest.fn((_token: string) => Promise.resolve());
let mockPrefs: { android_device?: boolean } = {};
let mockLinked: string | null = null;
jest.mock('@/common/apis/services/notifications/inbox', () => ({
  registerAndroidDevice: (t: string) => mockRegister(t),
  getNotificationPreferences: () => Promise.resolve(mockPrefs),
  linkedPhoneId: () => mockLinked,
}));

const hrefs: string[] = [];
beforeAll(() => {
  // jsdom cannot navigate to p24push:// — record where the hook sends the page instead
  Object.defineProperty(window, 'location', {
    configurable: true,
    value: {
      pathname: '/_/chats/',
      search: '',
      hash: '',
      set href(v: string) {
        hrefs.push(v);
      },
      get href() {
        return 'https://www.paziresh24.com/_/chats/';
      },
    },
  });
});

const flush = () => new Promise(r => setTimeout(r, 0));

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  hrefs.length = 0;
  mockRegister.mockClear();
  mockPrefs = {};
  mockLinked = null;
  localStorage.setItem('p24-native-push-capable', '1');
  // this launch came from a new app build (it reported Android's setting)
  sessionStorage.setItem('p24-os-notifications-launch', '1');
});

test('Android allows notifications and the phone is not linked: linked silently, no question', async () => {
  localStorage.setItem('p24-os-notifications', '1');
  renderHook(() => useNativePushAutoLink(true));
  expect(hrefs).toEqual(['p24push://enable?return=%2F_%2Fchats%2F']);
  sessionStorage.setItem('p24-native-push-result', 'p24push=tok&granted=1');
  window.dispatchEvent(new Event(NATIVE_PUSH_RESULT_EVENT));
  await flush();
  expect(mockRegister).toHaveBeenCalledWith('tok');
  expect(isNativePushEnabled()).toBe(true);
});

test('Android has notifications off, or an old app that does not say: nothing automatic', () => {
  localStorage.setItem('p24-os-notifications', '0');
  renderHook(() => useNativePushAutoLink(true));
  localStorage.removeItem('p24-os-notifications');
  renderHook(() => useNativePushAutoLink(true));
  expect(hrefs).toEqual([]);
});

test('not logged in: nothing', () => {
  localStorage.setItem('p24-os-notifications', '1');
  renderHook(() => useNativePushAutoLink(false));
  expect(hrefs).toEqual([]);
});

test('once per app session', () => {
  localStorage.setItem('p24-os-notifications', '1');
  renderHook(() => useNativePushAutoLink(true));
  renderHook(() => useNativePushAutoLink(true));
  expect(hrefs).toHaveLength(1);
});

test('«on» here but the server lost the phone: linked again', async () => {
  localStorage.setItem('p24-os-notifications', '1');
  localStorage.setItem('p24-native-push-enabled', '1');
  mockPrefs = { android_device: false };
  renderHook(() => useNativePushAutoLink(true));
  await flush();
  expect(hrefs).toHaveLength(1);
});

test('linked and the page knows the phone: nothing to do', async () => {
  localStorage.setItem('p24-os-notifications', '1');
  localStorage.setItem('p24-native-push-enabled', '1');
  mockLinked = '11111111-1111-1111-1111-111111111111';
  mockPrefs = { android_device: true };
  renderHook(() => useNativePushAutoLink(true));
  await flush();
  expect(hrefs).toEqual([]);
});

test('linked before the page kept the phone id (logout could not unlink it): linked again silently', async () => {
  localStorage.setItem('p24-os-notifications', '1');
  localStorage.setItem('p24-native-push-enabled', '1');
  mockPrefs = { android_device: true };
  renderHook(() => useNativePushAutoLink(true));
  await flush();
  expect(hrefs).toHaveLength(1);
});

test('localStorage remembers an older install (or this is Chrome): never sent to the app, so never to Google Play', async () => {
  localStorage.setItem('p24-os-notifications', '1');
  sessionStorage.removeItem('p24-os-notifications-launch');
  renderHook(() => useNativePushAutoLink(true));
  await flush();
  expect(hrefs).toEqual([]);
});

test('with a known package the link comes back to this page when the app does not answer (no Google Play)', async () => {
  localStorage.setItem('p24-os-notifications', '1');
  localStorage.setItem('p24-app-package', 'com.paziresh24.paziresh24');
  renderHook(() => useNativePushAutoLink(true));
  expect(hrefs[0]).toBe(
    'intent://enable?return=%2F_%2Fchats%2F#Intent;scheme=p24push;package=com.paziresh24.paziresh24;S.browser_fallback_url=https%3A%2F%2Fwww.paziresh24.com%2F_%2Fchats%2F;end',
  );
});

test('a new browser session right after a try (the app reopening the page) does not link again: no page/app loop', () => {
  localStorage.setItem('p24-os-notifications', '1');
  renderHook(() => useNativePushAutoLink(true));
  expect(hrefs).toHaveLength(1);
  sessionStorage.clear(); // the app reopened the launch page in a new session
  sessionStorage.setItem('p24-os-notifications-launch', '1');
  renderHook(() => useNativePushAutoLink(true));
  expect(hrefs).toHaveLength(1);
});

test('an app that answers over the live channel: asked for the token there, never sent to the app', async () => {
  localStorage.setItem('p24-os-notifications', '1');
  sessionStorage.setItem('p24-bridge-2', '1');
  const posted: string[] = [];
  const port = { postMessage: (m: string) => posted.push(m) };
  (window as any).__p24bridge = { port, hello: { p24bridge: 1, hello: true, methods: ['pushToken'] } };
  renderHook(() => useNativePushAutoLink(true));
  await flush();
  expect(hrefs).toEqual([]);
  const req = JSON.parse(posted[0]);
  expect(req.method).toBe('pushToken');
  window.dispatchEvent(new CustomEvent('p24bridge', { detail: { p24bridge: 1, id: req.id, ok: true, result: { granted: true, token: 'tok' } } }));
  await flush();
  await flush();
  expect(mockRegister).toHaveBeenCalledWith('tok');
  expect(isNativePushEnabled()).toBe(true);
  delete (window as any).__p24bridge;
});
