import React from 'react';
import { render, screen, act } from '@testing-library/react';
import { GrowthBook } from '@growthbook/growthbook-react';
import { inCardRollout, gbFilterArm } from './filterRolloutServer';
import { FILTER_ROLLOUT_FEATURE, FilterArmContext, __resetKeptFilterArm, ALL_PHONES_ARM, isFilterRolloutForAll, isFilterRolloutStopped, keepFilterArm, stopFilterArm, markFilterOpen, reportFilterReady, setCurrentFilterArm, trackFilter, filterArmTag } from './filterRollout';
import { useFilterSheetPreview } from './useFilterSheetPreview';
import { CARD_ROLLOUT_FEATURE, __resetMeBreaker, type MeUser } from '@/modules/search/components/productCard/doctorCardV2/gbArm';

const sendEvent = jest.fn();
jest.mock('@/common/services/splunk', () => ({ splunkInstance: () => ({ sendEvent: (...a: unknown[]) => sendEvent(...a) }) }));

const PHONE = 'Mozilla/5.0 (Linux; Android 13; SM-A515F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Mobile Safari/537.36';
const DESKTOP = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36';
const ANDROID_APP = 'Mozilla/5.0 (Linux; Android 13; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120 Mobile Safari/537.36';

/** The rule shape planned for GrowthBook: 2% `new`, the next 2% `control` (same seed ⇒ two disjoint slices), hashed on user_id. */
const ROLLOUT_RULES = [
  { condition: { logged_in: true, is_doctor: false }, force: 'new', coverage: 0.02, hashAttribute: 'user_id', seed: 'filter-redesign' },
  { condition: { logged_in: true, is_doctor: false }, force: 'control', coverage: 0.04, hashAttribute: 'user_id', seed: 'filter-redesign' },
];
const realGb = (rules: unknown[] = ROLLOUT_RULES, extra: Record<string, unknown> = {}) => {
  const g = new GrowthBook({ attributes: { url: 'https://www.paziresh24.com/s/tehran/psychiatry/' } });
  g.setFeatures({ [FILTER_ROLLOUT_FEATURE]: { defaultValue: 'off', rules }, ...extra } as any);
  return g;
};
/** a GrowthBook double whose feature gives `value` to everyone (the eligibility checks around it are what is tested) */
const fakeGb = (value: unknown, rules: unknown[] = [{ force: value }], ready = true) => {
  let attrs: Record<string, unknown> = { url: 'https://www.paziresh24.com/s/tehran/psychiatry/' };
  const seen: Record<string, unknown>[] = [];
  return {
    ready,
    getFeatures: () => ({ [FILTER_ROLLOUT_FEATURE]: { rules } }),
    getAttributes: () => attrs,
    setAttributes: jest.fn((a: Record<string, unknown>) => (attrs = a)),
    evalFeature: jest.fn(() => {
      seen.push(attrs);
      return { value };
    }),
    attrs: () => attrs,
    seen,
  };
};

const patient: MeUser = { id: 123456, provider: { job_title: null, centers: [] } };
const doctor: MeUser = { id: 777, provider: { job_title: 'doctor', centers: [{ id: 1 }] } } as unknown as MeUser;
const meOf = (user: MeUser | null) => jest.fn(async () => user);
type Args = Parameters<typeof gbFilterArm>[0];
// a split rollout (a share of users, not everyone): only a logged-in, non-doctor phone is decided on the server
const SPLIT = fakeGb('new', [{ force: 'new', coverage: 0.5 }]);
const base = (over: Record<string, unknown> = {}): Args =>
  ({ growthbook: fakeGb('new'), host: 'www.paziresh24.com', userAgent: PHONE, cookies: { token: 'tok-1' }, query: {}, me: meOf(patient), ...over } as unknown as Args);

beforeEach(() => {
  __resetMeBreaker();
  sendEvent.mockClear();
  setCurrentFilterArm(null);
});

