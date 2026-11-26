/**
 * The user lookup the filter rollout uses on the search page (`whoIs`, `meGet`; hooks/filterRolloutServer.ts). The search
 * card itself no longer asks it (full rollout 2026-11-24). These cases kept from the card's own tests of the same lookup.
 */
import { ME_WAIT_MS, __resetMeBreaker, isAppWebViewUserAgent, whoIs, type MeUser } from './gbArm';

const PHONE = 'Mozilla/5.0 (Linux; Android 13; SM-A515F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Mobile Safari/537.36';
const ANDROID_APP = 'Mozilla/5.0 (Linux; Android 13; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120 Mobile Safari/537.36';
const patient: MeUser = { id: 123456, provider: { job_title: null, centers: [] } };
const doctor: MeUser = { id: 9, provider: { job_title: 'doctor', centers: [{ id: 1 }] } } as MeUser;
const meOf = (user: MeUser | null) => jest.fn(async () => user);

beforeEach(() => __resetMeBreaker());

describe('whoIs: who this login cookie is', () => {
  it('a patient and a doctor, as the site reads them', async () => {
    expect((await whoIs('tok-p', meOf(patient), ME_WAIT_MS)).user).toEqual({ id: '123456', doctor: false });
    expect((await whoIs('tok-d', meOf(doctor), ME_WAIT_MS)).user?.doctor).toBe(true);
  });

  it('no user (expired token), no id: null; an error or a slow answer: unknown, within the wait', async () => {
    expect((await whoIs('t1', meOf(null), ME_WAIT_MS)).user).toBeNull();
    expect((await whoIs('t2', meOf({ provider: {} } as MeUser), ME_WAIT_MS)).user).toBeNull();
    expect((await whoIs('t3', jest.fn(async () => Promise.reject(new Error('500'))), ME_WAIT_MS)).user).toBeUndefined();
    jest.useFakeTimers();
    try {
      const pending = whoIs('t4', jest.fn(() => new Promise<MeUser>(() => undefined)), ME_WAIT_MS);
      jest.advanceTimersByTime(ME_WAIT_MS);
      expect((await pending).user).toBeUndefined();
    } finally {
      jest.useRealTimers();
    }
  });

  it('a sick user service is left alone for a minute after 10 failures in a row', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const bad = jest.fn(async () => Promise.reject(new Error('503')));
    for (let i = 0; i < 10; i++) await whoIs(`bad-${i}`, bad, ME_WAIT_MS);
    expect(bad).toHaveBeenCalledTimes(10);
    const good = meOf(patient);
    expect((await whoIs('fresh', good, ME_WAIT_MS)).user).toBeUndefined();
    expect(good).not.toHaveBeenCalled();
  });

  it('the same login is answered from memory the second time, even if the lookup would now fail', async () => {
    expect((await whoIs('tok-1', meOf(patient), ME_WAIT_MS)).user?.id).toBe('123456');
    const failing = jest.fn(async () => Promise.reject(new Error('timeout')));
    const second = await whoIs('tok-1', failing, ME_WAIT_MS);
    expect(second.user?.id).toBe('123456');
    expect(second.ms).toBe(0);
    expect(failing).not.toHaveBeenCalled();
  });

  it('an expired login (401 → no user) is «not logged in», never a failure: it does not open the breaker', async () => {
    for (let i = 0; i < 20; i++) expect((await whoIs(`expired-${i}`, meOf(null), ME_WAIT_MS)).user).toBeNull();
    const good = meOf(patient);
    expect((await whoIs('fresh', good, ME_WAIT_MS)).user?.id).toBe('123456');
    expect(good).toHaveBeenCalledTimes(1);
  });

  it('two asks for the same cookie at once share one request', async () => {
    const me = meOf(patient);
    await Promise.all([whoIs('same', me, ME_WAIT_MS), whoIs('same', me, ME_WAIT_MS)]);
    expect(me).toHaveBeenCalledTimes(1);
  });
});

describe('isAppWebViewUserAgent', () => {
  it('the Android app web view is the app, Chrome on a phone is not', () => {
    expect(isAppWebViewUserAgent(ANDROID_APP)).toBe(true);
    expect(isAppWebViewUserAgent(PHONE)).toBe(false);
  });
});
