import { oneApp } from '@/modules/dashboard/apis/one-app';
import { getPageFromOneAppData } from '@/modules/hamdast/utils/getPageFromOneAppData';
import { isValidHamdastAppKey, isValidHamdastPageKey } from '@/modules/hamdast/utils/isValidHamdastAppKey';

export type HamdastAppPageResult = { notFound: true } | { props: { app: unknown; page: unknown } };

/**
 * GSSP for `/_/[app_key]/[...params]`.
 * Invalid keys and hamdast 404s must be `notFound`, not an uncaught Axios 500.
 */
export async function loadHamdastAppPageProps(appKey: unknown, params: unknown): Promise<HamdastAppPageResult> {
  const route = Array.isArray(params) ? params.map(String) : [];
  const pageKey = route[0];
  if (!isValidHamdastAppKey(appKey) || !isValidHamdastPageKey(pageKey)) {
    return { notFound: true };
  }

  try {
    const getOneApp = await oneApp({ appKey, pageKey });
    const app = getOneApp?.data;
    const page = getPageFromOneAppData(app, pageKey, route.slice(1));
    return { props: { app, page } };
  } catch {
    return { notFound: true };
  }
}
