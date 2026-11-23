import { useFeatureIsOn, useGrowthBook } from '@growthbook/growthbook-react';
import { useUserInfoStore } from '@/modules/login/store/userInfo';

/**
 * Who gets the native reviews page instead of the ravi docside iframe: the GrowthBook feature below, rolled out
 * doctor by doctor with a rule on the `user_id` attribute (set at login in the userInfo store). Off for everyone
 * else, and off when GrowthBook cannot load: they keep the iframe exactly as before.
 */
export const NATIVE_REVIEWS_FEATURE = 'doctor-reviews:native-page';

/** `pending` while the user or the flags are still loading, so a page does not flash the iframe first. */
export const useNativeReviews = (): { native: boolean; pending: boolean } => {
  const native = useFeatureIsOn(NATIVE_REVIEWS_FEATURE);
  const growthbook = useGrowthBook();
  const userId = useUserInfoStore(state => state.info?.id);
  const userPending = useUserInfoStore(state => state.pending);
  const flagsPending = !native && !!growthbook && !growthbook.ready;
  return { native, pending: (userPending && !userId) || flagsPending };
};
