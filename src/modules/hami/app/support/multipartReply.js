/**
 * Support's way to send a reply with files: one multipart request to POST /tickets/:id
 * (the files go with the message and the server stores them), where Hami uploads each file to S3 first
 * and sends only its metadata. XMLHttpRequest, not fetch: upload progress and abort are what the bubble shows.
 */
import { UploadAbortedError } from "../api/attachments";

/**
 * @param {string} url
 * @param {{ content?: string, quotedMessageId?: string|number, quotedContent?: string, files?: File[] }} message
 * @param {{ signal?: AbortSignal, onProgress?: (percent: number) => void, onFileProgress?: (index: number, percent: number) => void }} [options]
 * @returns {Promise<{ ok: boolean, status: number, json: () => Promise<any> }>} like the Response fetch gives
 */
export function postTicketMultipart(url, message, options = {}) {
  const { signal, onProgress, onFileProgress } = options;
  const files = message.files || [];
  const form = new FormData();
  form.append("content", message.content || "");
  if (message.quotedMessageId) form.append("quoted_message_id", String(message.quotedMessageId));
  if (message.quotedContent) form.append("quoted_content", message.quotedContent);
  files.forEach((file) => form.append("attachments[]", file, file.name));

  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new UploadAbortedError());
      return;
    }
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.withCredentials = true;
    const onAbort = () => xhr.abort();
    signal?.addEventListener("abort", onAbort, { once: true });
    const done = () => signal?.removeEventListener("abort", onAbort);

    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable) return;
      const percent = Math.min(99, Math.round((event.loaded / event.total) * 100));
      onProgress?.(percent);
      // one request carries every file: they move together
      files.forEach((_, i) => onFileProgress?.(i, percent));
    };
    xhr.onload = () => {
      done();
      onProgress?.(100);
      files.forEach((_, i) => onFileProgress?.(i, 100));
      let body = null;
      try {
        body = JSON.parse(xhr.responseText);
      } catch {
        body = null;
      }
      resolve({ ok: xhr.status >= 200 && xhr.status < 300, status: xhr.status, json: async () => body ?? {} });
    };
    xhr.onerror = () => {
      done();
      reject(new TypeError("Network request failed"));
    };
    xhr.onabort = () => {
      done();
      reject(new UploadAbortedError());
    };
    xhr.send(form);
  });
}
