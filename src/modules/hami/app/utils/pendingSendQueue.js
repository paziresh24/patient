/**
 * Global outbound send queue — independent of ChatPage / ReplyForm lifecycle.
 * Voice: persists the blob + status in IndexedDB, uploads to S3, then POSTs the ticket message.
 * Text written offline: persisted the same way and POSTed when the connection is back (the `online` event).
 * While the device is offline nothing is attempted: jobs stay `queued` (shown as «در انتظار ارسال»), never `failed`.
 */

import { getApiUrl } from "../api/client";
import { uploadFilesToS3, UploadAbortedError, mapAttachmentApiError } from "../api/attachments";
import { publishLocalTicketListPatch } from "./ticketListUpdate";
import { showErrorToast } from "./notifications";
import { voiceFileName } from "./voiceFileName";
import { isSupportMode } from "../support/mode";
import { postTicketMultipart } from "../support/multipartReply";
import {
  canPersistPendingSends,
  deletePendingSend,
  getPendingSend,
  listPendingSends,
  listPendingSendsForTicket,
  putPendingSend,
} from "./pendingSendStore";
import { toUserMessage } from "./userMessage";

/** @typedef {'queued'|'uploading'|'posting'|'failed'|'sent'|'cancelled'} PendingSendStatus */

/** @type {Map<string, object>} */
const jobsMemory = new Map();
/** @type {Map<string, AbortController>} */
const controllers = new Map();
/** @type {Map<string, { resolve: (v: any) => void, reject: (e: any) => void }[]>} */
const waiters = new Map();
/** @type {Set<(event: object) => void>} */
const listeners = new Set();

let pumping = false;
/** set when a send found no internet: stop trying until the `online` event */
let waitingForNetwork = false;

const isTextJob = (job) => !job?.voiceBlob;
let bootstrapped = false;

function emit(event) {
  listeners.forEach((listener) => {
    try {
      listener(event);
    } catch {
      // ignore subscriber errors
    }
  });
}

function publicJobView(job) {
  if (!job) return null;
  return {
    id: job.id,
    ticketId: job.ticketId,
    content: job.content || "",
    quoted_message_id: job.quoted_message_id ?? null,
    quoted_content: job.quoted_content ?? null,
    voiceMimeType: job.voiceMimeType || "audio/webm",
    voiceSize: job.voiceBlob?.size || job.voiceSize || 0,
    hasVoice: !!(job.voiceBlob || job.voiceSize),
    status: job.status,
    progress: job.progress || 0,
    errorMessage: job.errorMessage || null,
    uploadedAttachments: job.uploadedAttachments || null,
    senderRemoteId: job.senderRemoteId ?? null,
    createdAt: job.createdAt,
    updatedAt: job.updatedAt,
  };
}

function rememberJob(job) {
  if (!job?.id) return;
  jobsMemory.set(job.id, job);
}

function forgetJob(id) {
  jobsMemory.delete(id);
}

function resolveWaiters(id, value) {
  const list = waiters.get(id);
  if (!list?.length) return;
  waiters.delete(id);
  list.forEach(({ resolve }) => resolve(value));
}

function waitForJob(id) {
  return new Promise((resolve, reject) => {
    const list = waiters.get(id) || [];
    list.push({ resolve, reject });
    waiters.set(id, list);
  });
}

async function persistJob(job) {
  rememberJob(job);
  if (canPersistPendingSends()) {
    await putPendingSend(job);
  }
}

async function patchJob(id, patch) {
  const current = jobsMemory.get(id) || (await getPendingSend(id));
  if (!current) return null;
  const next = {
    ...current,
    ...patch,
    updatedAt: Date.now(),
  };
  rememberJob(next);
  if (canPersistPendingSends()) {
    await putPendingSend(next);
  }
  return next;
}

/**
 * @param {(event: object) => void} listener
 * @returns {() => void}
 */
