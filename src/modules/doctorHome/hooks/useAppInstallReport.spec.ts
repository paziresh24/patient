import { renderHook } from '@testing-library/react';
import { NEW_APP_SHELL_ATTR } from '@/common/utils/newAppShell';
import { useAppInstallReport } from './useAppInstallReport';

const mockReport = jest.fn((_r: unknown) => Promise.resolve());
jest.mock('@/common/apis/services/notifications/inbox', () => ({
  reportAppInstall: (r: unknown) => mockReport(r),
}));

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  mockReport.mockClear();
  document.documentElement.setAttribute(NEW_APP_SHELL_ATTR, '');
});

test('inside the app: reports version and Android notification setting once per session', () => {
  localStorage.setItem('app:version_code', '9101');
  localStorage.setItem('app:version_name', '5.0.0-beta');
  localStorage.setItem('p24-os-notifications', '0');
  renderHook(() => useAppInstallReport(true));
  renderHook(() => useAppInstallReport(true));
  expect(mockReport).toHaveBeenCalledTimes(1);
  expect(mockReport).toHaveBeenCalledWith({ platform: 'android', version_code: 9101, version_name: '5.0.0-beta', os_notifications: false });
});

test('unknown fields are left out', () => {
  renderHook(() => useAppInstallReport(true));
  expect(mockReport).toHaveBeenCalledWith({ platform: 'android' });
});

test('not in the app, or not logged in: nothing is sent', () => {
  renderHook(() => useAppInstallReport(false));
  document.documentElement.removeAttribute(NEW_APP_SHELL_ATTR);
  renderHook(() => useAppInstallReport(true));
  expect(mockReport).not.toHaveBeenCalled();
});
