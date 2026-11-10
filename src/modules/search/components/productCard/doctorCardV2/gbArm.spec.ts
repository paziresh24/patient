import { GrowthBook } from '@growthbook/growthbook-react';
import { CARD_ROLLOUT_FEATURE, ME_WAIT_MS, __resetMeBreaker, gbCardArm, isAppWebViewUserAgent, type MeUser } from './gbArm';

const PHONE = 'Mozilla/5.0 (Linux; Android 13; SM-A515F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Mobile Safari/537.36';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const DESKTOP = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36';
const IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15';
const ANDROID_TABLET = 'Mozilla/5.0 (Linux; Android 13; SM-X700) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36';
const ANDROID_APP = 'Mozilla/5.0 (Linux; Android 13; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120 Mobile Safari/537.36';

/** A GrowthBook double: `value` is what the feature gives for the attributes set; `rules` = is it on at all. */
const gb = (value: unknown, rules: unknown[] = [{ variations: ['control', 'design1', 'design2'] }], ready = true) => {
  let attrs: Record<string, unknown> = { url: 'https://www.paziresh24.com/s/tehran/psychiatry/' };
  const getFeatureValue = jest.fn((key: string, fallback: unknown) => (key === CARD_ROLLOUT_FEATURE ? value : fallback));
  return {
    ready,
    getFeatures: () => ({ [CARD_ROLLOUT_FEATURE]: { rules } }),
    getAttributes: () => attrs,
    setAttributes: jest.fn((a: Record<string, unknown>) => (attrs = a)),
    getFeatureValue,
    attrs: () => attrs,
  };
};

const patient: MeUser = { id: 123456, provider: { job_title: null, centers: [] } };
const meOf = (user: MeUser | null) => jest.fn(async () => user);
type Args = Parameters<typeof gbCardArm>[0];
/** the test doubles are looser than the SDK's own types; the arguments are checked at the call site as `Args` */
const base = (over: Record<string, unknown> = {}): Args =>
  ({
    growthbook: gb('design1'),
    host: 'www.paziresh24.com',
    userAgent: PHONE,
    cookies: { token: 'tok-1' },
    query: {},
    me: meOf(patient),
    ...over,
  } as unknown as Args);

beforeEach(() => __resetMeBreaker());

