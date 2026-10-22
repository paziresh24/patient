/**
 * Plain-text push notification content (frontend).
 * Keep in sync with support-messaging-system-backend/src/utils/pushNotificationContent.js
 */

import { stripHtml } from "./stripHtml";

function getFileTypeFromAttachment(attachment) {
  if (!attachment) return "other";
  const name = attachment.filename || attachment.name || "";
  const mime = String(attachment.mimetype || "").toLowerCase();
  const ext = (name.split(".").pop() || "").toLowerCase();

  if (mime === "image/svg+xml") return "document";
  if (["jpg", "jpeg", "png", "gif", "bmp", "webp"].includes(ext) || mime.startsWith("image/")) {
    return "image";
  }
  if (["mp3", "wav", "ogg", "aac", "flac", "m4a", "webm"].includes(ext) || mime.startsWith("audio/")) {
    return "audio";
  }
  if (["mp4", "webm", "mov", "m4v", "ogv", "avi", "mkv"].includes(ext) || mime.startsWith("video/")) {
    return "video";
  }
  if (ext === "pdf" || mime.includes("pdf")) return "pdf";
  if (["zip", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "txt", "svg"].includes(ext)) {
    return "document";
  }
  return "other";
}

export function getAttachmentPreviewLabel(attachment) {
  switch (getFileTypeFromAttachment(attachment)) {
    case "image":
      return "تصویر";
    case "audio":
      return "پیام صوتی";
    case "video":
      return "ویدیو";
    case "pdf":
      return "فایل PDF";
    case "document":
      return "سند";
    default:
      return "فایل پیوست";
  }
}

export function buildTicketPushTag(ticketId) {
  return `hami-ticket-${Number(ticketId)}`;
}

export function getMessagePreviewFromUpdate(update) {
  const msg = update?.message;
  const raw =
    update?.last_message_content ||
    msg?.body ||
    msg?.content ||
    "";
  const text = stripHtml(raw);
  if (text) {
    return text.length > 140 ? `${text.slice(0, 137)}…` : text;
  }

  const attachment =
    update?.last_message_attachment ||
    (Array.isArray(msg?.attachments) ? msg.attachments[0] : null);
  if (attachment) {
    return getAttachmentPreviewLabel(attachment);
  }

  return null;
}

export function buildSenderTitleFromUpdate(update) {
  const msg = update?.message;
  const name =
    msg?.user?.full_name ||
    [msg?.user?.name, msg?.user?.family].filter(Boolean).join(" ").trim() ||
    msg?.sender_name ||
    "";
  return stripHtml(name) || "پیام جدید";
}

export function buildSenderTitleFromMessage(message) {
  const name =
    message?.user?.full_name ||
    [message?.user?.name, message?.user?.family].filter(Boolean).join(" ").trim() ||
    message?.sender_name ||
    "";
  return stripHtml(name) || "پیام جدید";
}

export function getMessagePreviewFromMessage(message) {
  const raw = message?.body || message?.content || message?.text || "";
  const text = stripHtml(raw);
  if (text) {
    return text.length > 140 ? `${text.slice(0, 137)}…` : text;
  }

  const attachment = Array.isArray(message?.attachments) ? message.attachments[0] : null;
  if (attachment) {
    return getAttachmentPreviewLabel(attachment);
  }

  return null;
}

export function formatMergedNotificationBody({ senderName, preview, ticketTitle, unreadCount }) {
  const lines = [];
  const count = Number(unreadCount) || 1;
  const name = stripHtml(senderName);
  const previewText = stripHtml(preview);

  if (count > 1) {
    lines.push(`${count} پیام جدید`);
  }

  if (name) {
    lines.push(name);
  }

  if (previewText) {
    lines.push(previewText);
  } else if (count === 1) {
    lines.push("پیام جدید");
  }

  // سازگاری با payloadهای قدیمی که هنوز ticketTitle در body می‌آید
  const legacySubtitle = stripHtml(ticketTitle);
  if (legacySubtitle && !name && !previewText) {
    lines.push(legacySubtitle);
  }

  return lines.join("\n");
}

export function buildTicketNotificationTitle(ticketTitle) {
  return stripHtml(ticketTitle) || "پیام جدید";
}

export function buildInAppNotificationPayload({
  ticketId,
  title,
  body,
  senderName = null,
  ticketTitle = null,
  icon = undefined,
  url = undefined,
}) {
  const id = Number(ticketId);
  const resolvedTitle = buildTicketNotificationTitle(title || ticketTitle);
  return {
    title: resolvedTitle,
    body: stripHtml(body) || "پیام جدید",
    senderName: senderName ? stripHtml(senderName) : null,
    ticketTitle: ticketTitle ? stripHtml(ticketTitle) : null,
    icon,
    tag: buildTicketPushTag(id),
    url: url || `/chats/${id}`,
    ticketId: id,
  };
}
