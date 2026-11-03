/**
 * Direct-to-S3 attachment upload: presign → PUT → uploaded_attachments metadata.
 */

import { getApiUrl } from "./client";
import { voiceFileName } from "../utils/voiceFileName";

export const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50 MB
export const MAX_FILES = 10;
// فایل‌های بزرگ‌تر از این حد تکه‌تکه آپلود می‌شوند؛ با نت ضعیف، فقط همان تکه‌ی
// قطع‌شده دوباره می‌رود، نه کل فایل.
export const MULTIPART_THRESHOLD = 8 * 1024 * 1024; // 8 MB
// شمارِ تلاش دوباره، هم برای هر تکه‌ی multipart و هم برای PUT یک‌پارچه‌ی فایل کوچک
// (مثل اکثر ویس‌ها، که زیر MULTIPART_THRESHOLD هستند و به multipart نمی‌رسند).
const PART_RETRY_COUNT = 4;
const PART_UPLOAD_CONCURRENCY = 3;
// اگر آپلود یک فایل/تکه به S3 بیش از این طول بکشد قطع می‌شود؛ وگرنه در کندی موقت S3
// (مثل رخداد قبلی) کاربر بدون خطا و بی‌نهایت منتظر آپلود ویس می‌ماند.
const UPLOAD_TIMEOUT_MS = 45 * 1000;

const ERROR_MESSAGES = {
  TOO_MANY_FILES: "حداکثر ۱۰ فایل در هر درخواست مجاز است.",
  TOO_MANY_ATTACHMENTS: "حداکثر ۱۰ فایل در هر درخواست مجاز است.",
  FILE_TYPE_BLOCKED: "این نوع فایل برای آپلود مجاز نیست.",
  INVALID_SIZE: "اندازه فایل نامعتبر است.",
  FILE_TOO_LARGE: "حجم هر فایل حداکثر ۵۰ مگابایت است.",
  INVALID_FILENAME: "نام فایل نامعتبر است.",
  INVALID_UPLOADED_ATTACHMENTS: "اطلاعات ضمیمه نامعتبر است.",
  INVALID_KEY: "کلید فایل نامعتبر است.",
  OBJECT_NOT_FOUND: "فایل هنوز آپلود نشده است. دوباره تلاش کنید.",
  SIZE_MISMATCH: "اندازه فایل با محتوای آپلودشده مطابقت ندارد.",
};

export function mapAttachmentApiError(data, fallback = "آپلود فایل ناموفق بود.") {
  if (!data) return fallback;
  const code = data.code;
  if (code && ERROR_MESSAGES[code]) return ERROR_MESSAGES[code];
  return data.message || fallback;
}

export class UploadAbortedError extends Error {
  constructor(message = "آپلود لغو شد.") {
    super(message);
    this.name = "UploadAbortedError";
  }
}

function throwIfAborted(signal) {
  if (signal?.aborted) {
    throw new UploadAbortedError();
  }
}

/**
 * @param {File[]} files
 * @param {AbortSignal} [signal]
 * @returns {Promise<{ uploads: Array<{ key: string, uploadUrl: string, headers: Record<string, string>, filename: string, contentType: string }> }>}
 */
