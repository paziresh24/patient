import { useFeatureValue } from '@growthbook/growthbook-react';
import { useUserInfoStore } from '@/modules/login/store/userInfo';

/** The support site: where the support link goes for everyone the native support is not open to. */
export const SUPPORT_SITE_URL = 'https://support.paziresh24.com/';

/** Support inside the native messenger (see modules/hami/app/support). */
export const NATIVE_SUPPORT_PATH = '/_/support/chats/';

/**
 * Where «ارتباط با پشتیبانی» goes. The native support is open to the people listed in the GrowthBook feature
 * `support-native-users` (a list of user ids, e.g. [123, 456]); everyone else keeps the support site. On the
 * website and in older app builds the native page itself sends the visitor on to the support site, so the
 * list can be switched on without checking the build first.
 */
export function useSupportLink() {
  const userId = useUserInfoStore(state => state.info?.id);
  const allowed = useFeatureValue<Array<string | number>>('support-native-users', []);
  const isAllowed = userId != null && Array.isArray(allowed) && allowed.some(id => String(id) === String(userId));
  return isAllowed ? NATIVE_SUPPORT_PATH : SUPPORT_SITE_URL;
}
