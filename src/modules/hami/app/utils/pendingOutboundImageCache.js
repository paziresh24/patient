const TTL_MS = 10 * 60 * 1000;
const MAX_ENTRIES_PER_TICKET = 12;

/** @type {Map<string, OutboundEntry>} */
const entriesById = new Map();
/** @type {Map<string, string[]>} ticketId -> entry ids (FIFO) */
const fifoByTicket = new Map();
/** @type {Map<string, string>} lookup key -> entry id */
const lookupKeys = new Map();

/**
 * @typedef {object} OutboundEntry
 * @property {string} id
 * @property {string} ticketId
 * @property {string} blobUrl
 * @property {Blob|null} [blob]
 * @property {number} [width]
 * @property {number} [height]
 * @property {string} name
 * @property {number} size
 * @property {string} normalizedName
 * @property {string} clientSendId
 * @property {number} index
 * @property {boolean} consumed
 * @property {number} expiresAt
 */

function normalizeAttachmentLabel(name) {
  if (!name) return "";
  let label = String(name).split("/").pop().toLowerCase();
  const dashIndex = label.indexOf("-");
  if (dashIndex > 0) {
    const prefix = label.slice(0, dashIndex);
    if (/^\d{6,}$/.test(prefix)) {
      label = label.slice(dashIndex + 1);
    }
  }
  const suffixMatch = label.match(/^(.*?)-\d+(\.[a-z0-9]+)$/i);
  if (suffixMatch) {
    label = `${suffixMatch[1]}${suffixMatch[2]}`;
  }
  return label;
}

function pruneExpired() {
  const now = Date.now();
  for (const [id, entry] of entriesById) {
    if (entry.expiresAt > now) continue;
    releaseOutboundEntry(id);
  }
}

function releaseOutboundEntry(entryId) {
  const entry = entriesById.get(entryId);
  if (!entry) return;

  if (entry.blobUrl?.startsWith("blob:")) {
    try {
      window.URL.revokeObjectURL(entry.blobUrl);
    } catch {
      // ignore
    }
  }

  entriesById.delete(entryId);
  lookupKeys.delete(`send:${entry.clientSendId}:${entry.index}`);
  lookupKeys.delete(`file:${entry.normalizedName}:${entry.size}`);
  lookupKeys.delete(`file:${entry.normalizedName}`);

  const fifo = fifoByTicket.get(entry.ticketId);
  if (fifo) {
    const next = fifo.filter((id) => id !== entryId);
    if (next.length) fifoByTicket.set(entry.ticketId, next);
    else fifoByTicket.delete(entry.ticketId);
  }
}

function trimTicketFifo(ticketId) {
  const fifo = fifoByTicket.get(ticketId);
  if (!fifo || fifo.length <= MAX_ENTRIES_PER_TICKET) return;
  const overflow = fifo.splice(0, fifo.length - MAX_ENTRIES_PER_TICKET);
  overflow.forEach(releaseOutboundEntry);
}

/**
 * @param {string|number} ticketId
 * @param {{
 *   blobUrl: string,
 *   blob?: Blob|null,
 *   width?: number,
 *   height?: number,
 *   name: string,
 *   size?: number,
 *   clientSendId: string,
 *   index?: number,
 * }} payload
 */
export function registerOutboundImage(ticketId, payload) {
  if (!ticketId || !payload?.blobUrl || !payload?.clientSendId) return null;

  pruneExpired();

  const id = `out-${payload.clientSendId}-${payload.index ?? 0}`;
  const normalizedName = normalizeAttachmentLabel(payload.name);
  const entry = {
    id,
    ticketId: String(ticketId),
    blobUrl: payload.blobUrl,
    blob: payload.blob instanceof Blob ? payload.blob : null,
    width: payload.width || 0,
    height: payload.height || 0,
    name: payload.name || "",
    size: payload.size || 0,
    normalizedName,
    clientSendId: payload.clientSendId,
    index: payload.index ?? 0,
    consumed: false,
    expiresAt: Date.now() + TTL_MS,
  };

  entriesById.set(id, entry);
  lookupKeys.set(`send:${entry.clientSendId}:${entry.index}`, id);
  if (normalizedName) {
    lookupKeys.set(`file:${normalizedName}:${entry.size}`, id);
    lookupKeys.set(`file:${normalizedName}`, id);
  }

  const fifo = fifoByTicket.get(entry.ticketId) || [];
  fifo.push(id);
  fifoByTicket.set(entry.ticketId, fifo);
  trimTicketFifo(entry.ticketId);

  return id;
}

function getEntryById(entryId) {
  const entry = entriesById.get(entryId);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    releaseOutboundEntry(entryId);
    return null;
  }
  return entry;
}

function findEntryIdForAttachment(ticketId, attachment, outboundSendId) {
  if (!ticketId || !attachment) return null;

  const index = attachment._outboundIndex ?? 0;
  if (outboundSendId) {
    const bySend = lookupKeys.get(`send:${outboundSendId}:${index}`);
    if (bySend) return bySend;
  }

  const normalizedName = normalizeAttachmentLabel(attachment.name || attachment.filename || "");
  const size = attachment.size || 0;
  if (normalizedName) {
    const byFile = lookupKeys.get(`file:${normalizedName}:${size}`);
    if (byFile) return byFile;
  }

  const fifo = fifoByTicket.get(String(ticketId));
  if (!fifo?.length || !normalizedName) return null;

  for (let i = fifo.length - 1; i >= 0; i -= 1) {
    const entry = getEntryById(fifo[i]);
    if (!entry || entry.consumed) continue;
    if (entry.normalizedName === normalizedName) return entry.id;
  }

  return null;
}

export function resolveOutboundImagePreview(ticketId, attachment, outboundSendId) {
  const entryId = findEntryIdForAttachment(ticketId, attachment, outboundSendId);
  if (!entryId) return null;
  const entry = getEntryById(entryId);
  if (!entry) return null;
  return {
    blobUrl: entry.blobUrl,
    blob: entry.blob || null,
    width: entry.width,
    height: entry.height,
    entryId: entry.id,
  };
}

export function isManagedOutboundBlobUrl(url) {
  if (!url || typeof url !== "string" || !url.startsWith("blob:")) return false;
  for (const entry of entriesById.values()) {
    if (entry.blobUrl === url) return true;
  }
  return false;
}

export function markOutboundImageConsumed(entryId) {
  const entry = getEntryById(entryId);
  if (!entry) return;
  entry.consumed = true;
  window.setTimeout(() => releaseOutboundEntry(entryId), 30_000);
}

/** پاک‌سازی پیش‌نمایش‌های آپلود لغو‌شده */
export function releaseOutboundSend(clientSendId) {
  if (!clientSendId) return;
  for (const [id, entry] of [...entriesById.entries()]) {
    if (entry.clientSendId === clientSendId) {
      releaseOutboundEntry(id);
    }
  }
}
