import type { IncomingMessage } from 'http';

const WINDOW_MS = 60_000;
const hits = new Map<string, { start: number; count: number }>();

/** Fixed-window counter per key (in-memory, per pod): true while the key is still within `limit` calls a minute. */
export const allow = (key: string, limit: number): boolean => {
  const now = Date.now();
  if (hits.size > 10_000) hits.clear();
  const hit = hits.get(key);
  if (!hit || now - hit.start >= WINDOW_MS) {
    hits.set(key, { start: now, count: 1 });
    return true;
  }
  hit.count += 1;
  return hit.count <= limit;
};

export const clientIp = (req: Pick<IncomingMessage, 'headers' | 'socket'>): string => {
  const forwarded = req.headers['x-forwarded-for'];
  const first = (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(',')[0]?.trim();
  return first || req.socket?.remoteAddress || 'unknown';
};

/** Anonymous traffic is limited by address before auth/me is ever called; known callers by user id. */
export const IP_LIMIT = 240;
export const USER_LIMIT = 120;
export const INVITE_LIMIT = 10;
