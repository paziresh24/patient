/**
 * Apply a ticket_list_update WebSocket payload to the chats list state.
 */

import { publishLocalTicketListUpdate } from "../api/wsShared";
import { clearTicketLocallyRead, markTicketLocallyRead } from "./locallyReadTickets";
import { betaP24SenderEnabled } from "./betaP24Sender";

function getSenderRemoteId(update) {
  if (update?.sender_remote_id != null) return Number(update.sender_remote_id);
  const msg = update?.message;
  if (msg?.sender_remote_id != null) return Number(msg.sender_remote_id);
  if (msg?.user?.remote_id != null) return Number(msg.user.remote_id);
  return null;
}

function getMessageBody(message) {
  if (!message) return "";
  return message.body ?? message.content ?? "";
}

function getMessageAttachmentPreview(message) {
  const first = Array.isArray(message?.attachments) ? message.attachments[0] : null;
  if (!first) return null;
  return {
    filename: first.filename || first.name || null,
    mimetype: first.mimetype || null,
  };
}

function getLastListPreviewMessage(messages) {
  if (!Array.isArray(messages) || messages.length === 0) return null;
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const msg = messages[i];
    if (!msg || msg.system_event_type) continue;
    return msg;
  }
  return null;
}

function parseListTimestamp(value) {
  if (!value) return NaN;
  const ms = new Date(value).getTime();
  return Number.isNaN(ms) ? NaN : ms;
}

/** Prefer message timestamp over ticket.updated_at for list sorting/display. */
export function resolveListUpdatedAt(update) {
  const msg = update?.message;
  const fromMessage = msg?.created_at || msg?.createdAt || msg?.updated_at;
  if (fromMessage) return fromMessage;
  return update?.updated_at || new Date().toISOString();
}

function mergeListUpdatedAt(existingUpdatedAt, nextUpdatedAt, event) {
  if (event === "message_deleted") return nextUpdatedAt;
  const existingMs = parseListTimestamp(existingUpdatedAt);
  const nextMs = parseListTimestamp(nextUpdatedAt);
  if (Number.isNaN(nextMs)) return existingUpdatedAt || nextUpdatedAt;
  if (Number.isNaN(existingMs)) return nextUpdatedAt;
  return existingMs > nextMs ? existingUpdatedAt : nextUpdatedAt;
}

/**
 * Build a ticket_list_update payload (WS-compatible).
 * Omit fields that should not change existing list row values.
 */
export function buildTicketListUpdate(ticketId, options = {}) {
  const id = Number(ticketId);
  if (!id || Number.isNaN(id)) return null;

  const {
    event = "new_message",
    message = undefined,
    last_message_content: explicitContent = undefined,
    last_message_attachment: explicitAttachment = undefined,
    ticket_status = undefined,
    updated_at = undefined,
    sender_remote_id = undefined,
  } = options;

  const update = {
    type: "ticket_list_update",
    ticketId: id,
    event,
  };

  if (message !== undefined) update.message = message;

  if (explicitContent !== undefined) {
    update.last_message_content = explicitContent;
  } else if (message) {
    const body = getMessageBody(message);
    update.last_message_content = body.trim() ? body : null;
  }

  if (explicitAttachment !== undefined) {
    update.last_message_attachment = explicitAttachment;
  } else if (message) {
    update.last_message_attachment = getMessageAttachmentPreview(message);
  }

  const sender =
    sender_remote_id != null
      ? Number(sender_remote_id)
      : message?.sender_remote_id != null
        ? Number(message.sender_remote_id)
        : message?.user?.remote_id != null
          ? Number(message.user.remote_id)
          : null;
  if (sender != null && !Number.isNaN(sender)) {
    update.sender_remote_id = sender;
  }

  if (ticket_status != null) {
    update.ticket_status = Number(ticket_status);
  }

  update.updated_at =
    updated_at ||
    message?.created_at ||
    message?.createdAt ||
    message?.updated_at ||
    new Date().toISOString();

  return update;
}

/** Publish a local list patch (current user's actions or open-chat WS echo). */
export function publishLocalTicketListPatch(ticketId, options = {}) {
  const update = buildTicketListUpdate(ticketId, options);
  if (update) publishLocalTicketListUpdate(update);
}

export function publishTicketListUpdateFromMessage(ticketId, message, options = {}) {
  if (!ticketId) return;
  publishLocalTicketListPatch(ticketId, {
    ...options,
    message: message ?? undefined,
    last_message_content: message ? undefined : null,
    last_message_attachment: message ? undefined : null,
  });
}

export function publishTicketListUpdateFromMessages(ticketId, messages, options = {}) {
  if (!ticketId) return;
  const last = getLastListPreviewMessage(messages);
  if (last) {
    publishTicketListUpdateFromMessage(ticketId, last, options);
    return;
  }
  publishLocalTicketListPatch(ticketId, {
    ...options,
    last_message_content: null,
    last_message_attachment: null,
  });
}

