jest.mock('@/common/growthbook/client', () => ({
  growthbook: {
    setAttributes: jest.fn(),
    getAttributes: jest.fn(() => ({})),
    refreshFeatures: jest.fn(),
  },
}));

jest.mock('cookies-next', () => ({ removeCookies: jest.fn() }));
jest.mock('@/common/apis/client', () => ({ clinicClient: {} }));
jest.mock('@/modules/doctorHome/store/clearDoctorHomeViewSelection', () => ({
  clearDoctorHomeViewSelection: jest.fn(),
}));
jest.mock('@/modules/doctorHome/utils/doctorHomeQueryPersist', () => ({
  clearDoctorHomePersistedCache: jest.fn(),
}));
jest.mock('@/modules/doctorHome/utils/doctorHomeLauncherFlag', () => ({
  clearPersistedLauncherFlag: jest.fn(),
}));
jest.mock('@/modules/doctorHome/utils/doctorHomeShell', () => ({
  clearDoctorHomeShell: jest.fn(),
}));

import { useUserInfoStore } from './userInfo';

describe('setUserInfo user-switch boundary', () => {
  afterEach(() => useUserInfoStore.setState({ info: {}, isLogin: false }));

  it('keeps a doctor sticky across same-user patches (existing protection intact)', () => {
    useUserInfoStore.setState({
      info: { id: '1', is_doctor: true, provider: { job_title: 'doctor', centers: [] } },
    });
    useUserInfoStore.getState().setUserInfo({ id: '1', name: 'doc', is_doctor: null } as never);
    expect(useUserInfoStore.getState().info.is_doctor).toBe(true);
    expect(useUserInfoStore.getState().info.provider?.job_title).toBe('doctor');
  });

  it('does not carry doctor identity to a different user (account switch without logout)', () => {
    useUserInfoStore.setState({
      info: {
        id: '1',
        name: 'doc',
        is_doctor: true,
        provider: { job_title: 'doctor', centers: [{ id: 'c1' }] },
      },
    });
    useUserInfoStore.getState().setUserInfo({ id: '2', name: 'patient', is_doctor: null } as never);
    expect(useUserInfoStore.getState().info.is_doctor).toBe(false);
    expect(useUserInfoStore.getState().info.provider?.job_title).toBeNull();
    expect(useUserInfoStore.getState().info.provider?.centers).toBeUndefined();
  });

  it('warm switch to a patient clears the stale device flag immediately', () => {
    const setItemSpy = jest.fn();
    const removeSpy = jest.fn();
    const orig = window.localStorage;
    const fake = { getItem: jest.fn(() => '1'), setItem: setItemSpy, removeItem: removeSpy, clear: jest.fn() };
    Object.defineProperty(window, 'localStorage', { value: fake, configurable: true });
    try {
      useUserInfoStore.setState({
        info: { id: '1', is_doctor: true, provider: { job_title: 'doctor', centers: [{ id: 'c1' }] } },
      });
      useUserInfoStore.getState().setUserInfo({ id: '2', name: 'patient', is_doctor: null } as never);
      expect(removeSpy).toHaveBeenCalledWith('doctor-home-device');
    } finally {
      Object.defineProperty(window, 'localStorage', { value: orig, configurable: true });
    }
  });

  it('a switched-to doctor is promoted from their own data', () => {
    useUserInfoStore.setState({
      info: { id: '1', name: 'patient', is_doctor: false, provider: { job_title: null } },
    });
    useUserInfoStore
      .getState()
      .setUserInfo({ id: '2', name: 'doc', is_doctor: true, provider: { job_title: 'doctor', centers: [{ id: 'c2' }] } });
    expect(useUserInfoStore.getState().info.is_doctor).toBe(true);
  });
});
