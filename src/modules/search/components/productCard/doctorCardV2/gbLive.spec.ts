/**
 * Mohammad 2026-11-12: «کوکی رو تا آخر فاز نگه دار» — dcard_gb now lasts to the end of the phase, so a stop in GrowthBook
 * (production off: the payload has no rules for the feature) must still reach in-app searches: the browser's own
 * GrowthBook decides whether dcard_gb is honoured. Not loaded or unreadable ⇒ not honoured.
 */
jest.mock('@/common/growthbook/client', () => ({ growthbook: { ready: true, getFeatures: () => ({ 'search:doctor-card-rollout': { rules: [{}] } }) } }));
import { armInBrowser, rolloutLiveInBrowser } from './cardExperimentClient';

const gb = (ready: boolean, features: Record<string, { rules?: unknown[] }>) => ({ ready, getFeatures: () => features });

describe('rolloutLiveInBrowser', () => {
  it('true only when GrowthBook is loaded and the rollout feature still has rules', () => {
    expect(rolloutLiveInBrowser(gb(true, { 'search:doctor-card-rollout': { rules: [{ coverage: 0.1 }] } }))).toBe(true);
    expect(rolloutLiveInBrowser(gb(true, { 'search:doctor-card-rollout': { rules: [] } }))).toBe(false); // stopped
    expect(rolloutLiveInBrowser(gb(true, { 'search:doctor-card-rollout': {} }))).toBe(false);
    expect(rolloutLiveInBrowser(gb(true, {}))).toBe(false); // feature gone from the payload
    expect(rolloutLiveInBrowser(gb(true, { 'other:feature': { rules: [{}] } }))).toBe(false);
    expect(rolloutLiveInBrowser(gb(false, { 'search:doctor-card-rollout': { rules: [{}] } }))).toBe(false); // not loaded
    expect(rolloutLiveInBrowser(null)).toBe(false);
    expect(rolloutLiveInBrowser({ ready: true, getFeatures: () => { throw new Error('x'); } })).toBe(false);
  });

  it('reads the app’s own GrowthBook singleton by default', () => {
    expect(rolloutLiveInBrowser()).toBe(true);
  });
});

describe('armInBrowser', () => {
  // the live rollout's shape: a force list, then hash blocks on user_id (seed = the feature key, as on the server)
  const feature = {
    defaultValue: 'off',
    rules: [
      { force: 'design2', condition: { logged_in: true, device: 'mobile', is_doctor: false, user_id: { $in: [42] } } },
      { force: 'control', condition: { logged_in: true, device: 'mobile', is_doctor: false }, coverage: 0.5, hashAttribute: 'user_id' },
      { force: 'design1', condition: { logged_in: true, device: 'mobile', is_doctor: false }, hashAttribute: 'user_id' },
    ],
  };
  const live = (f: unknown) => ({ ready: true, getFeatures: () => ({ 'search:doctor-card-rollout': f as { rules?: unknown[] } }) });
  it('gives the arm the rules give this user (the same evaluation as the server)', () => {
    expect(armInBrowser(42, live(feature))).toBe('design2');
    const arms = new Set(Array.from({ length: 200 }, (_, i) => armInBrowser(1000 + i, live(feature))));
    expect(arms).toEqual(new Set(['control', 'design1']));
  });
  it('the live rules give no arm (off, junk): out — they win over the cookie too', () => {
    expect(armInBrowser(42, live({ defaultValue: 'off', rules: [{ force: 'off' }] }))).toBe('out');
    expect(armInBrowser(42, live({ defaultValue: 'off', rules: [{ force: 'design3' }] }))).toBe('out');
    // a block closed to new users: someone not on its list is out
    expect(armInBrowser(7, live({ defaultValue: 'off', rules: [{ force: 'design1', condition: { user_id: { $in: [42] } } }] }))).toBe('out');
  });
  it('no answer (not loaded, no rules, no user, an error): null — the cookie stands', () => {
    expect(armInBrowser(42, { ready: false, getFeatures: () => ({}) })).toBeNull();
    expect(armInBrowser(42, live({ rules: [] }))).toBeNull();
    expect(armInBrowser('', live(feature))).toBeNull();
    expect(armInBrowser(42, null)).toBeNull();
    expect(armInBrowser(42, { ready: true, getFeatures: () => { throw new Error('x'); } })).toBeNull();
  });
  // independent review 2026-11-16: prove parity with the server's own path on the same payload and ids
});
