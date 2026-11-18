import { renderHook } from '@testing-library/react';
import { useNativePushAutoLink } from './useNativePushAutoLink';
import { NATIVE_PUSH_RESULT_EVENT, isNativePushEnabled } from '../utils/nativePush';

const mockRegister = jest.fn((_token: string) => Promise.resolve());
let mockPrefs: { android_device?: boolean } = {};
jest.mock('@/common/apis/services/notifications/inbox', () => ({
  registerAndroidDevice: (t: string) => mockRegister(t),
  getNotificationPreferences: () => Promise.resolve(mockPrefs),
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
  localStorage.setItem('p24-native-push-capable', '1');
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
