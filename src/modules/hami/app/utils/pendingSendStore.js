/**
 * IndexedDB persistence for outbound voice sends (blob + queue status).
 * Survives ChatPage unmount, route changes, and soft reloads.
 */

import { isSupportMode } from "../support/mode";
const dbName = () => (isSupportMode() ? "hami-support-pending-sends" : "hami-pending-sends");
const DB_VERSION = 1;
const STORE_NAME = "jobs";

function isIndexedDbAvailable() {
  return typeof window !== "undefined" && "indexedDB" in window;
}

function openDb() {
  return new Promise((resolve, reject) => {
    if (!isIndexedDbAvailable()) {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const request = window.indexedDB.open(dbName(), DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: "id" });
        store.createIndex("ticketId", "ticketId", { unique: false });
        store.createIndex("status", "status", { unique: false });
        store.createIndex("updatedAt", "updatedAt", { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Failed to open pending-sends DB"));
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

export function canPersistPendingSends() {
  return isIndexedDbAvailable();
}

/**
 * @param {object} job
 */
export async function putPendingSend(job) {
  if (!isIndexedDbAvailable()) return false;
  try {
    await runTransaction("readwrite", (store, resolve, reject) => {
      const req = store.put(job);
      req.onsuccess = () => resolve(true);
      req.onerror = () => reject(req.error || new Error("Failed to write pending send"));
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * @param {string} id
 */
export async function getPendingSend(id) {
  if (!isIndexedDbAvailable()) return null;
  try {
    return await runTransaction("readonly", (store, resolve, reject) => {
      const req = store.get(id);
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => reject(req.error || new Error("Failed to read pending send"));
    });
  } catch {
    return null;
  }
}

/**
 * @param {string} id
 * @param {object} patch
 */
export async function updatePendingSend(id, patch) {
  const current = await getPendingSend(id);
  if (!current) return null;
  const next = {
    ...current,
    ...patch,
    updatedAt: Date.now(),
  };
  await putPendingSend(next);
  return next;
}

/**
 * @param {string} id
 */
export async function deletePendingSend(id) {
  if (!isIndexedDbAvailable()) return;
  try {
    await runTransaction("readwrite", (store, resolve, reject) => {
      const req = store.delete(id);
      req.onsuccess = () => resolve(true);
      req.onerror = () => reject(req.error || new Error("Failed to delete pending send"));
    });
  } catch {
    // ignore
  }
}

/**
 * @returns {Promise<object[]>}
 */
export async function listPendingSends() {
  if (!isIndexedDbAvailable()) return [];
  try {
    return await runTransaction("readonly", (store, resolve, reject) => {
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error || new Error("Failed to list pending sends"));
    });
  } catch {
    return [];
  }
}

/**
 * @param {string|number} ticketId
 * @returns {Promise<object[]>}
 */
export async function listPendingSendsForTicket(ticketId) {
  const all = await listPendingSends();
  const tid = String(ticketId);
  return all
    .filter((job) => String(job.ticketId) === tid)
    .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
}
