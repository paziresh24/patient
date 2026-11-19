/** One react-query client for the lean home's small islands (same defaults as the app's, layouts/provider.tsx). */
import { QueryClient } from '@tanstack/react-query';

let client: QueryClient | undefined;
export const leanQueryClient = () => {
  // the server renders every request with a fresh one
  if (typeof window === 'undefined') return new QueryClient();
  client ??= new QueryClient({
    defaultOptions: {
      queries: { refetchOnWindowFocus: false, refetchOnReconnect: true, networkMode: 'always' },
      mutations: { networkMode: 'always' },
    },
  });
  return client;
};