export function isIncomingListUpdate(update, currentUserRemoteId) {
  if (currentUserRemoteId == null) return false;
  const senderId = getSenderRemoteId(update);
  if (senderId == null) return false;
  return senderId !== Number(currentUserRemoteId);
}

function getTicketRoleIds(ticket) {
  const ownerId =
    ticket?.owner?.remote_id != null
      ? Number(ticket.owner.remote_id)
      : ticket?.owner_id != null
        ? Number(ticket.owner_id)
        : null;
  const assigneeId =
    ticket?.assignee?.remote_id != null ? Number(ticket.assignee.remote_id) : null;
  return { ownerId, assigneeId };
}

function shouldIncrementUnread(ticket, update, currentUserRemoteId, isViewingTicket) {
  if (isViewingTicket) return false;
  if (update?.event !== "new_message") return false;
  if (!isIncomingListUpdate(update, currentUserRemoteId)) return false;

  const viewerId = Number(currentUserRemoteId);
  const { ownerId, assigneeId } = getTicketRoleIds(ticket);
  const isOwner = ownerId != null && viewerId === ownerId;
  const isAssignee = assigneeId != null && viewerId === assigneeId;
  if (!isOwner && !isAssignee) return false;

  const isPrivate = update.message?.private === true;
  if (isPrivate && isOwner) return false;

  return true;
}

export function applyTicketListUpdate(tickets, update, { currentTicketId, currentUserRemoteId } = {}) {
  if (!update || update.ticketId == null) return tickets;

  const ticketId = Number(update.ticketId);
  if (!ticketId || Number.isNaN(ticketId)) return tickets;

  const senderId = getSenderRemoteId(update);
  const isFromMe =
    currentUserRemoteId != null &&
    senderId != null &&
    Number(senderId) === Number(currentUserRemoteId);
  const isViewingTicket =
    currentTicketId != null && Number(currentTicketId) === ticketId;

  const existingIndex = tickets.findIndex((t) => Number(t.id) === ticketId);
  if (existingIndex === -1) {
    return tickets;
  }

  const existing = tickets[existingIndex];
  const event = update.event || "new_message";
  const resolvedUpdatedAt = resolveListUpdatedAt(update);

  const previewPatch = {
    updated_at: mergeListUpdatedAt(existing.updated_at, resolvedUpdatedAt, event),
  };

  if (update.last_message_content !== undefined) {
    previewPatch.first_message_content = update.last_message_content;
    previewPatch.last_message_content = update.last_message_content;
  }
  if (update.last_message_attachment !== undefined) {
    previewPatch.last_message_attachment = update.last_message_attachment;
  }
  if (senderId != null) {
    previewPatch.last_message_owner = isFromMe;
  }
  // فرستنده‌ی آخرین پیام برای پیشوند «پذیرش۲۴:» در فهرست
  if (betaP24SenderEnabled && event !== "message_deleted" && update.message) {
    const msg = update.message;
    previewPatch.last_message_sender_remote_id = senderId;
    previewPatch.last_message_auto_reply_kind = msg.auto_reply_kind ?? msg.autoReplyKind ?? null;
    previewPatch.last_message_created_at = msg.created_at ?? msg.createdAt ?? null;
  } else if (betaP24SenderEnabled && event === "message_deleted") {
    previewPatch.last_message_sender_remote_id = senderId;
    previewPatch.last_message_auto_reply_kind = null;
    previewPatch.last_message_created_at = null;
  }

  if (isViewingTicket) {
    previewPatch.seen = true;
    previewPatch.unread_count = 0;
  } else if (!isFromMe && update.event === "new_message") {
    previewPatch.seen = false;
  }

  if (update.ticket_status != null) {
    previewPatch.ticket_status = Number(update.ticket_status);
  }

  if (shouldIncrementUnread(existing, update, currentUserRemoteId, isViewingTicket)) {
    clearTicketLocallyRead(ticketId);
    previewPatch.unread_count = Math.max(0, Number(existing.unread_count) || 0) + 1;
  } else if (isViewingTicket) {
    previewPatch.unread_count = 0;
  }

  const next = tickets.map((t, index) =>
    index === existingIndex ? { ...t, ...previewPatch } : t
  );
  return next;
}

export function applyTicketUnreadReset(tickets, ticketId) {
  const id = Number(ticketId);
  if (!id || Number.isNaN(id)) return tickets;

  markTicketLocallyRead(id);

  return tickets.map((ticket) =>
    Number(ticket.id) === id
      ? { ...ticket, unread_count: 0, seen: true, marked_unread: false }
      : ticket
  );
}
