import { getApiUrl } from "../api/client";

const FEEDBACK_CHANGE_WINDOW_MINUTES = 15;
const FEEDBACK_MESSAGE_AGE_DAYS = 3;

/** کلید ایموجی لایک (دابل‌تاپ موبایل — مشابه تلگرام) */
export const DOUBLE_TAP_LIKE_EMOJI = "approve";
export const DOUBLE_TAP_LIKE_CHAR = "👍";

/**
 * آیا کاربر می‌تواند واکنش ثبت‌شده را ویرایش کند؟ (همان محدودیت ۱۵ دقیقه‌ای بکند)
 */
export function canChangeMessageFeedback(message) {
  if (!message?.feedback_emoji) return true;
  if (!message.feedback_updated_at) {
    return message.can_change_feedback === true;
  }

  const feedbackTime = new Date(message.feedback_updated_at);
  if (Number.isNaN(feedbackTime.getTime())) {
    return message.can_change_feedback === true;
  }

  const diffMinutes = (Date.now() - feedbackTime.getTime()) / (1000 * 60);
  return diffMinutes <= FEEDBACK_CHANGE_WINDOW_MINUTES;
}

/**
 * آیا پیام هنوز در بازهٔ ۳ روزهٔ مجاز برای ثبت واکنش است؟
 */
export function isMessageWithinFeedbackWindow(message) {
  if (!message?.created_at) return false;

  const msgDate = new Date(message.created_at);
  if (Number.isNaN(msgDate.getTime())) return false;

  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - FEEDBACK_MESSAGE_AGE_DAYS);
  return msgDate >= cutoff;
}

export function deriveCanChangeFeedback(feedbackUpdatedAt) {
  if (!feedbackUpdatedAt) return false;
  const feedbackTime = new Date(feedbackUpdatedAt);
  if (Number.isNaN(feedbackTime.getTime())) return false;
  const diffMinutes = (Date.now() - feedbackTime.getTime()) / (1000 * 60);
  return diffMinutes <= FEEDBACK_CHANGE_WINDOW_MINUTES;
}

/**
 * آیا بیننده می‌تواند روی این پیام بازخورد (لایک/ایموجی) ثبت کند؟
 */
export function canSubmitMessageFeedback(message, ticket, { isMine = false } = {}) {
  if (!message?.id || !ticket) return false;
  if (isMine || message.isOptimistic) return false;

  const viewerId = Number(ticket.viewer_remote_id ?? 0);
  const ownerId =
    ticket.owner?.remote_id != null ? Number(ticket.owner.remote_id) : null;
  const assigneeId =
    ticket.assignee?.remote_id != null ? Number(ticket.assignee.remote_id) : null;
  const isOwnerOrAssignee =
    (ownerId != null && viewerId === ownerId) ||
    (assigneeId != null && viewerId === assigneeId);

  if (!isOwnerOrAssignee || !isMessageWithinFeedbackWindow(message)) return false;
  if (!message.feedback_emoji) return true;
  return canChangeMessageFeedback(message);
}

export async function submitMessageFeedback(
  messageId,
  emojiKey = DOUBLE_TAP_LIKE_EMOJI
) {
  return fetch(getApiUrl(`/messages/${messageId}/feedback`), {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ emoji: emojiKey }),
  });
}