describe('gbFilterArm: who is in the filter rollout (decided on the server)', () => {
  it('a logged-in patient gets the arm GrowthBook gives, with the device; the request’s own attributes are put back', async () => {
    const g = fakeGb('new');
    expect(await gbFilterArm(base({ growthbook: g }))).toEqual({ arm: 'new', device: 'mobile' });
    expect(g.seen[0]).toMatchObject({ user_id: 123456, logged_in: true, is_doctor: false, device: 'mobile' });
    expect(g.attrs()).toEqual({ url: 'https://www.paziresh24.com/s/tehran/psychiatry/' });
    __resetMeBreaker();
    expect(await gbFilterArm(base({ growthbook: fakeGb('control') }))).toEqual({ arm: 'control', device: 'mobile' });
  });

  it('phones only: a desktop or a tablet is never in an arm and costs no login lookup', async () => {
    const me = jest.fn();
    expect(await gbFilterArm(base({ growthbook: fakeGb('new'), userAgent: DESKTOP, me }))).toBeNull();
    const IPAD = 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/604.1';
    expect(await gbFilterArm(base({ growthbook: fakeGb('new'), userAgent: IPAD, me }))).toBeNull();
    expect(me).not.toHaveBeenCalled();
  });

  it('outside the arms (off / anything else): today’s page', async () => {
    expect(await gbFilterArm(base({ growthbook: fakeGb('off') }))).toBeNull();
    expect(await gbFilterArm(base({ growthbook: fakeGb(undefined) }))).toBeNull();
    expect(await gbFilterArm(base({ growthbook: fakeGb('design1') }))).toBeNull();
  });

  it('no rule in GrowthBook, or GrowthBook not loaded: nobody is looked up, nobody is in', async () => {
    const me = meOf(patient);
    expect(await gbFilterArm(base({ growthbook: fakeGb('new', []), me }))).toBeNull();
    expect(await gbFilterArm(base({ growthbook: fakeGb('new', [{ force: 'new' }], false), me }))).toBeNull();
    expect(me).not.toHaveBeenCalled();
  });

  it('never: logged out, a doctor, another host, the app’s old web view, a personal preview', async () => {
    // a split rollout (not «on for everyone»): a visitor without a login stays out
    expect(await gbFilterArm(base({ growthbook: SPLIT, cookies: {} }))).toBeNull();
    expect(await gbFilterArm(base({ me: meOf(doctor) }))).toBeNull();
    __resetMeBreaker();
    expect(await gbFilterArm(base({ host: 'p24-patient.darkube.app' }))).toBeNull();
    expect(await gbFilterArm(base({ userAgent: ANDROID_APP }))).toBeNull();
    expect(await gbFilterArm(base({ query: { filter_sheet_navid: '1' } }))).toBeNull();
    expect(await gbFilterArm(base({ cookies: { token: 'tok-1', filter_sheet_navid: 'on' } }))).toBeNull();
  });

  it('a slow or failing login lookup leaves the visitor out (never waits past the deadline)', async () => {
    const slow = jest.fn(() => new Promise<MeUser | null>(r => setTimeout(() => r(patient), 2000)));
    const t = Date.now();
    expect(await gbFilterArm(base({ growthbook: SPLIT, me: slow, waitMs: 50 }))).toBeNull();
    expect(Date.now() - t).toBeLessThan(1000);
    __resetMeBreaker();
    expect(await gbFilterArm(base({ growthbook: SPLIT, me: jest.fn(async () => Promise.reject(new Error('500'))) }))).toBeNull();
  });

  it('on for every phone: the server draws the new filters for a visitor without a login, or whose login lookup fails — never a known doctor or a desktop', async () => {
    expect(await gbFilterArm(base({ cookies: {} }))).toEqual({ arm: 'new', device: 'mobile' });
    __resetMeBreaker();
    expect(await gbFilterArm(base({ me: jest.fn(async () => Promise.reject(new Error('500'))) }))).toEqual({ arm: 'new', device: 'mobile' });
    __resetMeBreaker();
    expect(await gbFilterArm(base({ me: meOf(doctor) }))).toBeNull();
    __resetMeBreaker();
    expect(await gbFilterArm(base({ cookies: {}, userAgent: DESKTOP }))).toBeNull();
    expect(await gbFilterArm(base({ cookies: {}, query: { filter_sheet_navid: '1' } }))).toBeNull();
  });

  it('with the planned GrowthBook rules: about 2% new and 2% control, disjoint, stable per user, independent of the card rollout', async () => {
    const g = realGb(ROLLOUT_RULES, {
      [CARD_ROLLOUT_FEATURE]: { defaultValue: 'off', rules: [{ condition: { logged_in: true }, force: 'design1', coverage: 0.5, hashAttribute: 'user_id' }] },
    });
    const counts: Record<string, number> = {};
    let newAndCard = 0;
    const N = 20000;
    for (let id = 1; id <= N; id++) {
      __resetMeBreaker();
      const res = await gbFilterArm(base({ growthbook: g, me: meOf({ id } as MeUser) }));
      const arm = res?.arm ?? 'out';
      counts[arm] = (counts[arm] ?? 0) + 1;
      if (arm === 'new') {
        g.setAttributes({ user_id: id, logged_in: true });
        if (g.getFeatureValue(CARD_ROLLOUT_FEATURE, 'off') === 'design1') newAndCard++;
        g.setAttributes({ url: 'x' });
      }
    }
    expect(counts.new / N).toBeGreaterThan(0.015);
    expect(counts.new / N).toBeLessThan(0.025);
    expect(counts.control / N).toBeGreaterThan(0.015);
    expect(counts.control / N).toBeLessThan(0.025);
    // independent slices: about half of the `new` users are also in a card slice that covers half of everyone
    expect(newAndCard / counts.new).toBeGreaterThan(0.4);
    expect(newAndCard / counts.new).toBeLessThan(0.6);
    // the same user always lands in the same arm
    __resetMeBreaker();
    const first = await gbFilterArm(base({ growthbook: g, me: meOf({ id: 4242 } as MeUser) }));
    __resetMeBreaker();
    expect(await gbFilterArm(base({ growthbook: g, me: meOf({ id: 4242 } as MeUser) }))).toEqual(first);
  });

  it('the card rollout and the filter rollout asking at the same moment share ONE login lookup', async () => {
    const { whoIs } = jest.requireActual('@/modules/search/components/productCard/doctorCardV2/gbArm');
    const me = jest.fn(() => new Promise<MeUser>(r => setTimeout(() => r(patient), 20)));
    const [a, b] = await Promise.all([whoIs('tok-x', me, 400), whoIs('tok-x', me, 400)]);
    expect(me).toHaveBeenCalledTimes(1);
    expect(a.user).toEqual(b.user);
  });
});

