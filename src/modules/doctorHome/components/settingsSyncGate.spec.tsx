import { act, render } from '@testing-library/react';
import { DOCTOR_DEVICE_CACHE_EVENT, DOCTOR_DEVICE_CACHE_KEY } from '@/common/utils/doctorDeviceCache';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { hasPendingSettingsSync } from '../utils/settingsSyncPending';
import { SettingsSyncGate, shouldRunSettingsSync } from './settingsSyncGate';

jest.mock('next/config', () => () => ({ publicRuntimeConfig: {}, serverRuntimeConfig: {} }));

// The runner itself (queues + every settings API) is replaced by a marker: these tests are about when it mounts.
jest.mock('next/dynamic', () => () => {
  const Runner = () => <i data-testid="settings-sync-runner" />;
  return Runner;
});

const setLogin = (isLogin: boolean) => act(() => useUserInfoStore.setState({ isLogin }));

beforeEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute('data-doctor-device');
  useUserInfoStore.setState({ isLogin: false });
});

describe('shouldRunSettingsSync', () => {
  it('guest with nothing waiting: no', () => {
    expect(shouldRunSettingsSync({ isLogin: false, doctorDevice: false, pending: false })).toBe(false);
  });
  it('signed-in patient (or doctor / secretary): yes, as before', () => {
    expect(shouldRunSettingsSync({ isLogin: true, doctorDevice: false, pending: false })).toBe(true);
  });
  it("doctor's device before sign-in is confirmed: yes", () => {
    expect(shouldRunSettingsSync({ isLogin: false, doctorDevice: true, pending: false })).toBe(true);
  });
  it('guest with a change left behind: yes, it is sent / dropped as before', () => {
    expect(shouldRunSettingsSync({ isLogin: false, doctorDevice: false, pending: true })).toBe(true);
  });
});

describe('hasPendingSettingsSync', () => {
  it('empty device: false', () => expect(hasPendingSettingsSync()).toBe(false));
  it('empty settings queue: false', () => {
    localStorage.setItem('p24-settings-sync', '[]');
    expect(hasPendingSettingsSync()).toBe(false);
  });
  it('a queued settings change: true', () => {
    localStorage.setItem('p24-settings-sync', JSON.stringify([{ id: '1', type: 'x', payload: {}, attempts: 0 }]));
    expect(hasPendingSettingsSync()).toBe(true);
  });
  it('unreadable settings queue: true (the queue decides)', () => {
    localStorage.setItem('p24-settings-sync', '{oops');
    expect(hasPendingSettingsSync()).toBe(true);
  });
  it('SMS choices waiting: true', () => {
    localStorage.setItem('p24-sms-wanted', JSON.stringify({ userId: 1, wants: { 'a:b': { on: true, failures: 0 } } }));
    expect(hasPendingSettingsSync()).toBe(true);
  });
  it('old SMS outbox still there: true (smsSync removes it when it loads)', () => {
    localStorage.setItem('p24-sms-outbox', '[]');
    expect(hasPendingSettingsSync()).toBe(true);
  });
});

describe('SettingsSyncGate', () => {
  it('guest: the runner never mounts', () => {
    const { queryByTestId } = render(<SettingsSyncGate />);
    expect(queryByTestId('settings-sync-runner')).toBeNull();
  });

  it('patient signs in: mounts, and stays mounted after logout (the runner was never unmounted before)', () => {
    const { queryByTestId } = render(<SettingsSyncGate />);
    expect(queryByTestId('settings-sync-runner')).toBeNull();
    setLogin(true);
    expect(queryByTestId('settings-sync-runner')).not.toBeNull();
    setLogin(false);
    expect(queryByTestId('settings-sync-runner')).not.toBeNull();
  });

  it("doctor's device (cached): mounts right after hydration, without waiting for sign-in", () => {
    localStorage.setItem(DOCTOR_DEVICE_CACHE_KEY, '1');
    const { queryByTestId } = render(<SettingsSyncGate />);
    expect(queryByTestId('settings-sync-runner')).not.toBeNull();
  });

  it('doctor device marked later (same tab): mounts', () => {
    const { queryByTestId } = render(<SettingsSyncGate />);
    expect(queryByTestId('settings-sync-runner')).toBeNull();
    act(() => {
      localStorage.setItem(DOCTOR_DEVICE_CACHE_KEY, '1');
      window.dispatchEvent(new Event(DOCTOR_DEVICE_CACHE_EVENT));
    });
    expect(queryByTestId('settings-sync-runner')).not.toBeNull();
  });

  it('guest with a queued change: mounts so it is finished as before', () => {
    localStorage.setItem('p24-settings-sync', JSON.stringify([{ id: '1', type: 'x', payload: {}, attempts: 0 }]));
    const { queryByTestId } = render(<SettingsSyncGate />);
    expect(queryByTestId('settings-sync-runner')).not.toBeNull();
  });
});
