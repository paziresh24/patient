const DB_NAME = "hami-message-image-cache";
const STORE_NAME = "images";
const DB_VERSION = 1;
const DEFAULT_TTL_MS = 6 * 60 * 60 * 1000;
const MAX_CACHE_BYTES = 100 * 1024 * 1024;
const MAX_CACHE_ITEMS = 200;
export const IMAGE_CACHE_UPDATED_EVENT = "hami:image-cache-updated";

function unique(values) {
  return Array.from(new Set(values.filter(Boolean)));
}

function safeDecode(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function getUrlPathParts(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return [];
  try {
    const parsed = new URL(rawUrl);
    const pathname = safeDecode(parsed.pathname || "");
    return pathname.split("/").filter(Boolean);
  } catch {
    const cleaned = safeDecode(String(rawUrl).split("?")[0] || "");
    return cleaned.split("/").filter(Boolean);
  }
}

function getAttachmentBaseName(attachment) {
  const directName = attachment?.filename || attachment?.name;
  if (directName && typeof directName === "string" && !directName.startsWith("http")) {
    return safeDecode(directName.split("/").pop());
  }
  const urlCandidates = [
    attachment?.url,
    attachment?.name,
    attachment?.filename,
    attachment?.thumbnail_url,
  ];
  for (const candidate of urlCandidates) {
    const parts = getUrlPathParts(candidate);
    if (parts.length > 0) return parts[parts.length - 1];
  }
  return null;
}

function isIndexedDbAvailable() {
  return typeof window !== "undefined" && "indexedDB" in window;
}

function openDb() {
  return new Promise((resolve, reject) => {
    if (!isIndexedDbAvailable()) {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: "id" });
        store.createIndex("expiresAt", "expiresAt", { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Failed to open IndexedDB"));
  });
}

function runTransaction(mode, handler) {
  return openDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, mode);
        const store = tx.objectStore(STORE_NAME);
        let settled = false;
        const finishResolve = (value) => {
          if (!settled) {
            settled = true;
            resolve(value);
          }
        };
        const finishReject = (error) => {
          if (!settled) {
            settled = true;
            reject(error);
          }
        };
        tx.oncomplete = () => {
          db.close();
          if (!settled) finishResolve(undefined);
        };
        tx.onabort = () => {
          db.close();
          finishReject(tx.error || new Error("IndexedDB transaction aborted"));
        };
        tx.onerror = () => {
          db.close();
          finishReject(tx.error || new Error("IndexedDB transaction failed"));
        };
        try {
          handler(store, finishResolve, finishReject);
        } catch (error) {
          db.close();
          finishReject(error);
        }
      })
  );
}

async function getAllRecords() {
  return runTransaction("readonly", (store, resolve, reject) => {
    const req = store.getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error || new Error("Failed to read cache records"));
  });
}

function getRecordSize(record) {
  if (!record) return 0;
  if (typeof record.size === "number" && Number.isFinite(record.size)) return record.size;
  if (record.blob && typeof record.blob.size === "number") return record.blob.size;
  return 0;
}

async function deleteById(id) {
  if (!id) return false;
  try {
    await runTransaction("readwrite", (store, resolve, reject) => {
      const req = store.delete(id);
      req.onsuccess = () => resolve(true);
      req.onerror = () => reject(req.error || new Error("Failed to delete cache record"));
    });
    return true;
  } catch {
    return false;
  }
}

async function evictRecords(recordsToDelete = []) {
  for (const record of recordsToDelete) {
    await deleteById(record?.id);
  }
}

async function ensureCacheCapacity(incomingSize = 0, incomingId = null) {
  const allRecords = await getAllRecords();
  const now = Date.now();

  const expiredRecords = allRecords.filter(
    (record) => record?.expiresAt && record.expiresAt <= now && record.id !== incomingId
  );
  if (expiredRecords.length > 0) {
    await evictRecords(expiredRecords);
  }

  const freshRecords = (await getAllRecords()).filter(
    (record) => !record?.expiresAt || record.expiresAt > now
  );
  const currentRecords = freshRecords.filter((record) => record.id !== incomingId);
  let totalBytes = currentRecords.reduce((sum, record) => sum + getRecordSize(record), 0);
  let totalItems = currentRecords.length;

  if (totalBytes + incomingSize <= MAX_CACHE_BYTES && totalItems + 1 <= MAX_CACHE_ITEMS) {
    return true;
  }

  const evictionCandidates = [...currentRecords].sort((a, b) => {
    const aAccess = a?.lastAccessedAt || a?.cachedAt || 0;
    const bAccess = b?.lastAccessedAt || b?.cachedAt || 0;
    return aAccess - bAccess;
  });

  const toDelete = [];
  for (const record of evictionCandidates) {
    if (totalBytes + incomingSize <= MAX_CACHE_BYTES && totalItems + 1 <= MAX_CACHE_ITEMS) {
      break;
    }
    toDelete.push(record);
    totalBytes -= getRecordSize(record);
    totalItems -= 1;
  }

  if (toDelete.length > 0) {
    await evictRecords(toDelete);
  }

  return totalBytes + incomingSize <= MAX_CACHE_BYTES && totalItems + 1 <= MAX_CACHE_ITEMS;
}