describe('measurement: only a visitor in an arm sends anything', () => {
  it('outside the rollout: no event at all', () => {
    trackFilter('filter_apply', { name: 'gender' });
    markFilterOpen('filters');
    reportFilterReady('sheet');
    expect(sendEvent).not.toHaveBeenCalled();
  });

  it('in an arm: events carry the arm and the device; a tap-to-paint time is reported once', () => {
    setCurrentFilterArm({ arm: 'new', device: 'mobile' });
    trackFilter('filter_apply', { name: 'gender', value: 'female' });
    expect(sendEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        group: 'search_filter_rollout',
        type: 'filter_apply',
        event: expect.objectContaining({ filter_arm: 'new', device: 'mobile', name: 'gender', value: 'female' }),
      }),
    );
    sendEvent.mockClear();
    markFilterOpen('all_filters');
    reportFilterReady('sheet');
    reportFilterReady('sheet'); // a second paint without a new tap is not a new measurement
    expect(sendEvent).toHaveBeenCalledTimes(1);
    expect(sendEvent.mock.calls[0][0]).toMatchObject({ type: 'filter_ready', event: { which: 'all_filters', shown: 'sheet' } });
    expect(typeof sendEvent.mock.calls[0][0].event.ms).toBe('number');
  });
});

describe('useFilterSheetPreview with the rollout arm', () => {
  const Probe = () => <span data-testid="p">{useFilterSheetPreview() ? 'new' : 'old'}</span>;
  it('the `new` arm shows the new filters from the very first render (the server HTML too: no flash)', () => {
    let first = '';
    const First = () => {
      const on = useFilterSheetPreview();
      if (!first) first = on ? 'new' : 'old';
      return null;
    };
    render(
      <FilterArmContext.Provider value={{ arm: 'new', device: 'mobile' }}>
        <First />
        <Probe />
      </FilterArmContext.Provider>,
    );
    expect(first).toBe('new');
    expect(screen.getByTestId('p').textContent).toBe('new');
  });

  it('the `control` arm and everyone outside keep today’s filters', async () => {
    const { rerender } = render(
      <FilterArmContext.Provider value={{ arm: 'control', device: 'mobile' }}>
        <Probe />
      </FilterArmContext.Provider>,
    );
    await act(async () => {});
    expect(screen.getByTestId('p').textContent).toBe('old');
    rerender(
      <FilterArmContext.Provider value={null}>
        <Probe />
      </FilterArmContext.Provider>,
    );
    await act(async () => {});
    expect(screen.getByTestId('p').textContent).toBe('old');
  });
});

