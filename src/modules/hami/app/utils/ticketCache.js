/**
 * کش تیکت تکی (پیام‌ها + متادیتا) — IndexedDB
 */

import { CACHE_KEYS, TTL, getCache, getCacheSync, setCache } from "./appDataCache";
import { isBrowserOffline } from "./offline";

function parseTicketPayload(data) {
  if (!data?.data) return null;
  return data.data;
}

function readTicketEntry(id, { allowStale = false } = {}) {
  const hit = getCacheSync(CACHE_KEYS.ticket(id), {
    ttlMs: TTL.ticket,
    allowStale,
  });
  if (!hit?.data) return null;
  return parseTicketPayload(hit.data);
}

export function readTicketCacheSync(id, { includeStale = false } = {}) {
  if (!id) return null;
  const fresh = readTicketEntry(id, { allowStale: false });
  if (fresh) return fresh;
  if (includeStale || isBrowserOffline()) {
    return readTicketEntry(id, { allowStale: true });
  }
  return null;
}

export async function readTicketCache(id, { includeStale = false } = {}) {
  if (!id) return null;
  const freshHit = await getCache(CACHE_KEYS.ticket(id), { ttlMs: TTL.ticket });
  const fresh = freshHit?.data ? parseTicketPayload(freshHit.data) : null;
  if (fresh) return fresh;
  if (includeStale || isBrowserOffline()) {
    const staleHit = await getCache(CACHE_KEYS.ticket(id), {
      ttlMs: TTL.ticket,
      allowStale: true,
    });
    return staleHit?.data ? parseTicketPayload(staleHit.data) : null;
  }
  return null;
}

export async function saveTicketCache(id, ticketData) {
  if (!id || !ticketData) return;
  await setCache(CACHE_KEYS.ticket(id), {
    data: ticketData,
    timestamp: Date.now(),
  });
}
