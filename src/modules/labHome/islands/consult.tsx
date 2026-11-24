/** «می‌خواهم همین الان با پزشک گفت‌وگو کنم» (OnlineVisitPromote, theme config showConsultServices), as today's home body. */
import OnlineVisitPromote from '@/modules/home/components/onlineVisitPromote/onlineVisitPromote';
import { QueryClientProvider } from '@tanstack/react-query';
import { leanQueryClient } from './queryClient';

const ConsultIsland = () => (
  <QueryClientProvider client={leanQueryClient()}>
    <OnlineVisitPromote />
  </QueryClientProvider>
);
export default ConsultIsland;

export const preload = () => import('@/common/components/atom/modal/modal').then(m => m.preloadModal());
