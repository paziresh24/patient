import { CENTERS_USER_NOT_FOUND } from '@/common/apis/services/doctor/centersByUserId';
import { shouldClearStaleDoctorDevice } from './doctorDeviceCache';

jest.mock('next/config', () => () => ({ publicRuntimeConfig: {}, serverRuntimeConfig: {} }));
jest.mock('@/common/apis/client', () => ({
  drProfileClient: { get: jest.fn() },
  apiGatewayClient: { get: jest.fn() },
  httpAgent: {},
  httpsAgent: {},
}));

describe('shouldClearStaleDoctorDevice', () => {
  const patient = { is_doctor: false, provider: { job_title: null } };

  it('clears when centers is known-empty (existing behavior, kept)', () => {
    expect(shouldClearStaleDoctorDevice([], patient)).toBe(true);
  });

  it('clears on definitive no-doctor-record from drprofile (stale مراجعین-من flag bug)', () => {
    expect(shouldClearStaleDoctorDevice(CENTERS_USER_NOT_FOUND, patient)).toBe(true);
  });

  it('never clears on unknown result (network/5xx → null) — a real doctor must not be demoted by a flaky network', () => {
    expect(shouldClearStaleDoctorDevice(null, patient)).toBe(false);
  });

  it('keeps sticky doctors regardless of centers result', () => {
    expect(shouldClearStaleDoctorDevice(null, { is_doctor: true })).toBe(false);
    expect(shouldClearStaleDoctorDevice(CENTERS_USER_NOT_FOUND, { provider: { job_title: 'doctor' } })).toBe(false);
    expect(shouldClearStaleDoctorDevice([{ id: 'c1' }], patient)).toBe(false);
  });
});
