import { ServerStateKeysEnum } from '@/common/apis/serverStateKeysEnum';
import { useQuery } from '@tanstack/react-query';
import axios from 'axios';

const nowSec = () => Math.floor(Date.now() / 1000);

// Same-origin route of patient itself (src/pages/api/time.ts); no CORS, no external API.
// /patient/api/* (rewrite in next.config.js): on www, bare /api/* is routed to the legacy PHP app.
export const getServerTime = () => axios.get<{ data: { timestamp: number } }>('/patient/api/time/');

export const useGetServerTime = () => {
  return useQuery([ServerStateKeysEnum.ServerTime], getServerTime, { staleTime: 5 * 60 * 1000 });
};

/**
 * Server "now" in unix seconds: the server time is fetched once and kept as an offset from the
 * device clock, so it keeps moving and a wrong device clock is corrected. undefined until known.
 */
export const useServerNow = (): number | undefined => {
  const { data: offset } = useQuery(
    [ServerStateKeysEnum.ServerTime, 'offset'],
    async () => {
      const res = await getServerTime();
      return res.data.data.timestamp - nowSec();
    },
    { staleTime: Infinity },
  );
  return offset === undefined ? undefined : nowSec() + offset;
};
