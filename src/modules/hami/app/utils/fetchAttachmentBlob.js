/**
 * Fetch attachment bytes for download/cache.
 * Direct S3 fetch may fail with CORS; falls back to same-origin API proxy.
 */

import { getApiUrl } from "../api/client";

function getHttpSourceUrl(attachment) {
  if (!attachment) return null;
  for (const key of ["sourceUrl", "url", "name", "filename"]) {
    const value = attachment[key];
    if (!value || typeof value !== "string" || value.startsWith("blob:")) continue;
    try {
      const parsed = new URL(value);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") return value;
    } catch {
      // ignore
    }
  }
  return null;
}

function getBlobSourceUrl(attachment) {
  if (!attachment) return null;
  for (const key of ["url", "sourceUrl", "name", "filename"]) {
    const value = attachment[key];
    if (typeof value === "string" && value.startsWith("blob:")) return value;
  }
  return null;
}

function getAttachmentApiId(attachment) {
  const id = attachment?.id;
  if (id == null) return null;
  const idStr = String(id);
  if (!/^\d+$/.test(idStr)) return null;
  const numeric = Number(idStr);
  return numeric > 0 ? numeric : null;
}

async function fetchViaApiProxy(attachmentId) {
  const response = await fetch(getApiUrl(`/attachments/${attachmentId}/download`), {
    method: "GET",
    credentials: "include",
  });
  if (!response.ok) {
    throw new Error(`proxy download failed (${response.status})`);
  }
  return response.blob();
}

export function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename || "file";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/**
 * @param {object} attachment
 * @returns {Promise<Blob>}
 */
export async function fetchAttachmentBlob(attachment) {
  const blobUrl = getBlobSourceUrl(attachment);
  if (blobUrl) {
    const response = await fetch(blobUrl);
    if (!response.ok) {
      throw new Error("blob fetch failed");
    }
    return response.blob();
  }

  const httpUrl = getHttpSourceUrl(attachment);

  if (httpUrl) {
    try {
      const response = await fetch(httpUrl, { credentials: "omit", method: "GET" });
      if (response.ok) {
        return response.blob();
      }
    } catch {
      // CORS or network — try API proxy below
    }
  }

  const attachmentId = getAttachmentApiId(attachment);
  if (attachmentId != null) {
    return fetchViaApiProxy(attachmentId);
  }

  throw new Error("attachment download unavailable");
}

/**
 * @param {object} attachment
 * @param {string} filename
 */
export async function downloadAttachmentFile(attachment, filename) {
  const blob = await fetchAttachmentBlob(attachment);
  triggerBlobDownload(blob, filename || "file");
}

export { getHttpSourceUrl, getAttachmentApiId };