export async function presignFiles(files, signal) {
  throwIfAborted(signal);
  if (!files?.length) {
    throw new Error("هیچ فایلی برای آپلود انتخاب نشده است.");
  }
  if (files.length > MAX_FILES) {
    throw new Error(ERROR_MESSAGES.TOO_MANY_FILES);
  }

  const res = await fetch(getApiUrl("/attachments/presign"), {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    signal,
    body: JSON.stringify({
      files: files.map((f) => ({
        filename: f.name,
        contentType: f.type || "application/octet-stream",
        size: f.size,
      })),
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(mapAttachmentApiError(data, "دریافت لینک آپلود ناموفق بود."));
  }

  const uploads = data.uploads;
  if (!Array.isArray(uploads) || uploads.length !== files.length) {
    throw new Error("پاسخ سرور برای آپلود فایل نامعتبر است.");
  }

  return { uploads, limits: data.limits };
}

/**
 * @param {File[]} files
 * @param {AbortSignal} [signal]
 * @returns {Promise<{ uploads: Array<{ key: string, uploadId: string, partSize: number, totalParts: number, parts: Array<{partNumber: number, uploadUrl: string}>, filename: string, contentType: string }> }>}
 */
export async function presignMultipart(files, signal) {
  throwIfAborted(signal);
  if (!files?.length) return { uploads: [] };

  const res = await fetch(getApiUrl("/attachments/presign-multipart"), {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    signal,
    body: JSON.stringify({
      files: files.map((f) => ({
        filename: f.name,
        contentType: f.type || "application/octet-stream",
        size: f.size,
      })),
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(mapAttachmentApiError(data, "دریافت لینک آپلود ناموفق بود."));
  }
  const uploads = data.uploads;
  if (!Array.isArray(uploads) || uploads.length !== files.length) {
    throw new Error("پاسخ سرور برای آپلود فایل نامعتبر است.");
  }
  return { uploads };
}

async function completeMultipart(input, signal) {
  const res = await fetch(getApiUrl("/attachments/presign-multipart/complete"), {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    signal,
    body: JSON.stringify(input),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(mapAttachmentApiError(data, "نهایی‌کردن آپلود فایل ناموفق بود."));
  }
  return data;
}

function abortMultipart({ key, uploadId }) {
  // best effort؛ شکست این درخواست نباید آپلود را خراب کند، فقط یک تکه‌ی ناتمام روی S3 می‌ماند.
  return fetch(getApiUrl("/attachments/presign-multipart/abort"), {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ key, uploadId }),
  }).catch(() => {});
}

function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(new UploadAbortedError());
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    if (signal) {
      if (signal.aborted) {
        onAbort();
        return;
      }
      signal.addEventListener("abort", onAbort, { once: true });
    }
  });
}

/**
 * یک تکه یا یک فایل کامل را با تلاش دوباره (backoff نمایی) به S3 می‌فرستد.
 * برای multipart فقط همان تکه دوباره می‌رود؛ برای فایل کوچک (مثل ویس معمولی) کل
 * PUT دوباره می‌رود، چون یک قطعی لحظه‌ای نت موبایل نباید کل ارسال را fail کند.
 */
async function uploadToS3WithRetry(uploadUrl, blob, onProgress, signal, headers = { "Content-Type": "application/octet-stream" }) {
  let attempt = 0;
  for (;;) {
    throwIfAborted(signal);
    try {
      await putFileToS3(uploadUrl, headers, blob, onProgress, signal);
      return;
    } catch (err) {
      if (err instanceof UploadAbortedError) throw err;
      attempt += 1;
      if (attempt > PART_RETRY_COUNT) throw err;
      await sleep(Math.min(1000 * 2 ** (attempt - 1), 8000), signal);
      onProgress?.(0);
    }
  }
}

/**
 * یک فایل بزرگ را تکه‌تکه، با چند اتصال موازی، آپلود می‌کند.
 * @param {File} file
 * @param {{ key: string, uploadId: string, partSize: number, totalParts: number, parts: Array<{partNumber: number, uploadUrl: string}>, filename: string, contentType: string }} uploadInfo
 * @param {(percent: number) => void} [onProgress]
 * @param {AbortSignal} [signal]
 */
export async function uploadLargeFileMultipart(file, uploadInfo, onProgress, signal) {
  const { key, uploadId, partSize, totalParts, parts } = uploadInfo;
  const sortedParts = [...parts].sort((a, b) => a.partNumber - b.partNumber);
  const partByteSizes = [];
  for (let i = 0; i < totalParts; i++) {
    const start = i * partSize;
    const end = Math.min(file.size, start + partSize);
    partByteSizes.push(Math.max(0, end - start));
  }
  const loadedByPart = new Array(totalParts).fill(0);
  const report = () => {
    if (!onProgress) return;
    const loaded = loadedByPart.reduce((a, b) => a + b, 0);
    onProgress(Math.min(100, Math.round((loaded / (file.size || 1)) * 100)));
  };

  let nextIndex = 0;
  let firstError = null;

  async function worker() {
    for (;;) {
      if (firstError) return;
      throwIfAborted(signal);
      const i = nextIndex;
      nextIndex += 1;
      if (i >= totalParts) return;
      const part = sortedParts[i];
      const start = i * partSize;
      const end = Math.min(file.size, start + partSize);
      const blob = file.slice(start, end);
      try {
        await uploadToS3WithRetry(part.uploadUrl, blob, (pct) => {
          loadedByPart[i] = Math.round((partByteSizes[i] * pct) / 100);
          report();
        }, signal);
        loadedByPart[i] = partByteSizes[i];
        report();
      } catch (err) {
        if (!firstError) firstError = err;
        return;
      }
    }
  }

  const workerCount = Math.min(PART_UPLOAD_CONCURRENCY, totalParts);
  await Promise.all(Array.from({ length: workerCount }, () => worker()));

  if (firstError) {
    if (!(firstError instanceof UploadAbortedError)) {
      abortMultipart({ key, uploadId });
    }
    throw firstError;
  }

  return completeMultipart(
    {
      key,
      uploadId,
      totalParts,
      filename: uploadInfo.filename || file.name,
      contentType: uploadInfo.contentType || file.type || "application/octet-stream",
      size: file.size,
    },
    signal
  );
}

/**
 * PUT raw file body to S3 presigned URL.
 * @param {string} uploadUrl
 * @param {Record<string, string>} headers
 * @param {File|Blob} file
 * @param {(percent: number) => void} [onProgress]
 * @param {AbortSignal} [signal]
 */
export function putFileToS3(uploadUrl, headers, file, onProgress, signal) {
  throwIfAborted(signal);
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", uploadUrl);
    xhr.timeout = UPLOAD_TIMEOUT_MS;

    const onAbort = () => {
      xhr.abort();
      reject(new UploadAbortedError());
    };

    if (signal) {
      if (signal.aborted) {
        onAbort();
        return;
      }
      signal.addEventListener("abort", onAbort, { once: true });
    }

    const hdrs = headers || {};
    for (const [key, value] of Object.entries(hdrs)) {
      if (value != null && value !== "") {
        xhr.setRequestHeader(key, value);
      }
    }

    if (onProgress) {
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) {
          const percent = Math.round((event.loaded / event.total) * 100);
          onProgress(percent);
        }
      };
    }

    xhr.onload = () => {
      signal?.removeEventListener("abort", onAbort);
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve();
      } else {
        reject(new Error(`آپلود به S3 ناموفق بود (${xhr.status}).`));
      }
    };
    xhr.onerror = () => {
      signal?.removeEventListener("abort", onAbort);
      reject(new Error("خطا در اتصال هنگام آپلود فایل."));
    };
    xhr.onabort = () => {
      signal?.removeEventListener("abort", onAbort);
      reject(new UploadAbortedError());
    };
    xhr.ontimeout = () => {
      signal?.removeEventListener("abort", onAbort);
      reject(new Error("آپلود فایل بیش از حد طول کشید."));
    };
    xhr.send(file);
  });
}

