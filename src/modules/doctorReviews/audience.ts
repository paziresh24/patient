import { useUserInfoStore } from '@/modules/login/store/userInfo';
import getConfig from 'next/config';

/**
 * Who gets the native reviews page (owner, 2026-11-23: «فقط برای من مرجش کن»). Everyone else keeps the
 * ravi docside iframe exactly as before. Not a GrowthBook flag: a plain list of user ids, here or in the
 * NATIVE_REVIEWS_USER_IDS env (comma separated, read at server start through publicRuntimeConfig).
 */
export const NATIVE_REVIEWS_USER_IDS: ReadonlyArray<string> = [
  '3313319', // Amirhossein Beigi
  '3476008', // the doctor account Amirhossein tests with (2026-11-23)
  '1191614', // rolled out on Amirhossein's request (2026-11-23)
];

const fromEnv = (): string[] =>
  String(getConfig()?.publicRuntimeConfig?.NATIVE_REVIEWS_USER_IDS ?? '')
    .split(',')
    .map(id => id.trim())
    .filter(Boolean);

export const isNativeReviewsUser = (userId?: string | number | null): boolean => {
  if (userId === undefined || userId === null || userId === '') return false;
  const id = String(userId);
  return NATIVE_REVIEWS_USER_IDS.includes(id) || fromEnv().includes(id);
};

/** `pending` while the signed-in user is still loading, so a page does not flash the iframe first. */
export const useNativeReviews = (): { native: boolean; pending: boolean } => {
  const userId = useUserInfoStore(state => state.info?.id);
  const pending = useUserInfoStore(state => state.pending);
  return { native: isNativeReviewsUser(userId), pending: pending && !userId };
};
