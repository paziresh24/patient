import { ENV } from "../env";
/**
 * کش دیتای sidebar تیکت (نام بیمار و ...) — IndexedDB
 */

import { isBrowserOffline } from "./offline";
import { CACHE_KEYS, TTL, getCache, getCacheSync, setCache } from "./appDataCache";
import { getApiUrl } from "../api/client";

const pendingTicketDataFetches = new Map();
/** حداکثر حجم هر آیتم برای ذخیرهٔ کامل؛ بیشتر از این فقط نسخهٔ حداقلی (نام بیمار) ذخیره می‌شود */
const MAX_ITEM_SIZE_BYTES = 100 * 1024; // 100KB
const SIDEBAR_DATA_URL =
  (ENV.VITE_SIDEBAR_DATA_URL) ||
  getApiUrl("/ticket-data");

function getDisplayValue(value) {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) {
    return value.filter((v) => v != null).map(getDisplayValue).join("، ") || "";
  }
  if (typeof value === "object") return "";
  return String(value);
}

function unwrapTicketDataPayload(stored) {
  if (!stored) return null;
  const data = stored?.data ?? stored;
  return data ?? null;
}

function readRawTicketDataSync(ticketId, { allowStale = false } = {}) {
  if (!ticketId) return null;
  const hit = getCacheSync(CACHE_KEYS.ticketData(String(ticketId)), {
    ttlMs: TTL.ticketData,
    allowStale,
  });
  return hit?.data ? unwrapTicketDataPayload(hit.data) : null;
}

async function readRawTicketData(ticketId, { allowStale = false } = {}) {
  if (!ticketId) return null;
  const hit = await getCache(CACHE_KEYS.ticketData(String(ticketId)), {
    ttlMs: TTL.ticketData,
    allowStale,
  });
  return hit?.data ? unwrapTicketDataPayload(hit.data) : null;
}

function readTicketDataFromStorage(ticketId, { includeStale = false } = {}) {
  const fresh = readRawTicketDataSync(ticketId, { allowStale: false });
  if (fresh != null) return fresh;
  if (includeStale || isBrowserOffline()) {
    return readRawTicketDataSync(ticketId, { allowStale: true });
  }
  return null;
}

function extractPatientNameFromStoredData(data) {
  if (!data) return null;
  const tryGetFromObject = (obj) => {
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) return null;
    const val = obj["نام بیمار"];
    const str = getDisplayValue(val);
    return str || null;
  };
  const direct = tryGetFromObject(data);
  if (direct) return direct;
  if (data?.data && typeof data.data === "object") {
    const nested = tryGetFromObject(data.data);
    if (nested) return nested;
  }
  if (Array.isArray(data)) {
    for (const section of data) {
      if (!section?.fields) continue;
      for (const field of section.fields) {
        if (field?.label === "نام بیمار") {
          const str = getDisplayValue(field.value);
          if (str) return str;
        }
      }
    }
  }
  return null;
}

/**
 * @param {string|number} ticketId
 * @returns {string|null} نام بیمار یا null
 */
export function getPatientNameFromStorage(ticketId, options = {}) {
  const { allowStale = false } = options;
  const data = readRawTicketDataSync(ticketId, {
    allowStale: allowStale || isBrowserOffline(),
  });
  return extractPatientNameFromStoredData(data);
}

/** استخراج نام بیمار از آبجکت دیتای خام API */
function extractPatientNameFromData(data) {
  return extractPatientNameFromStoredData(data);
}

async function saveTicketDataToCache(ticketId, payload) {
  await setCache(CACHE_KEYS.ticketData(String(ticketId)), payload);
}

export async function fetchTicketDataWithCache(ticketId, options = {}) {
  const { forceRefetch = false, queryParams = null } = options;
  if (!ticketId) return null;
  const key = String(ticketId);

  if (!forceRefetch) {
    const cached = readTicketDataFromStorage(key, { includeStale: isBrowserOffline() });
    if (cached != null) return cached;

    if (isBrowserOffline()) {
      return readTicketDataFromStorage(key, { includeStale: true });
    }

    if (pendingTicketDataFetches.has(key)) {
      try {
        return await pendingTicketDataFetches.get(key);
      } catch {
        pendingTicketDataFetches.delete(key);
      }
    }
  } else if (pendingTicketDataFetches.has(key)) {
    pendingTicketDataFetches.delete(key);
  }

  const promise = (async () => {
    try {
      const url = new URL(SIDEBAR_DATA_URL, window.location.origin);
      url.searchParams.set("ticket_id", String(ticketId));
      if (queryParams && typeof queryParams === "object") {
        Object.entries(queryParams).forEach(([paramKey, paramValue]) => {
          if (paramValue == null) return;
          url.searchParams.set(paramKey, String(paramValue));
        });
      }
      const res = await fetch(url.toString(), { credentials: "include" });
      if (!res.ok) return readTicketDataFromStorage(key, { includeStale: true });
      const text = await res.text();
      if (!text?.trim()) return readTicketDataFromStorage(key, { includeStale: true });
      let data;
      try {
        data = JSON.parse(text);
      } catch {
        return readTicketDataFromStorage(key, { includeStale: true });
      }
      const timestamp = Date.now();
      const payload = { data, timestamp };
      const payloadStr = JSON.stringify(payload);
      if (payloadStr.length > MAX_ITEM_SIZE_BYTES) {
        const patientName =
          extractPatientNameFromData(data?.data != null ? data.data : data) ??
          extractPatientNameFromData(data);
        await saveTicketDataToCache(key, {
          data: patientName != null ? { "نام بیمار": patientName } : {},
          timestamp,
        });
      } else {
        await saveTicketDataToCache(key, payload);
      }
      window.dispatchEvent(new CustomEvent("hami_ticket_data_saved", { detail: { ticketId: key } }));
      return data;
    } catch {
      return readTicketDataFromStorage(key, { includeStale: true });
    } finally {
      pendingTicketDataFetches.delete(key);
    }
  })();

  pendingTicketDataFetches.set(key, promise);
  return promise;
}

export async function fetchTicketDataAndGetPatientName(ticketId) {
  if (!ticketId) return null;

  const cached =
    getPatientNameFromStorage(ticketId) ??
    (isBrowserOffline() ? getPatientNameFromStorage(ticketId, { allowStale: true }) : null);
  if (cached != null) return cached;

  const data = await fetchTicketDataWithCache(ticketId, { forceRefetch: false });
  if (!data) return null;

  const payload = data?.data != null ? data.data : data;
  return extractPatientNameFromData(payload) ?? extractPatientNameFromData(data);
}

/** برای hydrate/async مسیرها */
export async function getPatientNameFromCacheAsync(ticketId) {
  const data = await readRawTicketData(ticketId, {
    allowStale: isBrowserOffline(),
  });
  return extractPatientNameFromStoredData(data);
}
