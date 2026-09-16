import { waitingTimeStatistics } from '@/common/apis/services/reviews/waitingTimeStatistics';

type GetWaitingTimeStatisticsParams = { slug: string; start_date?: string; end_date?: string; limit?: string };

export const getWaitingTimeStatistics = async ({ slug, end_date, start_date, limit }: GetWaitingTimeStatisticsParams) => {
  const { data: response } = await waitingTimeStatistics({ slug, end_date, start_date, limit });

  return {
    ...response,
  };
};
