jest.mock('@/common/utils/newAppShell', () => ({ isNewAppShell: jest.fn(() => false) }));

import { isNewAppShell } from '@/common/utils/newAppShell';
import { clearPendingWait, peekPendingWait, savePendingWait, waitPlatform, type WaitDoctor } from './pending';

const doctor: WaitDoctor = {
  slug: 'دکتر-سهیل-فاتح',
  name: 'سهیل فاتح',
  similar: [{ route: 'tehran/dermatology', query: { ref: 'profile_substitute_doctor' } }],
};

describe('doctor wait left on the phone for the app', () => {
  beforeEach(() => window.localStorage.clear());

  it('keeps the doctor until the app reads it, and forgets it after a week', () => {
    const now = Date.UTC(2026, 10, 22);
    savePendingWait(doctor, now);
    expect(peekPendingWait(now + 6 * 86_400_000)).toEqual(doctor);
    expect(peekPendingWait(now + 8 * 86_400_000)).toBeNull();
    // a stale one is removed, not kept for the next look
    expect(window.localStorage.getItem('p24-doctor-wait-pending')).toBeNull();
  });

  it('clears after the app used it and ignores broken values', () => {
    savePendingWait(doctor);
    clearPendingWait();
    expect(peekPendingWait()).toBeNull();
    window.localStorage.setItem('p24-doctor-wait-pending', '{bad');
    expect(peekPendingWait()).toBeNull();
  });
});

describe('where the visitor is', () => {
  const android = 'Mozilla/5.0 (Linux; Android 13; SM-A536E) AppleWebKit/537.36 Chrome/142.0 Mobile Safari/537.36';
  it('tells the app, Android browsers, iPhones and computers apart', () => {
    (isNewAppShell as jest.Mock).mockReturnValueOnce(true);
    expect(waitPlatform(android)).toBe('app');
    // an older build of our app (no native push) is not mistaken for a browser to invite to install…
    const referrer = jest.spyOn(document, 'referrer', 'get');
    referrer.mockReturnValue('android-app://com.paziresh24.paziresh24/');
    expect(waitPlatform(android)).toBe('old-app');
    // …but Chrome opened from another app (Google, Gmail) is a normal browser
    referrer.mockReturnValue('android-app://com.google.android.googlequicksearchbox/');
    expect(waitPlatform(android)).toBe('android');
    referrer.mockRestore();
    expect(waitPlatform(android)).toBe('android');
    expect(waitPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1')).toBe('ios');
    expect(waitPlatform('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/142.0 Safari/537.36')).toBe('desktop');
  });
});

describe('pilot profiles', () => {
  it('shows the button only on the pilot profiles while the list is not empty', () => {
    const { doctorWaitOpenFor, DOCTOR_WAIT_PILOT_SLUGS } = jest.requireActual('./pending');
    expect(DOCTOR_WAIT_PILOT_SLUGS).toEqual(['دکتر-امیرحسین-بیگی']);
    expect(doctorWaitOpenFor('دکتر-امیرحسین-بیگی')).toBe(true);
    expect(doctorWaitOpenFor('دکتر-سهیل-فاتح')).toBe(false);
  });
});