describe('gbCardArm: who is in the rollout (logged-in phone, not a doctor, on www)', () => {
  it('a logged-in patient on a phone gets the arm GrowthBook gives, hashed on the user id', async () => {
    for (const arm of ['control', 'design1', 'design2'] as const) {
      const g = gb(arm);
      __resetMeBreaker();
      expect(await gbCardArm(base({ growthbook: g }))).toMatchObject({ arm, userId: '123456' });
      expect(g.attrs()).toMatchObject({ id: '123456', user_id: 123456, logged_in: true, is_doctor: false, device: 'mobile' });
      expect(g.attrs().url).toBe('https://www.paziresh24.com/s/tehran/psychiatry/'); // the page's own attributes are kept
    }
    expect(await gbCardArm(base({ userAgent: IPHONE }))).toMatchObject({ arm: 'design1', userId: '123456' });
  });

  it('outside the 3% (GrowthBook gives off / anything else): today’s page', async () => {
    expect(await gbCardArm(base({ growthbook: gb('off') }))).toBeNull();
    expect(await gbCardArm(base({ growthbook: gb(undefined) }))).toBeNull();
    expect(await gbCardArm(base({ growthbook: gb('design3') }))).toBeNull();
  });

  it('off in GrowthBook (no rule) or GrowthBook not loaded: nobody is looked up, nobody is in', async () => {
    const me = meOf(patient);
    expect(await gbCardArm(base({ growthbook: gb('design1', []), me }))).toBeNull();
    expect(await gbCardArm(base({ growthbook: gb('design1', null as never), me }))).toBeNull();
    expect(await gbCardArm(base({ growthbook: gb('design1', [{}], false), me }))).toBeNull();
    expect(await gbCardArm(base({ growthbook: null, me }))).toBeNull();
    expect(me).not.toHaveBeenCalled();
  });

  it('not logged in: never in (the CDN shares that page with everyone), and not looked up', async () => {
    const me = meOf(patient);
    expect(await gbCardArm(base({ cookies: {}, me }))).toBeNull();
    expect(await gbCardArm(base({ cookies: { gozargah_token: 'x' }, me }))).toBeNull();
    expect(await gbCardArm(base({ cookies: undefined, me }))).toBeNull();
    expect(me).not.toHaveBeenCalled();
  });

  it('desktop, tablet and the phone apps are never in, and not looked up', async () => {
    const me = meOf(patient);
    for (const ua of [DESKTOP, IPAD, ANDROID_TABLET, ANDROID_APP, '', undefined]) {
      expect(await gbCardArm(base({ userAgent: ua, me }))).toBeNull();
    }
    expect(me).not.toHaveBeenCalled();
    expect(isAppWebViewUserAgent(ANDROID_APP)).toBe(true);
    expect(isAppWebViewUserAgent(PHONE)).toBe(false);
  });

  it('doctors are never in (centers, is_doctor, job title)', async () => {
    for (const doc of [
      { id: 7, provider: { centers: [{ id: 1 }] } },
      { id: 7, is_doctor: true },
      { id: 7, provider: { job_title: 'doctor' } },
    ] as MeUser[]) {
      const g = gb('design1');
      expect(await gbCardArm(base({ growthbook: g, me: meOf(doc) }))).toBeNull();
      expect(g.getFeatureValue).not.toHaveBeenCalled();
    }
  });

  it('other hosts, preview links and the QA link are never decided by GrowthBook', async () => {
    expect(await gbCardArm(base({ host: 'p24-patient.darkube.app' }))).toBeNull();
    expect(await gbCardArm(base({ host: 'nobat.tums.ac.ir' }))).toBeNull();
    for (const k of ['doctor_card_live', 'doctor_card_v2', 'visit_price_preview', 'dcard_qa']) {
      expect(await gbCardArm(base({ query: { [k]: '1' } }))).toBeNull();
    }
  });

  it('no user (expired token), no id, an error or a slow answer: today’s page, within the wait', async () => {
    expect(await gbCardArm(base({ me: meOf(null) }))).toBeNull();
    expect(await gbCardArm(base({ me: meOf({ provider: {} } as MeUser) }))).toBeNull();
    expect(await gbCardArm(base({ me: jest.fn(async () => Promise.reject(new Error('401'))) }))).toBeNull();
    jest.useFakeTimers();
    try {
      const pending = gbCardArm(base({ me: jest.fn(() => new Promise<MeUser>(() => undefined)) }));
      jest.advanceTimersByTime(ME_WAIT_MS);
      expect(await pending).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });

  it('a sick user service is left alone for a minute after 10 failures in a row', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const bad = jest.fn(async () => Promise.reject(new Error('503')));
    for (let i = 0; i < 10; i++) await gbCardArm(base({ me: bad }));
    expect(bad).toHaveBeenCalledTimes(10);
    const good = meOf(patient);
    expect(await gbCardArm(base({ me: good }))).toBeNull();
    expect(good).not.toHaveBeenCalled();
  });

  it('never throws, whatever GrowthBook does', async () => {
    const broken = { ready: true, getFeatures: () => ({ [CARD_ROLLOUT_FEATURE]: { rules: [{}] } }), getFeatureValue: () => { throw new Error('x'); } };
    await expect(gbCardArm(base({ growthbook: broken as never }))).resolves.toBeNull();
  });
});

