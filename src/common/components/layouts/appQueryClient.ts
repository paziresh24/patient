/**
 * The app's react-query client. In the browser there is one per page load: the full app mounted it once and kept it
 * for the whole visit; the lean `/` (docs/performance.md §۳.۳۰) mounts `Provider` in its session island first and the
 * full app's `Provider` only on the first navigation — both get this same client, so that navigation starts with
 * the caches the home already filled instead of an empty client. The server renders every request with a new one.
 */
import { QueryClient } from '@tanstack/react-query';
import { restoreDoctorHomeQueryCache } from '@/modules/doctorHome/utils/doctorHomeQueryPersist';

const createAppQueryClient = () => {
  const client = new QueryClient({
    // networkMode 'always': React Query pauses every request while navigator.onLine is false,
    // and Android Chrome (our app shell) can keep it stuck at false after a VPN toggle even
    // though the network works — which froze the whole app. Let requests try and fail for real.
    defaultOptions: {
      queries: {
        refetchOnWindowFocus: false,
        refetchOnReconnect: true,
        networkMode: 'always',
      },
      mutations: {
        networkMode: 'always',
      },
    },
  });
  // Restore before any doctor-home section mounts so refresh shows cached data immediately.
  restoreDoctorHomeQueryCache(client);
  return client;
};

let browserClient: QueryClient | undefined;
export const appQueryClient = (): QueryClient => {
  if (typeof window === 'undefined') return createAppQueryClient();
  browserClient ??= createAppQueryClient();
  return browserClient;
};

/** For tests. */
export const __resetAppQueryClient = () => {
  browserClient = undefined;
};
