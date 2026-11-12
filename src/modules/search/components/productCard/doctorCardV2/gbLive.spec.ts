/**
 * Mohammad 2026-11-12: «کوکی رو تا آخر فاز نگه دار» — dcard_gb now lasts to the end of the phase, so a stop in GrowthBook
 * (production off: the payload has no rules for the feature) must still reach in-app searches: the browser's own
 * GrowthBook decides whether dcard_gb is honoured. Not loaded or unreadable ⇒ not honoured.
 */
jest.mock('@/common/growthbook/client', () => ({ growthbook: { ready: true, getFeatures: () => ({ 'search:doctor-card-rollout': { rules: [{}] } }) } }));
import { rolloutLiveInBrowser } from './cardExperimentClient';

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
