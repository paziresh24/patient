import { GrowthBook } from '@growthbook/growthbook-react';

/**
 * Evaluates `featureKey` as it would be for a doctor page (`slug` attribute), without touching the
 * shared instance's attributes: a throwaway instance over the same feature definitions, no tracking
 * callback, so no experiment exposure is reported. For code that must know a slug-targeted flag
 * before (or outside) that doctor's page — the search → profile prefetch and navigation preview.
 */
export function isOnForSlug(growthbook: GrowthBook | undefined | null, featureKey: string, slug: string): boolean {
  if (!growthbook || !slug) return false;
  try {
    return new GrowthBook({ features: growthbook.getFeatures(), attributes: { ...growthbook.getAttributes(), slug } }).isOn(
      featureKey,
    );
  } catch {
    return false;
  }
}

/**
 * The value `featureKey` takes for a doctor page (`slug` attribute), evaluated the same side-effect-free way as
 * isOnForSlug. `fallback` when GrowthBook is missing, the slug is empty or the feature is unknown.
 */
export function getFeatureValueForSlug<T>(
  growthbook: GrowthBook | undefined | null,
  featureKey: string,
  slug: string,
  fallback: T,
): T {
  if (!growthbook || !slug) return fallback;
  try {
    return new GrowthBook({ features: growthbook.getFeatures(), attributes: { ...growthbook.getAttributes(), slug } }).getFeatureValue(
      featureKey,
      fallback as any,
    ) as T;
  } catch {
    return fallback;
  }
}
