import axios from 'axios';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-hot-toast';

/**
 * The one online-visit channel kept in the chat settings: the secure call (the patient phones through Paziresh24's
 * line). Same data Nelson's profile uses: GET/PATCH api.paziresh24.com/V1/doctor/visit-channels, a list of
 * `{ type, channel }` where the secure call is `type: 'secure_call'`. PATCH replaces the whole list, so the other
 * channels are sent back untouched.
 */
const URL = 'https://api.paziresh24.com/V1/doctor/visit-channels';
const SECURE_CALL_NUMBER = '02125015000';
const secureCallKey = ['doctorHome', 'secure-call'] as const;

type VisitChannel = { type: string; channel: string };

const client = axios.create({ withCredentials: true, headers: { accept: 'application/json, text/plain, */*' } });

const isSecureCall = (item: VisitChannel) => item.type.includes('secure_call');

const parse = (raw: unknown): VisitChannel[] => {
  const list = Array.isArray(raw)
    ? raw
    : Array.isArray((raw as { data?: unknown })?.data)
    ? ((raw as { data: unknown[] }).data as unknown[])
    : [];
  return list
    .map(item => item as Record<string, unknown>)
    .map(item => ({
      type: String(item.type ?? item.channel_type ?? item.id ?? item.name ?? ''),
      channel: String(item.channel ?? item.value ?? item.number ?? ''),
    }))
    .filter(item => item.type || item.channel);
};

const load = async (): Promise<VisitChannel[]> => parse((await client.get(URL)).data);

export const useSecureCall = (enabled: boolean) => {
  const queryClient = useQueryClient();
  const query = useQuery(secureCallKey, load, { enabled, retry: 2, retryDelay: 1500, staleTime: 0 });
  const save = useMutation(
    async (on: boolean) => {
      const others = (query.data ?? queryClient.getQueryData<VisitChannel[]>(secureCallKey) ?? []).filter(item => !isSecureCall(item));
      const next = on ? [...others, { type: 'secure_call', channel: SECURE_CALL_NUMBER }] : others;
      await client.patch(URL, { online_channels: next });
      return next;
    },
    {
      onMutate: (on: boolean) => {
        const previous = queryClient.getQueryData<VisitChannel[]>(secureCallKey);
        const others = (previous ?? []).filter(item => !isSecureCall(item));
        queryClient.setQueryData(secureCallKey, on ? [...others, { type: 'secure_call', channel: SECURE_CALL_NUMBER }] : others);
        return { previous };
      },
      onError: (_error, _on, context) => {
        if (context?.previous) queryClient.setQueryData(secureCallKey, context.previous);
        toast.error('ذخیره نشد؛ دوباره تلاش کنید');
      },
    },
  );
  return {
    available: query.data !== undefined,
    loading: query.isLoading,
    failed: query.isError,
    retry: () => query.refetch(),
    active: !!query.data?.some(item => isSecureCall(item) && item.channel.trim() !== ''),
    setActive: (on: boolean) => save.mutate(on),
  };
};
