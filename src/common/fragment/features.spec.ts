import { GrowthBook } from '@growthbook/growthbook-react';
import camelCase from 'lodash/camelCase';
import { getFeatures } from './features';

// The implementation before the cache, kept verbatim as the reference the cached one must match.
const reference = ({ provider }: { provider: any }) =>
  Object.keys(provider.getFeatures())
    .filter(item => item.startsWith('fragment::'))
    .map(item => ({ name: item, type: typeof provider.getFeatures()[item].defaultValue === 'boolean' ? 'boolean' : 'value' }))
    .reduce(
      (previous, current) => ({
        ...previous,
        [camelCase(current.name.replace('fragment::', ''))]:
          current.type === 'value' ? provider.getFeatureValue(current.name) : provider.isOn(current.name),
      }),
      {},
    );

const definitions = () => ({
  'fragment::show-banner': { defaultValue: false, rules: [{ condition: { city: 'tehran' }, force: true }] },
  'fragment::banner-text': { defaultValue: 'a', rules: [{ condition: { url: { $regex: 'promo' } }, force: 'b' }] },
  'fragment::rollout': { defaultValue: false, rules: [{ force: true, coverage: 0.5, hashAttribute: 'id' }] },
  'search:not-a-fragment': { defaultValue: true },
});

const make = () => {
  const onFeatureUsage = jest.fn();
  const gb = new GrowthBook({ attributes: { id: 'u1' }, url: 'https://www.paziresh24.com/', onFeatureUsage });
  gb.setFeatures(definitions());
  return { gb, onFeatureUsage };
};

describe('getFeatures (fragment flags as Plasmic props)', () => {
  it('returns what the uncached implementation returned', () => {
    const { gb } = make();
    expect(getFeatures({ provider: gb })).toEqual(reference({ provider: gb }));
    expect(Object.keys(getFeatures({ provider: gb })).sort()).toEqual(['bannerText', 'rollout', 'showBanner']);
  });

  it('reuses the answer while nothing an evaluation reads has changed', () => {
    const { gb } = make();
    const first = getFeatures({ provider: gb });
    const spy = jest.spyOn(gb, 'evalFeature');
    expect(getFeatures({ provider: gb })).toBe(first);
    expect(spy).not.toHaveBeenCalled();
  });

  it('re-evaluates when attributes, the URL, forced values or the definitions change', () => {
    const { gb } = make();
    getFeatures({ provider: gb });

    gb.setAttributes({ id: 'u1', city: 'tehran' });
    expect(getFeatures({ provider: gb })).toEqual(reference({ provider: gb }));
    expect(getFeatures({ provider: gb }).showBanner).toBe(true);

    gb.setAttributes({ id: 'u1', city: 'tehran', url: 'https://www.paziresh24.com/?promo=1' });
    expect(getFeatures({ provider: gb }).bannerText).toBe('b');

    gb.setURL('https://www.paziresh24.com/s/');
    expect(getFeatures({ provider: gb })).toEqual(reference({ provider: gb }));

    gb.setForcedFeatures(new Map([['fragment::banner-text', 'forced']]));
    expect(getFeatures({ provider: gb }).bannerText).toBe('forced');

    gb.setForcedFeatures(new Map());
    gb.setFeatures({ ...definitions(), 'fragment::new-one': { defaultValue: 'x' } });
    expect(getFeatures({ provider: gb })).toEqual(reference({ provider: gb }));
    expect(getFeatures({ provider: gb }).newOne).toBe('x');
  });

  it('reports each flag usage exactly as before (once per value)', () => {
    const cached = make();
    const plain = make();
    for (let i = 0; i < 5; i++) {
      getFeatures({ provider: cached.gb });
      reference({ provider: plain.gb });
    }
    cached.gb.setAttributes({ id: 'u1', city: 'tehran' });
    plain.gb.setAttributes({ id: 'u1', city: 'tehran' });
    getFeatures({ provider: cached.gb });
    reference({ provider: plain.gb });
    expect(cached.onFeatureUsage.mock.calls).toEqual(plain.onFeatureUsage.mock.calls);
  });

  it('works without caching for a provider that is not the GrowthBook SDK', () => {
    const stub = { getFeatures: () => ({ 'fragment::x': { defaultValue: true } }), isOn: () => true, getFeatureValue: () => 1 };
    expect(getFeatures({ provider: stub })).toEqual({ x: true });
  });
});

describe('evaluateAllFeatures (GrowthbookGlobalContext) via memoizeByEvaluationState', () => {
  it('evaluates every flag once per state and reports the same exposures as before', () => {
    const { memoizeByEvaluationState } = jest.requireActual('./features');
    const all = (gb: any) => {
      const out: Record<string, unknown> = {};
      for (const name of Object.keys(gb.getFeatures())) out[name] = typeof gb.getFeatures()[name]?.defaultValue === 'boolean' ? gb.isOn(name) : gb.getFeatureValue(name, undefined);
      return out;
    };
    const cachedAll = memoizeByEvaluationState(all);
    const cached = make();
    const plain = make();
    const first = cachedAll(cached.gb);
    expect(first).toEqual(all(plain.gb));
    expect(cachedAll(cached.gb)).toBe(first);
    cached.gb.setAttributes({ id: 'u2', city: 'tehran' });
    plain.gb.setAttributes({ id: 'u2', city: 'tehran' });
    expect(cachedAll(cached.gb)).toEqual(all(plain.gb));
    expect(cached.onFeatureUsage.mock.calls).toEqual(plain.onFeatureUsage.mock.calls);
  });
});
