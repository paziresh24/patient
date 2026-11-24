/** The hand-over rules (handOver.tsx / handOverAtBoot.ts) with a mocked session. */
import { act, render } from '@testing-library/react';

jest.mock('next/config', () => () => ({ publicRuntimeConfig: {}, serverRuntimeConfig: {} }));
const requestFullPage = jest.fn();
jest.mock('@/common/components/layouts/leanPage', () => ({ requestFullPage: () => requestFullPage() }));
const flags = { swap: false, launcher: false, redirect: false };
jest.mock('@/modules/doctorHome/hooks/useDoctorViewSwapActive', () => ({ useDoctorViewSwapActive: () => flags.swap }));
jest.mock('@/modules/doctorHome/hooks/useNewDoctorLauncher', () => ({ useIsNewDoctorLauncherLoading: () => flags.launcher }));
jest.mock('@/common/hooks/useDoctorHomeRedirectLoading', () => ({ useDoctorHomeRedirectLoading: () => flags.redirect }));
jest.mock('@/common/growthbook/client', () => ({
  isEnabledGrowthbook: false,
  growthbook: { setAttributes: jest.fn(), getAttributes: () => ({}), refreshFeatures: jest.fn() },
}));

import { NEW_APP_SHELL_ATTR } from '@/common/utils/newAppShell';
import { DOCTOR_DEVICE_DOM_ATTR } from '@/common/utils/doctorDeviceCache';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { HandOverWatcher } from '../handOver';
import { handOverAtBoot, shouldHandOverAtBoot } from '../handOverAtBoot';

beforeEach(() => {
  window.matchMedia = ((query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} })) as any;
  requestFullPage.mockClear();
  Object.assign(flags, { swap: false, launcher: false, redirect: false });
  useUserInfoStore.setState({ isLogin: false, info: {}, pending: true });
  document.documentElement.removeAttribute('data-doctor-device');
  document.documentElement.removeAttribute('data-floating-bottom-nav');
});

describe('hand-over at boot', () => {
  it('uses the same <html> attributes the inline scripts set', () => {
    expect(DOCTOR_DEVICE_DOM_ATTR).toBe('data-doctor-device');
    expect(NEW_APP_SHELL_ATTR).toBe('data-floating-bottom-nav');
  });
  it('keeps a plain browser visit lean', () => {
    expect(shouldHandOverAtBoot()).toBe(false);
    expect(handOverAtBoot()).toBe(false);
    expect(requestFullPage).not.toHaveBeenCalled();
  });
  it('hands a doctor device and the new app shell over', () => {
    document.documentElement.setAttribute('data-doctor-device', '1');
    expect(handOverAtBoot()).toBe(true);
    document.documentElement.removeAttribute('data-doctor-device');
    document.documentElement.setAttribute('data-floating-bottom-nav', '');
    expect(handOverAtBoot()).toBe(true);
    expect(requestFullPage).toHaveBeenCalledTimes(2);
  });
});

describe('hand-over once the session is known (getMe mocked through the store)', () => {
  it('anonymous and signed-in patients stay lean', () => {
    render(<HandOverWatcher />);
    act(() => useUserInfoStore.setState({ pending: false, isLogin: false, info: {} }));
    act(() => useUserInfoStore.setState({ pending: false, isLogin: true, info: { id: '7', name: 'علی' } }));
    expect(requestFullPage).not.toHaveBeenCalled();
  });
  it('a signed-in doctor hands over', () => {
    render(<HandOverWatcher />);
    act(() => useUserInfoStore.setState({ pending: false, isLogin: true, info: { id: '8', is_doctor: true } }));
    expect(requestFullPage).toHaveBeenCalled();
  });
  it("whenever today's home would draw the doctor switcher or the redirect loading", () => {
    for (const key of ['swap', 'launcher', 'redirect'] as const) {
      requestFullPage.mockClear();
      Object.assign(flags, { swap: false, launcher: false, redirect: false, [key]: true });
      const { unmount } = render(<HandOverWatcher />);
      expect(requestFullPage).toHaveBeenCalled();
      unmount();
    }
  });
});
