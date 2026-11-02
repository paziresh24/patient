import axios from 'axios';

/**
 * The one online-visit channel kept in the chat settings: the secure call (the patient phones through Paziresh24's
 * line). Same data Nelson's profile uses: GET/PATCH api.paziresh24.com/V1/doctor/visit-channels, a list of
 * `{ type, channel }` where the secure call is `type: 'secure_call'`. PATCH replaces the whole list, so the other
 * channels are sent back untouched.
 */
const URL = 'https://api.paziresh24.com/V1/doctor/visit-channels';
export const SECURE_CALL_NUMBER = '02125015000';
export const secureCallKey = ['doctorHome', 'secure-call'] as const;

export type VisitChannel = { type: string; channel: string };

const client = axios.create({ withCredentials: true, headers: { accept: 'application/json, text/plain, */*' } });

export const isSecureCall = (item: VisitChannel) => item.type.includes('secure_call');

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

export const loadVisitChannels = async (): Promise<VisitChannel[]> => parse((await client.get(URL)).data);

/** The visit-channels list with the secure call switched on or off; the rest of the list is read fresh and sent back untouched. */
export const withSecureCall = (channels: VisitChannel[], on: boolean): VisitChannel[] => {
  const others = channels.filter(item => !isSecureCall(item));
  return on ? [...others, { type: 'secure_call', channel: SECURE_CALL_NUMBER }] : others;
};
export const setSecureCallOnServer = async (on: boolean) => {
  const current = await loadVisitChannels();
  await client.patch(URL, { online_channels: withSecureCall(current, on) });
};

