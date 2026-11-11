import { getFeatureValueForSlug } from '@/common/growthbook/isOnForSlug';
import type { GrowthBook } from '@growthbook/growthbook-react';
import { useGrowthBook } from '@growthbook/growthbook-react';
import { useMemo } from 'react';

/**
 * GrowthBook flag of the opening countdown (see ./bookingOpening.ts). Off unless its value for this doctor is
 * - an array of slugs that contains this doctor's slug (the allowlist: `["dr-a", "dr-b"]`), or
 * - `true` (a boolean feature switched on, usually by a rule on the `slug` attribute).
 * Missing / not loaded yet / anything else = off, and the pages behave exactly as before.
 */
export const BOOKING_OPENING_COUNTDOWN_FLAG = 'booking-opening-countdown';

const decode = (slug: string) => {
  try {
    return decodeURIComponent(slug);
  } catch {
    return slug;
  }
};

/** A per-doctor flag: an array of slugs that holds this doctor's slug, or `true`; anything else = off. */
const isSlugFlagOn = (growthbook: GrowthBook | undefined | null, flag: string, slug?: string | null): boolean => {
  if (!growthbook || !slug) return false;
  const value = getFeatureValueForSlug<unknown>(growthbook, flag, decode(slug), null);
  if (Array.isArray(value)) return value.some(item => typeof item === 'string' && decode(item) === decode(slug));
  return value === true;
};

export const isBookingOpeningCountdownOn = (growthbook: GrowthBook | undefined | null, slug?: string | null): boolean =>
  isSlugFlagOn(growthbook, BOOKING_OPENING_COUNTDOWN_FLAG, slug);

/**
 * GrowthBook flag of the opening queue (see ./openingQueue.ts), same value rules as the countdown's. When both are
 * on for a doctor the queue wins and the countdown stays off.
 */
export const BOOKING_OPENING_QUEUE_FLAG = 'booking-opening-queue';

export const isBookingOpeningQueueOn = (growthbook: GrowthBook | undefined | null, slug?: string | null): boolean =>
  isSlugFlagOn(growthbook, BOOKING_OPENING_QUEUE_FLAG, slug);

/** Re-evaluated when GrowthBook's features (re)load: the provider re-renders every consumer then. */
export const useBookingOpeningFlag = (slug?: string | null): boolean => {
  const growthbook = useGrowthBook();
  const features = growthbook?.getFeatures?.();
  return useMemo(() => isBookingOpeningCountdownOn(growthbook, slug), [growthbook, features, slug]);
};

export const useBookingOpeningQueueFlag = (slug?: string | null): boolean => {
  const growthbook = useGrowthBook();
  const features = growthbook?.getFeatures?.();
  return useMemo(() => isBookingOpeningQueueOn(growthbook, slug), [growthbook, features, slug]);
};