function isQuotaError(error) {
  if (!error) return false;
  return (
    error.name === "QuotaExceededError" ||
    error.name === "NS_ERROR_DOM_QUOTA_REACHED" ||
    String(error.message || "").toLowerCase().includes("quota")
  );
}

export function getImageCacheKeys(attachment) {
  if (!attachment) return null;
  const keys = [];
  if (attachment.id != null) keys.push(`attachment:${attachment.id}`);

  const baseName = getAttachmentBaseName(attachment);
  if (baseName) keys.push(`file:${baseName}`);

  const sourceCandidates = [
    attachment.url,
    attachment.name,
    attachment.filename,
    attachment.thumbnail_url,
  ];

  sourceCandidates.forEach((candidate) => {
    if (!candidate || typeof candidate !== "string") return;
    const parts = getUrlPathParts(candidate);
    if (parts.length > 0) {
      keys.push(`path:${parts.join("/")}`);
      keys.push(`basename:${parts[parts.length - 1]}`);
    }
    keys.push(`url:${candidate}`);
  });

  return unique(keys);
}

export function getImageCacheId(attachment) {
  const keys = getImageCacheKeys(attachment);
  return keys?.[0] || null;
}

export async function getCachedImage(attachment) {
  const cacheKeys = getImageCacheKeys(attachment);
  if (!cacheKeys?.length) return null;
  try {
    for (const cacheKey of cacheKeys) {
      const record = await runTransaction("readonly", (store, resolve, reject) => {
        const req = store.get(cacheKey);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error || new Error("Failed to read cached image"));
      });
      if (!record) continue;
      if (record.expiresAt && record.expiresAt <= Date.now()) {
        continue;
      }
      if (record.id !== cacheKeys[0]) {
        setCachedImage(
          {
            ...attachment,
            id: attachment?.id ?? record.attachmentId ?? attachment?.id,
            url: attachment?.url || record.sourceUrl || attachment?.url,
            name: attachment?.name || record.name || attachment?.name,
          },
          record.blob,
          {
            ttlMs: Math.max((record.expiresAt || Date.now()) - Date.now(), 60_000),
            emitEvent: false,
          }
        ).catch(() => {});
      }
      runTransaction("readwrite", (store, resolve, reject) => {
        const updateReq = store.put({
          ...record,
          lastAccessedAt: Date.now(),
        });
        updateReq.onsuccess = () => resolve(true);
        updateReq.onerror = () => reject(updateReq.error || new Error("Failed to update access time"));
      }).catch(() => {});
      return record;
    }
    return null;
  } catch {
    return null;
  }
}

export async function setCachedImage(attachment, blob, { ttlMs = DEFAULT_TTL_MS, emitEvent = true } = {}) {
  const cacheId = getImageCacheId(attachment);
  if (!cacheId || !blob) return false;
  const now = Date.now();
  const record = {
    id: cacheId,
    blob,
    size: blob.size || 0,
    contentType: blob.type || attachment?.mimetype || "application/octet-stream",
    cachedAt: now,
    lastAccessedAt: now,
    expiresAt: now + ttlMs,
    attachmentId: attachment?.id ?? null,
    sourceUrl: attachment?.url || attachment?.name || null,
    name: attachment?.name || attachment?.filename || null,
  };
  try {
    const hasCapacity = await ensureCacheCapacity(record.size, cacheId);
    if (!hasCapacity) {
      return false;
    }
    await runTransaction("readwrite", (store, resolve, reject) => {
      const req = store.put(record);
      req.onsuccess = () => resolve(true);
      req.onerror = () => reject(req.error || new Error("Failed to store cached image"));
    });
    if (emitEvent && typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent(IMAGE_CACHE_UPDATED_EVENT, {
          detail: { attachment, cacheId, blob },
        })
      );
    }
    return true;
  } catch (error) {
    if (isQuotaError(error)) {
      const hasCapacity = await ensureCacheCapacity(record.size, cacheId);
      if (hasCapacity) {
        try {
          await runTransaction("readwrite", (store, resolve, reject) => {
            const req = store.put(record);
            req.onsuccess = () => resolve(true);
            req.onerror = () => reject(req.error || new Error("Failed to store cached image after eviction"));
          });
          if (emitEvent && typeof window !== "undefined") {
            window.dispatchEvent(
              new CustomEvent(IMAGE_CACHE_UPDATED_EVENT, {
                detail: { attachment, cacheId, blob },
              })
            );
          }
          return true;
        } catch (retryError) {}
      }
    }
    return false;
  }
}

export async function deleteCachedImage(attachment) {
  const cacheId = getImageCacheId(attachment);
  if (!cacheId) return false;
  try {
    await runTransaction("readwrite", (store, resolve, reject) => {
      const req = store.delete(cacheId);
      req.onsuccess = () => resolve(true);
      req.onerror = () => reject(req.error || new Error("Failed to delete cached image"));
    });
    return true;
  } catch {
    return false;
  }
}

export async function cleanupExpiredCachedImages() {
  try {
    await runTransaction("readwrite", (store, resolve, reject) => {
      const req = store.openCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) {
          resolve(true);
          return;
        }
        const value = cursor.value;
        if (value?.expiresAt && value.expiresAt <= Date.now()) {
          cursor.delete();
        }
        cursor.continue();
      };
      req.onerror = () => reject(req.error || new Error("Failed to cleanup cached images"));
    });
    return true;
  } catch {
    return false;
  }
}
