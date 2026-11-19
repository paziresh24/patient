/* The island's react-query client — loaded with the first lazy part, not with the island. One per island session, with
 * the options the island's client had (a remounted island starts with an empty cache, as before). §۳.۲۸ */
import { QueryClient } from '@tanstack/react-query';
import { currentIslandSession } from './leanEnv';

let current: { session: number; client: QueryClient } | null = null;

export const getIslandQueryClient = () => {
  const session = currentIslandSession();
  if (!current || current.session !== session) {
    current?.client.clear();
    current = {
      session,
      client: new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: false, networkMode: 'always' } } }),
    };
  }
  return current.client;
};
