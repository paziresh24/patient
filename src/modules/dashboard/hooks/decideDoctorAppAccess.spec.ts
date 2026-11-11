import { decideDoctorAppAccess } from './decideDoctorAppAccess';

const base = {
  userId: '18815784',
  pending: false,
  doctorProfilePending: false,
  isDoctor: false,
  secretaryReady: true,
  isSecretary: false,
};

describe('decideDoctorAppAccess', () => {
  it('denies a plain patient once identity and secretary session are settled', () => {
    expect(decideDoctorAppAccess(base)).toBe('deny');
  });
  it('allows a doctor', () => {
    expect(decideDoctorAppAccess({ ...base, isDoctor: true })).toBe('allow');
  });
  it('allows a secretary', () => {
    expect(decideDoctorAppAccess({ ...base, isSecretary: true })).toBe('allow');
  });
  it('waits (never denies) while user info is pending', () => {
    expect(decideDoctorAppAccess({ ...base, pending: true })).toBe('wait');
  });
  it('waits while doctor centers are still syncing, so a doctor on a fresh device is not bounced', () => {
    expect(decideDoctorAppAccess({ ...base, doctorProfilePending: true })).toBe('wait');
  });
  it('waits for the secretary session before denying', () => {
    expect(decideDoctorAppAccess({ ...base, secretaryReady: false })).toBe('wait');
  });
  it('lets an anonymous visitor through to the layout login redirect', () => {
    expect(decideDoctorAppAccess({ ...base, userId: undefined })).toBe('allow');
  });
});
