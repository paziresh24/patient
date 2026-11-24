import { getFeatureValueForSlug } from '@/common/growthbook/isOnForSlug';
import type { GrowthBook } from '@growthbook/growthbook-react';
import { useGrowthBook } from '@growthbook/growthbook-react';
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ServerStateKeysEnum } from '@/common/apis/serverStateKeysEnum';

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

/** Re-evaluated when GrowthBook's features (re)load: the provider re-renders every consumer then. */
export const useBookingOpeningFlag = (slug?: string | null): boolean => {
  const growthbook = useGrowthBook();
  const features = growthbook?.getFeatures?.();
  return useMemo(() => isBookingOpeningCountdownOn(growthbook, slug), [growthbook, features, slug]);
};

/**
 * The opening queue (see ./openingQueue.ts) is on for a doctor when the queue service lists them
 * (GET /booking/v2/opening-queue/doctors). Not a GrowthBook flag: who is in the queue is decided on the server side
 * only, the same list the clinic locks by (owner 2026-11-24: GrowthBook «قابل دور زدنه»). Not loaded yet / failed =
 * off, and the pages behave exactly as before. When both are on for a doctor the queue wins and the countdown stays off.
 */
export const isOpeningQueueDoctor = (slugs: string[] | undefined | null, slug?: string | null): boolean =>
  !!slug && Array.isArray(slugs) && slugs.some(item => decode(item) === decode(slug));

const useOpeningQueueDoctors = () =>
  useQuery(
    [ServerStateKeysEnum.OpeningQueueDoctors],
    // loaded on use: this module stays free of the API client (its pure helpers are tested without Next's config)
    () => import('@/common/apis/services/booking/openingQueue').then(api => api.getOpeningQueueDoctors()),
    {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      retry: 2,
    },
  );

export const useBookingOpeningQueueFlag = (slug?: string | null): boolean => {
  const { data } = useOpeningQueueDoctors();
  return useMemo(() => isOpeningQueueDoctor(data, slug), [data, slug]);
};

/** true until the queue's doctor list has its first answer (or gave up): a page may wait for it, as for GrowthBook. */
export const useOpeningQueueDoctorsPending = (): boolean => useOpeningQueueDoctors().isLoading;
