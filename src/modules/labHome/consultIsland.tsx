/** «می‌خواهم همین الان با پزشک گفت‌وگو کنم» — `/` draws it after hydration (theme config showConsultServices); here client-only, after idle. */
import OnlineVisitPromote from '@/modules/home/components/onlineVisitPromote/onlineVisitPromote';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';

const ConsultIsland = () => {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: false, networkMode: 'always' } } }));
  return (
    <QueryClientProvider client={client}>
      <OnlineVisitPromote />
    </QueryClientProvider>
  );
};
export default ConsultIsland;
