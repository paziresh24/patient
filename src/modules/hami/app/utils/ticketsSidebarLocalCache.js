/**
 * کش لیست گفت‌وگوها — IndexedDB (+ حافظه برای خواندن سریع)
 */

import {
  CACHE_KEYS,
  TTL,
  getCache,
  getCacheSync,
  setCache,
  hasCacheWithPrefix,
} from "./appDataCache";
import { shouldAllowStaleCache } from "./offline";

export const TICKETS_SIDEBAR_CACHE_KEY = CACHE_KEYS.ticketsSidebar;
export const TICKETS_SIDEBAR_CACHE_MAX_AGE_MS = TTL.ticketsSidebar;

function parseSidebarPayload(data) {
  if (!data?.tickets || !Array.isArray(data.tickets)) return null;
  const timestamp = data.timestamp || 0;
  const age = Date.now() - timestamp;
  const stale = age > TTL.ticketsSidebar;
  return {
    tickets: data.tickets,
    hasMore: data.hasMore !== undefined ? data.hasMore : true,
    currentPage: data.currentPage || 1,
    archivedCount: data.archivedCount || 0,
    archivedUnreadCount: data.archivedUnreadCount || 0,
    stale,
  };
}

/**
 * @param {{ allowStale?: boolean }} [options]
 * @returns {{ tickets: any[], hasMore: boolean, currentPage: number, stale?: boolean } | null}
 */
export function loadTicketsSidebarCacheFromStorage(options = {}) {
  const { allowStale = false } = options;
  const effectiveAllowStale = allowStale || shouldAllowStaleCache();
  const hit = getCacheSync(CACHE_KEYS.ticketsSidebar, {
    ttlMs: TTL.ticketsSidebar,
    allowStale: effectiveAllowStale,
  });
  if (!hit?.data) return null;
  const parsed = parseSidebarPayload(hit.data);
  if (!parsed) return null;
  if (parsed.stale && !effectiveAllowStale) return null;
  return parsed;
}

export async function loadTicketsSidebarCache(options = {}) {
  const { allowStale = false } = options;
  const effectiveAllowStale = allowStale || shouldAllowStaleCache();
  const hit = await getCache(CACHE_KEYS.ticketsSidebar, {
    ttlMs: TTL.ticketsSidebar,
    allowStale: effectiveAllowStale,
  });
  if (!hit?.data) return null;
  const parsed = parseSidebarPayload(hit.data);
  if (!parsed) return null;
  if (parsed.stale && !effectiveAllowStale) return null;
  return parsed;
}

export async function saveTicketsSidebarCache(tickets, hasMore, currentPage, archivedCount, archivedUnreadCount) {
  await setCache(CACHE_KEYS.ticketsSidebar, {
    tickets,
    hasMore,
    currentPage,
    archivedCount: archivedCount || 0,
    archivedUnreadCount: archivedUnreadCount || 0,
    timestamp: Date.now(),
  });
}

/** the archive's own list: the main list's cache never holds it, and switching between them is instant */
export function loadTicketsArchiveCache() {
  const hit = getCacheSync(CACHE_KEYS.ticketsArchive, { ttlMs: TTL.ticketsSidebar, allowStale: true });
  return hit?.data ? parseSidebarPayload(hit.data) : null;
}

export async function saveTicketsArchiveCache(tickets, hasMore, currentPage) {
  await setCache(CACHE_KEYS.ticketsArchive, {
    tickets,
    hasMore,
    currentPage,
    timestamp: Date.now(),
  });
}

export function shouldInstantBootFromLocalTicketCache() {
  const list = loadTicketsSidebarCacheFromStorage({ allowStale: true });
  if (list?.tickets?.length) return true;
  return hasCacheWithPrefix("ticket_data:") || hasCacheWithPrefix("ticket:");
}