describe('keepFilterArm: the arm survives a navigation inside the app (no server props there)', () => {
  beforeEach(() => __resetKeptFilterArm());
  it('a page from the server sets the arm; a later page without props keeps it for the visit', () => {
    expect(keepFilterArm({ arm: 'new', device: 'mobile' })).toEqual({ arm: 'new', device: 'mobile' });
    expect(keepFilterArm(undefined)).toEqual({ arm: 'new', device: 'mobile' });
    expect(keepFilterArm({})).toEqual({ arm: 'new', device: 'mobile' });
  });
  it('a visitor never drawn stays out; junk is not an arm', () => {
    expect(keepFilterArm(undefined)).toBeNull();
    expect(keepFilterArm({ arm: 'design1', device: 'mobile' })).toBeNull();
    expect(keepFilterArm({ arm: 'new', device: 'tv' })).toBeNull();
  });
});

describe('a stop in GrowthBook ends the rollout in the browser at once (also on a page the CDN kept)', () => {
  beforeEach(() => __resetKeptFilterArm());
  it('stopped = the browser’s GrowthBook is loaded and the feature has no rule (or is gone); not loaded = not decided', () => {
    expect(isFilterRolloutStopped(undefined)).toBe(false);
    expect(isFilterRolloutStopped({})).toBe(false);
    expect(isFilterRolloutStopped({ other: { rules: [] } })).toBe(true);
    expect(isFilterRolloutStopped({ [FILTER_ROLLOUT_FEATURE]: { rules: [] } })).toBe(true);
    expect(isFilterRolloutStopped({ [FILTER_ROLLOUT_FEATURE]: {} })).toBe(true);
    expect(isFilterRolloutStopped({ [FILTER_ROLLOUT_FEATURE]: { rules: [{ force: 'new' }] } })).toBe(false);
  });
  it('after a stop the kept arm is gone and nothing is sent any more', () => {
    keepFilterArm({ arm: 'new', device: 'mobile' });
    setCurrentFilterArm({ arm: 'new', device: 'mobile' });
    expect(stopFilterArm()).toBeNull();
    expect(keepFilterArm(undefined)).toBeNull();
    trackFilter('filter_apply', { name: 'gender' });
    expect(sendEvent).not.toHaveBeenCalled();
  });
});

describe('inCardRollout (kept as a helper; the search page no longer applies it)', () => {
  it('a visitor the card rollout holds (its GrowthBook arm, a page drawn in a card arm, or its cookies) is out of the filter rollout', () => {
    expect(inCardRollout({ cardGb: { arm: 'design1' } })).toBe(true);
    expect(inCardRollout({ cardSsr: { arm: 'control' } })).toBe(true);
    expect(inCardRollout({ cookies: { dcard_arm: 'design2' } })).toBe(true);
    expect(inCardRollout({ cookies: { dcard_arm: 'qa_design1' } })).toBe(true);
    expect(inCardRollout({ cookies: { dcard_gb: 'control.abc12' } })).toBe(true);
  });

  it('anyone else stays eligible (no card arm, no card cookie, or junk in it)', () => {
    expect(inCardRollout({})).toBe(false);
    expect(inCardRollout({ cardGb: null, cardSsr: null, cookies: { token: 't' } })).toBe(false);
    expect(inCardRollout({ cookies: { dcard_arm: 'nope', dcard_gb: 'off.x' } })).toBe(false);
  });

  it('the search page keeps the filter arm of a visitor in the card rollout (owner 2026-11-16: the two rollouts run together)', () => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const src = require('fs').readFileSync(require('path').join(__dirname, '../../../pages/s/[[...params]].tsx'), 'utf8');
    expect(src).not.toMatch(/inCardRollout\(/);
    expect(src).toMatch(/const filterArm = await filterGbArm;/);
    expect(src).toMatch(/\.\.\.\(filterArm && \{ filterArm \}\)/);
    // the exposure carries the card arm, so a report can split the filter comparison by it
    expect(src).toMatch(/trackFilter\('filter_exposure', \{ \.\.\.\(cardArm && \{ doctor_card_arm: cardArm \}\), arm_source: filterArm\?\.arm \? 'server' : 'browser' \}\)/);
  });

  it('in the browser a card arm no longer drops the filter arm; a stopped rollout still does, for the rest of the visit', () => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const src = require('fs').readFileSync(require('path').join(__dirname, '../../../pages/s/[[...params]].tsx'), 'utf8');
    expect(src).not.toMatch(/inCardArm/);
    expect(src).toMatch(/filterRolloutStopped\s*\?\s*stopFilterArm\(\)\s*:\s*keepFilterArm\(filterArm\?\.arm \? filterArm : filterForAllPhones \? ALL_PHONES_ARM : null\)/);
    // and a dropped arm is really gone for the rest of the visit: no events, nothing kept
    keepFilterArm({ arm: 'new', device: 'mobile' });
    setCurrentFilterArm({ arm: 'new', device: 'mobile' });
    stopFilterArm();
    expect(keepFilterArm(undefined)).toBeNull();
    expect(filterArmTag()).toBeNull();
  });
});