/**
 * @typedef {{ key: string, filename: string, contentType: string, size: number }} UploadedAttachment
 */

/**
 * Presign and upload files to S3 sequentially with weighted overall progress.
 * لغو تک‌فایل: fileSignals[i] فقط همان فایل را کنار می‌گذارد و بقیه ادامه می‌دهند.
 * @param {File[]} files — final files (compressed voice/file ready for PUT)
 * @param {{ onOverallProgress?: (percent: number) => void, signal?: AbortSignal, fileSignals?: Array<AbortSignal|undefined>, onFileProgress?: (index: number, percent: number) => void }} [options]
 * @returns {Promise<UploadedAttachment[]>} — فایل‌های لغوشده در خروجی نیستند
 */
export async function uploadFilesToS3(files, options = {}) {
  const { onOverallProgress, signal, fileSignals, onFileProgress } = options;
  if (!files?.length) return [];

  throwIfAborted(signal);

  const isSkipped = (i) => !!fileSignals?.[i]?.aborted;
  const isLarge = (i) => !isSkipped(i) && (files[i].size || 0) > MULTIPART_THRESHOLD;

  const smallIndexes = [];
  const largeIndexes = [];
  for (let i = 0; i < files.length; i++) {
    if (isSkipped(i)) continue;
    (isLarge(i) ? largeIndexes : smallIndexes).push(i);
  }

  const [{ uploads: smallUploads }, { uploads: largeUploads }] = await Promise.all([
    smallIndexes.length ? presignFiles(smallIndexes.map((i) => files[i]), signal) : { uploads: [] },
    largeIndexes.length ? presignMultipart(largeIndexes.map((i) => files[i]), signal) : { uploads: [] },
  ]);

  const uploadByIndex = new Map();
  smallIndexes.forEach((i, j) => uploadByIndex.set(i, { large: false, info: smallUploads[j] }));
  largeIndexes.forEach((i, j) => uploadByIndex.set(i, { large: true, info: largeUploads[j] }));

  const sizeOf = (j) => (isSkipped(j) ? 0 : files[j].size || 0);
  const bytesBefore = new Array(files.length).fill(0);
  const metas = [];

  const report = () => {
    if (!onOverallProgress) return;
    let total = 0;
    let loaded = 0;
    for (let j = 0; j < files.length; j++) {
      total += sizeOf(j);
      if (!isSkipped(j)) loaded += bytesBefore[j];
    }
    onOverallProgress(Math.min(100, Math.round((loaded / (total || 1)) * 100)));
  };

  for (let i = 0; i < files.length; i++) {
    throwIfAborted(signal);
    if (isSkipped(i)) continue;
    const file = files[i];
    const entry = uploadByIndex.get(i);

    // سیگنال این فایل = لغو کل ارسال یا لغو همین فایل
    let combined = signal;
    const fileSig = fileSignals?.[i];
    if (fileSig) {
      const fileCtrl = new AbortController();
      const abortIt = () => fileCtrl.abort();
      signal?.addEventListener("abort", abortIt, { once: true });
      fileSig.addEventListener("abort", abortIt, { once: true });
      combined = fileCtrl.signal;
    }

    const onFilePercent = (filePercent) => {
      bytesBefore[i] = Math.round((file.size * filePercent) / 100);
      onFileProgress?.(i, filePercent);
      report();
    };

    try {
      if (entry.large) {
        const completed = await uploadLargeFileMultipart(file, entry.info, onFilePercent, combined);
        metas.push({
          key: completed.key,
          filename: completed.filename || file.name,
          contentType: completed.mimetype || file.type || "application/octet-stream",
          size: file.size,
        });
      } else {
        const u = entry.info;
        const putHeaders = u.headers || { "Content-Type": u.contentType || file.type || "application/octet-stream" };
        await uploadToS3WithRetry(u.uploadUrl, file, onFilePercent, combined, putHeaders);
        metas.push({
          key: u.key,
          filename: u.filename || file.name,
          contentType: u.contentType || file.type || "application/octet-stream",
          size: file.size,
        });
      }
    } catch (err) {
      // فقط همین فایل لغو شد؛ بقیه ادامه دارند
      if (fileSig?.aborted && !signal?.aborted) continue;
      throw err;
    }

    bytesBefore[i] = file.size || 0;
    onFileProgress?.(i, 100);
  }

  if (onOverallProgress) onOverallProgress(100);
  return metas;
}

/**
 * Build File list from optional voice blob + attachment files.
 * @param {Blob|null|undefined} blobToSend
 * @param {File[]} [files]
 * @returns {File[]}
 */
export function buildFilesForUpload(blobToSend, files = []) {
  const out = [...files];
  if (blobToSend && blobToSend.size > 0) {
    out.unshift(
      new File([blobToSend], voiceFileName(blobToSend.type), {
        type: blobToSend.type || "audio/webm",
      })
    );
  }
  return out;
}