export function subscribePendingSends(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * @param {string|number} ticketId
 */
export async function getPendingVoiceJobsForTicket(ticketId) {
  const fromMemory = [...jobsMemory.values()].filter(
    (job) => String(job.ticketId) === String(ticketId) && job.status !== "sent" && job.status !== "cancelled"
  );
  if (fromMemory.length) {
    return fromMemory.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  }
  return listPendingSendsForTicket(ticketId).then((jobs) => {
    jobs.forEach(rememberJob);
    return jobs.filter((job) => job.status !== "sent" && job.status !== "cancelled");
  });
}

/**
 * Full job including Blob (for optimistic UI restore).
 * @param {string} id
 */
export async function getPendingVoiceJob(id) {
  if (jobsMemory.has(id)) return jobsMemory.get(id);
  const job = await getPendingSend(id);
  if (job) rememberJob(job);
  return job;
}

/**
 * Persist voice blob first, then process upload/POST on the global queue.
 * Resolves after IndexedDB write with `{ done }` — await `done` for upload/POST result.
 * @param {{
 *   id: string,
 *   ticketId: string|number,
 *   content?: string,
 *   quotedMessage?: { id?: number, content?: string, body?: string }|null,
 *   voiceBlob: Blob,
 *   voiceMimeType?: string,
 *   senderRemoteId?: number|null,
 * }} params
 * @returns {Promise<{ done: Promise<'sent'|'failed'|'cancelled'>, job: object }>}
 */
export async function enqueueVoiceSend(params) {
  const {
    id,
    ticketId,
    content = "",
    quotedMessage = null,
    voiceBlob,
    voiceMimeType,
    senderRemoteId = null,
  } = params;

  if (!id || ticketId == null || !voiceBlob || voiceBlob.size <= 0) {
    throw new Error("ویس برای صف ارسال نامعتبر است.");
  }

  const job = {
    id,
    ticketId: String(ticketId),
    content: content || "",
    quoted_message_id: quotedMessage?.id ?? null,
    quoted_content: quotedMessage?.content || quotedMessage?.body || null,
    voiceBlob,
    voiceMimeType: voiceMimeType || voiceBlob.type || "audio/webm",
    voiceSize: voiceBlob.size,
    status: "queued",
    progress: 0,
    errorMessage: null,
    uploadedAttachments: null,
    senderRemoteId,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  await persistJob(job);
  emit({ type: "queued", ticketId: job.ticketId, job: publicJobView(job) });

  const done = waitForJob(id);
  void pump();
  return { done, job: publicJobView(job) };
}

/**
 * A text message written while offline: kept on the device and sent when the connection is back.
 * @param {{ id: string, ticketId: string|number, content: string, quotedMessage?: object|null, senderRemoteId?: number|null }} params
 * @returns {Promise<{ done: Promise<'sent'|'failed'|'cancelled'>, job: object }>}
 */
export async function enqueueTextSend(params) {
  const { id, ticketId, content = "", quotedMessage = null, senderRemoteId = null } = params;
  if (!id || ticketId == null || !String(content).trim()) throw new Error("پیام برای صف ارسال نامعتبر است.");
  const job = {
    id,
    ticketId: String(ticketId),
    content,
    quoted_message_id: quotedMessage?.id ?? null,
    quoted_content: quotedMessage?.content || quotedMessage?.body || null,
    voiceBlob: null,
    voiceSize: 0,
    status: "queued",
    progress: 0,
    errorMessage: null,
    uploadedAttachments: null,
    senderRemoteId,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  await persistJob(job);
  emit({ type: "queued", ticketId: job.ticketId, job: publicJobView(job) });
  const done = waitForJob(id);
  void pump();
  return { done, job: publicJobView(job) };
}

const isOffline = () => typeof navigator !== "undefined" && navigator.onLine === false;

/** A send that never reached the server (no internet): not an error, the job waits for the connection. */
const isNetworkFailure = (err) => isOffline() || err instanceof TypeError || err?.name === "TypeError";

/**
 * @param {string} id
 */
export async function cancelPendingSend(id) {
  if (!id) return;
  const existing = jobsMemory.get(id);
  const ticketId = existing?.ticketId ?? null;
  const controller = controllers.get(id);
  if (controller) {
    try {
      controller.abort();
    } catch {
      // ignore
    }
  }
  forgetJob(id);
  await deletePendingSend(id);
  emit({ type: "cancelled", id, ticketId });
  resolveWaiters(id, "cancelled");
}

/**
 * @param {string} id
 * @returns {Promise<'sent'|'failed'|'cancelled'|null>}
 */
export async function retryPendingSend(id) {
  const job = jobsMemory.get(id) || (await getPendingSend(id));
  if (!job) return null;

  // If S3 upload already finished, retry only the message POST.
  const keepUploads = Array.isArray(job.uploadedAttachments) && job.uploadedAttachments.length > 0;
  const next = await patchJob(id, {
    status: "queued",
    progress: keepUploads ? 100 : 0,
    errorMessage: null,
    uploadedAttachments: keepUploads ? job.uploadedAttachments : null,
  });
  if (!next) return null;

  emit({ type: "queued", ticketId: next.ticketId, job: publicJobView(next) });
  const done = waitForJob(id);
  void pump();
  return done;
}

async function processJob(job) {
  if (!job?.id) return;
  if (controllers.has(job.id)) return;

  const ac = new AbortController();
  controllers.set(job.id, ac);

  try {
    let uploaded = Array.isArray(job.uploadedAttachments) ? job.uploadedAttachments : null;

    // support has no presigned upload: the voice file travels with the message (multipart, below)
    const viaMultipart = isSupportMode();

    const isText = !job.voiceBlob;

    if (!isText && !viaMultipart && !uploaded?.length) {
      const live = await patchJob(job.id, { status: "uploading", progress: 0, errorMessage: null });
      emit({
        type: "status",
        id: job.id,
        ticketId: job.ticketId,
        status: "uploading",
        progress: 0,
        job: publicJobView(live),
      });

      const file = new File([job.voiceBlob], voiceFileName(job.voiceMimeType || job.voiceBlob.type), {
        type: job.voiceMimeType || "audio/webm",
      });

      uploaded = await uploadFilesToS3([file], {
        signal: ac.signal,
        onOverallProgress: (percent) => {
          void patchJob(job.id, { progress: percent, status: "uploading" });
          emit({
            type: "progress",
            id: job.id,
            ticketId: job.ticketId,
            progress: percent,
            status: "uploading",
          });
        },
      });

      await patchJob(job.id, {
        uploadedAttachments: uploaded,
        progress: 100,
        status: "uploading",
      });
    }

    if (ac.signal.aborted) throw new UploadAbortedError();

    const posting = await patchJob(job.id, { status: "posting", progress: 100 });
    emit({
      type: "status",
      id: job.id,
      ticketId: job.ticketId,
      status: "posting",
      progress: 100,
      job: publicJobView(posting),
    });

    const body = { content: job.content || "" };
    if (job.quoted_message_id) body.quoted_message_id = job.quoted_message_id;
    if (job.quoted_content) body.quoted_content = job.quoted_content;
    if (!viaMultipart && !isText) body.uploaded_attachments = uploaded;

    let res;
    try {
      if (viaMultipart) {
        const files = isText
          ? []
          : [
              new File([job.voiceBlob], voiceFileName(job.voiceMimeType || job.voiceBlob.type), {
                type: job.voiceMimeType || "audio/webm",
              }),
            ];
        res = await postTicketMultipart(
          getApiUrl(`/tickets/${job.ticketId}`),
          {
            content: body.content,
            quotedMessageId: job.quoted_message_id,
            quotedContent: job.quoted_content,
            files,
          },
          {
            signal: ac.signal,
            onProgress: (percent) => {
              void patchJob(job.id, { progress: percent, status: "posting" });
              emit({ type: "progress", id: job.id, ticketId: job.ticketId, progress: percent, status: "posting" });
            },
          }
        );
      } else {
        res = await fetch(getApiUrl(`/tickets/${job.ticketId}`), {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
          signal: ac.signal,
        });
      }
    } catch (err) {
      if (
        err instanceof UploadAbortedError ||
        err?.name === "UploadAbortedError" ||
        err?.name === "AbortError"
      ) {
        throw new UploadAbortedError();
      }
      throw err;
    }

    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      const errMsg =
        mapAttachmentApiError(data, null) || toUserMessage(data?.message, "ارسال پیام ناموفق بود.");
      const failed = await patchJob(job.id, {
        status: "failed",
        errorMessage: errMsg,
        // Keep uploadedAttachments so retry can skip S3
        uploadedAttachments: uploaded,
      });
      emit({
        type: "failed",
        id: job.id,
        ticketId: job.ticketId,
        errorMessage: errMsg,
        job: publicJobView(failed),
      });
      showErrorToast(errMsg);
      resolveWaiters(job.id, "failed");
      return;
    }

    await patchJob(job.id, { status: "sent", progress: 100, errorMessage: null });
    forgetJob(job.id);
    await deletePendingSend(job.id);

    const firstAttachment = uploaded?.[0];
    publishLocalTicketListPatch(job.ticketId, {
      event: "new_message",
      last_message_content: job.content || null,
      sender_remote_id: job.senderRemoteId,
      last_message_attachment: isText
        ? null
        : firstAttachment
        ? {
            filename: firstAttachment.filename || firstAttachment.name || "voice",
            mimetype: firstAttachment.contentType || job.voiceMimeType || "audio/webm",
          }
        : { filename: "voice", mimetype: job.voiceMimeType || "audio/webm" },
    });

    emit({
      type: "sent",
      id: job.id,
      ticketId: job.ticketId,
      progress: 100,
    });
    resolveWaiters(job.id, "sent");
  } catch (err) {
    if (
      err instanceof UploadAbortedError ||
      err?.name === "UploadAbortedError" ||
      err?.name === "AbortError"
    ) {
      forgetJob(job.id);
      await deletePendingSend(job.id);
      emit({ type: "cancelled", id: job.id, ticketId: job.ticketId });
      resolveWaiters(job.id, "cancelled");
      return;
    }

    if (isNetworkFailure(err)) {
      // no internet: wait for it (pump resumes on the `online` event); not a failure, no toast
      const waiting = await patchJob(job.id, { status: "queued", errorMessage: null });
      emit({ type: "status", id: job.id, ticketId: job.ticketId, status: "queued", progress: waiting?.progress || 0, job: publicJobView(waiting) });
      waitingForNetwork = true;
      return;
    }

    const errMsg = toUserMessage(err?.message, isTextJob(job) ? "ارسال پیام ناموفق بود." : "آپلود فایل ناموفق بود.");
    const failed = await patchJob(job.id, {
      status: "failed",
      errorMessage: errMsg,
    });
    emit({
      type: "failed",
      id: job.id,
      ticketId: job.ticketId,
      errorMessage: errMsg,
      job: publicJobView(failed),
    });
    showErrorToast(errMsg);
    resolveWaiters(job.id, "failed");
  } finally {
    controllers.delete(job.id);
  }
}

async function pump() {
  if (pumping) return;
  if (isOffline()) return; // nothing can be sent now; the `online` event pumps again
  waitingForNetwork = false;
  pumping = true;
  try {
    // Prefer memory; hydrate incomplete jobs from IDB once if memory empty.
    if (jobsMemory.size === 0 && canPersistPendingSends()) {
      const stored = await listPendingSends();
      stored.forEach((job) => {
        if (job?.id && job.status !== "sent" && job.status !== "cancelled") {
          rememberJob(job);
        }
      });
    }

    // حلقه تا وقتی job جدید در حین پردازش اضافه شده باشد هم پوشش داده شود
    for (;;) {
      const candidates = [...jobsMemory.values()]
        .filter((job) => job.status === "queued" || job.status === "uploading" || job.status === "posting")
        .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));

      const next = candidates.find((job) => !controllers.has(job.id));
      if (!next) break;

      const live = jobsMemory.get(next.id);
      if (!live) break;
      if (live.status === "failed" || live.status === "sent" || live.status === "cancelled") {
        continue;
      }
      if (live.status === "uploading" || live.status === "posting") {
        await patchJob(live.id, { status: "queued" });
      }
      await processJob(jobsMemory.get(live.id) || live);
      if (waitingForNetwork) break;
    }
  } finally {
    pumping = false;
    const hasQueued = [...jobsMemory.values()].some(
      (job) =>
        (job.status === "queued" || job.status === "uploading" || job.status === "posting") &&
        !controllers.has(job.id)
    );
    if (hasQueued && !waitingForNetwork) {
      void pump();
    } else if (hasQueued && !isOffline()) {
      // the request failed although the browser thinks it is online (flaky network): try again shortly
      setTimeout(() => void pump(), 15000);
    }
  }
}

/**
 * Hydrate from IndexedDB and resume incomplete voice sends. Call once at app boot.
 */
export function bootstrapPendingSendQueue() {
  if (bootstrapped) return;
  bootstrapped = true;

  if (typeof window !== "undefined") {
    window.addEventListener("online", () => {
      void pump();
    });
  }

  void (async () => {
    try {
      const stored = await listPendingSends();
      for (const job of stored) {
        if (!job?.id) continue;
        if (job.status === "sent" || job.status === "cancelled") {
          await deletePendingSend(job.id);
          continue;
        }
        // After a hard reload, in-flight uploads must restart (XHR is gone).
        if (job.status === "uploading" || job.status === "posting") {
          job.status = "queued";
          job.progress = job.uploadedAttachments?.length ? 100 : 0;
          job.updatedAt = Date.now();
          await putPendingSend(job);
        }
        rememberJob(job);
      }
    } catch {
      // ignore hydrate errors
    }
    void pump();
  })();
}

export { publicJobView };
