import camelCase from 'lodash/camelCase';

type FeatureProvider = {
  getFeatures: () => Record<string, { defaultValue?: unknown } | undefined>;
  getFeatureValue: (key: string, defaultValue?: any) => unknown;
  isOn: (key: string) => boolean;
  getAttributes?: () => Record<string, unknown>;
};

const compute = (provider: FeatureProvider) => {
  const all = provider.getFeatures();
  const features: Record<string, unknown> = {};
  // Plain loop, not reduce+spread (O(n²)); same isOn/getFeatureValue calls in the same order.
  for (const name of Object.keys(all)) {
    if (!name.startsWith('fragment::')) continue;
    features[camelCase(name.replace('fragment::', ''))] =
      typeof all[name]?.defaultValue === 'boolean' ? provider.isOn(name) : provider.getFeatureValue(name);
  }
  return features;
};

/**
 * Everything a GrowthBook evaluation reads besides the feature definitions: attributes (with their
 * overrides), the URL, forced variations and forced feature values. `undefined` when the provider is
 * not the SDK object we know (a test stub): then nothing is cached.
 */
export const evaluationStateKey = (provider: FeatureProvider): string | undefined => {
  const gb = provider as any;
  const ctx = gb?._ctx;
  if (!ctx || typeof provider.getAttributes !== 'function' || !(gb._forcedFeatureValues instanceof Map)) return undefined;
  try {
    return JSON.stringify([
      provider.getAttributes(),
      ctx.url ?? null,
      ctx.forcedVariations ?? null,
      Array.from(gb._forcedFeatureValues.entries()),
    ]);
  } catch {
    return undefined;
  }
};

/**
 * `compute()` for one GrowthBook state: reused while the flag definitions object and
 * `evaluationStateKey` are the same, recomputed otherwise. Skipping a repeated evaluation is invisible:
 * GrowthBook reports a flag's usage and an experiment exposure once per value.
 */
export const memoizeByEvaluationState = <T,>(compute: (provider: FeatureProvider) => T) => {
  const memo = new WeakMap<object, { features: object; key: string; value: T }>();
  return (provider: FeatureProvider): T => {
    const features = provider.getFeatures();
    const key = evaluationStateKey(provider);
    if (key === undefined || !features || typeof features !== 'object') return compute(provider);
    const hit = memo.get(provider);
    if (hit && hit.features === features && hit.key === key) return hit.value;
    const value = compute(provider);
    memo.set(provider, { features, key, value });
    return value;
  };
};

/**
 * The `fragment::*` flags as Plasmic props.
 *
 * Every `<Fragment>`/`<Fragment2>` calls this on every render. It walked the whole flag list and
 * re-evaluated each fragment flag every time (evalFeature + its JSON.stringify usage check): ~2,100
 * evaluations before the home page could hydrate, on a phone (flags usually arrive before hydration
 * ends there). The answer is now reused until something an evaluation reads changes — the flag
 * definitions (a new object on every load/refresh), attributes, URL or a forced value — so the props
 * are exactly the same. Skipping a repeated evaluation skips nothing observable either: GrowthBook
 * reports a flag's usage and an experiment exposure only once per value. docs/performance.md §۳.۲۳
 */
const computeCached = memoizeByEvaluationState(compute);
export const getFeatures = ({ provider }: { provider: FeatureProvider }) => computeCached(provider);