describe('on for everyone (100%): the browser takes the new filters itself', () => {
  it('only when every rule forces new with no split', () => {
    const cond = { logged_in: true, is_doctor: false, device: 'mobile' };
    expect(isFilterRolloutForAll({ [FILTER_ROLLOUT_FEATURE]: { rules: [{ condition: cond, force: 'new' }] } })).toBe(true);
    expect(isFilterRolloutForAll({ [FILTER_ROLLOUT_FEATURE]: { rules: [{ force: 'new', coverage: 1 }] } })).toBe(true);
    // a split (the A/B rounds): never decided in the browser
    expect(isFilterRolloutForAll({ [FILTER_ROLLOUT_FEATURE]: { rules: ROLLOUT_RULES } })).toBe(false);
    expect(isFilterRolloutForAll({ [FILTER_ROLLOUT_FEATURE]: { rules: [{ force: 'new', coverage: 0.5 }] } })).toBe(false);
    expect(isFilterRolloutForAll({ [FILTER_ROLLOUT_FEATURE]: { rules: [{ force: 'new' }, { force: 'control', coverage: 1 }] } })).toBe(false);
    // off
    expect(isFilterRolloutForAll({ [FILTER_ROLLOUT_FEATURE]: { rules: [] } })).toBe(false);
    expect(isFilterRolloutForAll({ [FILTER_ROLLOUT_FEATURE]: {} })).toBe(false);
    expect(isFilterRolloutForAll(undefined)).toBe(false);
    expect(isFilterRolloutForAll({})).toBe(false);
  });
  it('the search page takes it in the browser for every phone visitor of the main site, logged in or not, never a known doctor', () => {
    const fs = require('fs');
    const path = require('path');
    const src = fs.readFileSync(path.join(__dirname, '../../../pages/s/[[...params]].tsx'), 'utf8');
    const block = src.slice(src.indexOf('const filterForAllPhones'), src.indexOf('const filterArmInfo'));
    expect(block).not.toMatch(/!!filterUser\?\.id &&/);
    expect(block).toMatch(/!\(filterUser\?\.id && hasDoctorIdentity\(filterUser\)\)/);
    expect(block).toMatch(/isFilterRolloutForAll\(/);
    expect(block).toMatch(/isPhoneUserAgent\(navigator\.userAgent\)/);
    expect(block).toMatch(/!isAppWebViewUserAgent\(navigator\.userAgent\)/);
    expect(block).toMatch(/CARD_EXP_HOSTS\.includes\(window\.location\.host\)/);
  });
  it('the browser arm is kept for the visit like a server arm', () => {
    __resetKeptFilterArm();
    expect(keepFilterArm(ALL_PHONES_ARM)).toEqual({ arm: 'new', device: 'mobile' });
    expect(keepFilterArm(undefined)).toEqual({ arm: 'new', device: 'mobile' });
    __resetKeptFilterArm();
  });
});

describe('a search page reached inside the app decides the filter arm in its first render (no old→new swap)', () => {
  it('the page starts checked once the app has hydrated, and not on the server or the hydration render', () => {
    const fs = require('fs');
    const path = require('path');
    const src = fs.readFileSync(path.join(__dirname, '../../../pages/s/[[...params]].tsx'), 'utf8');
    expect(src).toMatch(/useState\(\(\) => typeof window !== 'undefined' && isAppHydrated\(\)\)/);
    const { isAppHydrated, markHydrated, __resetProgressiveMount } = require('@/common/hooks/useProgressiveMount');
    __resetProgressiveMount();
    expect(isAppHydrated()).toBe(false);
    markHydrated();
    expect(isAppHydrated()).toBe(true);
    __resetProgressiveMount();
  });
});