describe('gbCardArm with the real GrowthBook SDK (the rule as it will be set in the panel)', () => {
  const rollout = {
    defaultValue: 'off',
    rules: [
      {
        key: 'doctor-card-rollout',
        seed: 'doctor-card-rollout',
        hashVersion: 2,
        hashAttribute: 'user_id',
        coverage: 0.03,
        variations: ['control', 'design1', 'design2'],
        weights: [1 / 3, 1 / 3, 1 / 3],
      },
    ],
  };
  const real = (features: Record<string, unknown>) => {
    const g = new GrowthBook({ features: features as never, attributes: { url: 'https://www.paziresh24.com/s/tehran/psychiatry/' } });
    return g;
  };

  it('1% control / 1% design 1 / 1% design 2 of logged-in phone users, the rest out; the same user always the same arm', async () => {
    const counts: Record<string, number> = { control: 0, design1: 0, design2: 0, out: 0 };
    const N = 30000;
    for (let i = 1; i <= N; i++) {
      __resetMeBreaker();
      const r = await gbCardArm(base({ growthbook: real({ [CARD_ROLLOUT_FEATURE]: rollout }), me: meOf({ id: 1000000 + i }), cookies: { token: `t${i}` } }));
      counts[r?.arm ?? 'out']++;
      if (r) {
        expect(r.experiment).toBe('doctor-card-rollout');
        expect(r.variation).toBe(['control', 'design1', 'design2'].indexOf(r.arm));
        expect(r.hash).toBeGreaterThanOrEqual(0);
        expect(r.hash).toBeLessThan(1);
        expect(r.hash).not.toBe(1000000 + i);
      }
    }
    for (const arm of ['control', 'design1', 'design2']) {
      expect(counts[arm] / N).toBeGreaterThan(0.007);
      expect(counts[arm] / N).toBeLessThan(0.013);
    }
    expect(counts.out / N).toBeGreaterThan(0.96);
    // stable: the same user id on another login cookie (another phone) gets the same arm
    for (let i = 1; i <= 2000; i++) {
      __resetMeBreaker();
      const a = await gbCardArm(base({ growthbook: real({ [CARD_ROLLOUT_FEATURE]: rollout }), me: meOf({ id: 5000000 + i }), cookies: { token: `a${i}` } }));
      __resetMeBreaker();
      const b = await gbCardArm(base({ growthbook: real({ [CARD_ROLLOUT_FEATURE]: rollout }), me: meOf({ id: 5000000 + i }), cookies: { token: `b${i}` } }));
      expect(b?.arm ?? null).toBe(a?.arm ?? null);
    }
  });

  it('the feature turned off in GrowthBook (no rule, or not in the payload): nobody looked up, nobody in', async () => {
    const me = meOf(patient);
    expect(await gbCardArm(base({ growthbook: real({ [CARD_ROLLOUT_FEATURE]: { defaultValue: 'off' } }), me }))).toBeNull();
    expect(await gbCardArm(base({ growthbook: real({}), me }))).toBeNull();
    expect(me).not.toHaveBeenCalled();
  });

  it('a forced rule for one account (QA on the owner’s own phone) gives that account the arm', async () => {
    const forced = { defaultValue: 'off', rules: [{ condition: { user_id: 123456 }, force: 'design2' }] };
    expect((await gbCardArm(base({ growthbook: real({ [CARD_ROLLOUT_FEATURE]: forced }) })))?.arm).toBe('design2');
    __resetMeBreaker();
    expect(await gbCardArm(base({ growthbook: real({ [CARD_ROLLOUT_FEATURE]: forced }), me: meOf({ id: 99 }) }))).toBeNull();
  });
});

describe('gbCardArm: a known visitor never flips between two page loads', () => {
  it('the second page load of the same login is decided from memory, even if the lookup would now fail or the breaker is open', async () => {
    const first = await gbCardArm(base({ growthbook: gb('design2') }));
    expect(first?.arm).toBe('design2');
    const failing = jest.fn(async () => Promise.reject(new Error('timeout')));
    const second = await gbCardArm(base({ growthbook: gb('design2'), me: failing }));
    expect(second?.arm).toBe('design2');
    expect(second?.meMs).toBe(0);
    expect(failing).not.toHaveBeenCalled();
  });

  it('an expired login (401 → no user) is «not logged in», never a failure: it does not open the breaker', async () => {
    for (let i = 0; i < 20; i++) expect(await gbCardArm(base({ me: meOf(null), cookies: { token: `expired-${i}` } }))).toBeNull();
    const good = meOf(patient);
    expect((await gbCardArm(base({ me: good, cookies: { token: 'fresh' } })))?.arm).toBe('design1');
    expect(good).toHaveBeenCalledTimes(1);
  });

  it('a stored price-preview cookie keeps the browser out', async () => {
    expect(await gbCardArm(base({ cookies: { token: 'tok-1', visit_price_preview: 'on' } }))).toBeNull();
  });
});
