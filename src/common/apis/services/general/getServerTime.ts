import { ServerStateKeysEnum } from '@/common/apis/serverStateKeysEnum';
import { useQuery } from '@tanstack/react-query';
import axios from 'axios';

// Same-origin route of patient itself (src/pages/api/time.ts); no CORS, no external API.
// /patient/api/* (rewrite in next.config.js): on www, bare /api/* is routed to the legacy PHP app.
export const getServerTime = () => axios.get<{ data: { timestamp: number } }>('/patient/api/time/');

export const useGetServerTime = () => {
  return useQuery([ServerStateKeysEnum.ServerTime], getServerTime, { staleTime: 5 * 60 * 1000 });
};
