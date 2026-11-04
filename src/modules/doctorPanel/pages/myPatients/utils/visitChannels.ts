import type { VisitChannel } from '../types';

type Rec = Record<string, unknown>;

function unwrapPayload(raw: unknown, depth = 0): Rec {
  if (!raw || typeof raw !== 'object' || depth > 4) return {};
  const obj = raw as Rec;
  if (Array.isArray(obj)) return {};
  if (obj.success === false) return obj;
  const nested = obj.data ?? obj.result ?? obj.payload;
  if (nested && typeof nested === 'object' && !Array.isArray(nested)) {
    return { ...obj, ...unwrapPayload(nested, depth + 1) };
  }
  return obj;
}

const str = (v: unknown): string => (v == null ? '' : String(v).trim());

function isVisitChannelEnvelope(item: Rec): boolean {
  return Array.isArray(item.data) || Array.isArray(item.online_channels) || Array.isArray(item.channels);
}

function isVisitChannelRecord(item: unknown): item is Rec {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
  const record = item as Rec;
  if (isVisitChannelEnvelope(record)) return false;
  return Boolean(record.type || record.channel || record.channel_type || record.id || record.name);
}

function mapVisitChannelRecords(channels: Rec[]): VisitChannel[] {
  return channels
    .map(ch => ({
      type: str(ch.type ?? ch.channel_type ?? ch.id ?? ch.name),
      channel: str(ch.channel ?? ch.value ?? ch.number),
      id: str(ch.id),
      name: str(ch.name),
    }))
    .filter(ch => ch.type || ch.channel);
}

export function normalizeVisitChannels(raw: unknown): VisitChannel[] {
  if (Array.isArray(raw)) {
    if (raw.length === 0) return [];
    if (raw.every(item => isVisitChannelRecord(item))) return mapVisitChannelRecords(raw as Rec[]);
    for (const item of raw) {
      const parsed = normalizeVisitChannels(item);
      if (parsed.length > 0) return parsed;
    }
    return [];
  }
  const d = unwrapPayload(raw);
  const channels =
    (Array.isArray(d.data) ? d.data : null) ??
    (Array.isArray(d.online_channels) ? d.online_channels : null) ??
    (Array.isArray(d.channels) ? d.channels : null) ??
    [];
  return mapVisitChannelRecords(channels as Rec[]);
}
