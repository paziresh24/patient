import { ENV } from "../env";
import { useEffect, useRef, Fragment, useMemo, useState, useCallback, memo, forwardRef, useImperativeHandle } from "react";
import { betaQuickReplyEnabled } from "../utils/betaQuickReply";
import { betaP24SenderEnabled, isPaziresh24SystemMessage } from "../utils/betaP24Sender";
import { betaCompactTopEnabled, useNarrowScreen } from "../utils/betaCompactTop";
import P24Collapsible from "./P24Collapsible";
import { attributePatientIntakeToOwner } from "../utils/betaP24Sender";
import VoiceCallMessage from "../voiceCall/VoiceCallMessage";
import { isVoiceCallSystemMessage } from "../api/voiceCall";
import VoiceCallBubble from "../voiceCall/VoiceCallBubble";
import SystemMessageIcon, { PATHS as SYSTEM_ICON_PATHS } from "./SystemMessageIcon";
import { isHealthRecordAccessMessage, moveHealthRecordItem, removeHealthRecordItem } from "../api/healthRecord";
import HealthRecordAccessCard from "./healthRecord/HealthRecordAccessCard";
import HealthRecordShareCard from "./healthRecord/HealthRecordShareCard";
import { isItemShareMessage } from "../api/healthRecordShare";
import { HealthRecordFileLine, MoveToFolderSheet } from "./healthRecord/HealthRecordBits";
import { useHealthRecordGallery } from "./healthRecord/HealthRecordGallery";
import { recordItemForMessage, refreshHealthRecord, useHealthRecord } from "./healthRecord/useHealthRecord";
import { createPortal } from "react-dom";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Modal } from "@mantine/core";
import MessageAttachments from "./MessageAttachments";
import MessageFeedback, { MessageReactionBar } from "./MessageFeedback";
import UserAvatar from "./UserAvatar";
import { formatMessageBody, extractLinkButtons } from "../utils/formatMessageBody";
import { getPazireshAvatarUrl } from "../utils/pazireshAvatarUrl";
import { useChatRecoverySagaLink } from "../hooks/useChatRecoverySagaLink";
import { isChatRecoverySagaUrl } from "../utils/chatRecoverySaga";
import { useUserProfileModal } from "../context/UserProfileModalContext";
import { findUserRemoteIdByDisplayName } from "../api/profile";
import { showErrorToast, showSuccessToast } from "../utils/notifications";
import {
  canChangeMessageFeedback,
  canSubmitMessageFeedback,
  DOUBLE_TAP_LIKE_CHAR,
  DOUBLE_TAP_LIKE_EMOJI,
  isMessageWithinFeedbackWindow,
  submitMessageFeedback,
} from "../utils/messageFeedback";
import {
  ensureConnection,
  getConnectionStatus,
  notifyConnectionRestored,
  reconnectConnection,
  registerReconnectHandler,
  setConnectionSyncing,
  subscribeToConnectionStatus,
} from "../api/wsShared";
import { loadTicketsSidebarCacheFromStorage } from "../utils/ticketsSidebarLocalCache";
import { getWebSocketUrl, apiFetch } from "../api/client";
import { blockUser as blockUserApi } from "../api/blockUser";
import { buildReportMessagePayload, reportMessage } from "../api/reportMessage";
import {
  BLOCK_DURATION_PRESETS,
  DEFAULT_BLOCK_DURATION_PRESET_ID,
} from "../constants/blockReasons";
import {
  getViolationReasonByReportCode,
  VIOLATION_REASONS,
} from "../constants/violationReasons";
import { ViolationDurationPicker } from "./BlockUserForm";
import ViolationCompanionAction from "./ViolationCompanionAction";
import ReportViolationIcon from "./icons/ReportViolationIcon";
import ViolationModalHeader from "./ViolationModalHeader";
import ViolationReasonList from "./ViolationReasonList";
import ViolationModalActions from "./ViolationModalActions";
import AppSheetModal from "./AppSheetModal";
import "../styles/app-sheet-modal.css";
import "./ViolationActionModal.css";
import {
  parseQuickChatParts,
  findLatestEasybookActionPart,
  getEasybookPaymentStatus,
  isEasybookPaymentTriggerSlug,
  stripQuickChatTokensForDisplay,
} from "../utils/easybookPayment";
import { isBrowserOffline } from "../utils/offline";
import { formatPersianDateSmart } from "../utils/persianDate.js";
import { copyMessageTextsToClipboard } from "../utils/copyMessageText";
import {
  downloadMessageAttachment,
  getAttachmentDownloadName,
  getDownloadableAudioAttachments,
} from "../utils/attachmentDownload";
import EmptyChatStarter from "./EmptyChatStarter";
import ErrorState from "./ErrorState";
import { getPaziresh24LinkPreview } from "../utils/paziresh24LinkPreview";
import "./MessageList.css";
import { toUserMessage } from "../utils/userMessage";

// یادآوری بازگشت بیمار — کمکی‌های پیام تعاملی (گزینه‌های quickchat-action درون پیام سامانه)
// برچسب دکمه‌ها «۱) یک هفته دیگر» است — شماره را برای نشان مجزا جدا می‌کند
const QUICKCHAT_LABEL_NUMBER_RE = /^(\d+|[۰-۹]+)\)\s*/;
function splitQuickChatLabel(label) {
  const text = String(label || "");
  const m = text.match(QUICKCHAT_LABEL_NUMBER_RE);
  return m ? { number: m[1], text: text.slice(m[0].length) } : { number: null, text };
}
// آیکون فقط جایی که واقعاً چیزی اضافه می‌کند؛ برای گزینه‌های ساده‌ی بازه‌ی زمانی هیچ‌آیکونی نیست
function quickChatOptionIcon(labelText) {
  if (/نیازی نیست/.test(labelText)) return "ban";
  if (/خودم زمان/.test(labelText)) return "clock";
  return null;
}
// پیام سؤال، بعد از پاسخ، با یک نشانه‌ی کوچک در انتهای متن ویرایش می‌شود تا هم بعد از
// رفرش هم زنده، گزینه‌ی انتخاب‌شده را برجسته و بقیه را غیرفعال نشان دهد — نه فقط حدسِ محلی.
const RV_RESOLVED_RE = /\n?@rv-resolved\s*(\{[^}]*\})\s*$/;
function extractResolvedMarker(text) {
  const source = String(text || "");
  const m = source.match(RV_RESOLVED_RE);
  if (!m) return { text: source, resolvedN: undefined, isResolved: false };
  let n;
  try {
    const parsed = JSON.parse(m[1]);
    n = parsed && typeof parsed.n === "number" ? parsed.n : undefined;
  } catch {
    n = undefined;
  }
  return { text: source.slice(0, m.index), resolvedN: n, isResolved: true };
}

/** لاگ تشخیص مالکیت پیام‌ها: در dev با ?debug=message در URL فعال می‌شود */
const DEBUG_MESSAGE_OWNERSHIP =
  ENV.DEV &&
  typeof window !== "undefined" &&
  window.location.search.includes("debug=message");

/** آیدی فرستندهٔ پاسخ‌های اتوماتیک (ربات حامی) – برای استایل متمایز در فرانت */
const AUTO_REPLY_SENDER_REMOTE_ID = 20144525;

function isMobileMessageInteraction() {
  if (typeof window === "undefined") return false;
  if (window.Capacitor?.isNativePlatform?.()) return true;
  return window.matchMedia("(max-width: 768px)").matches;
}

const MESSAGE_LONG_PRESS_MS = 500;
const MESSAGE_LONG_PRESS_MOVE_TOLERANCE = 10;
const ACTIONS_MENU_VIEWPORT_PADDING = 8;
const ACTIONS_MENU_ITEM_HEIGHT = 44;
/** جلوگیری از کلیک/لمس ghost بعد از باز شدن منو (موبایل ~300ms) */
const ACTIONS_MENU_GHOST_CLICK_MS = 450;

function getActionsMenuAnchors(clientX, clientY) {
  if (isMobileMessageInteraction()) {
    return { anchorX: null, anchorY: null };
  }
  return {
    anchorX: typeof clientX === "number" ? clientX : null,
    anchorY: typeof clientY === "number" ? clientY : null,
  };
}

function getClosedActionsMenuState() {
  return { message: null, rect: null, anchorX: null, anchorY: null };
}

function computeActionsMenuFixedStyle({
  anchorX,
  anchorY,
  bubbleRect,
  menuEstWidth,
  menuEstHeight,
  padding = ACTIONS_MENU_VIEWPORT_PADDING,
}) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  if (anchorX != null && anchorY != null) {
    let left = anchorX;
    let top = anchorY;

    if (left + menuEstWidth > vw - padding) {
      left = Math.max(padding, vw - padding - menuEstWidth);
    }
    if (left < padding) left = padding;

    if (top + menuEstHeight > vh - padding) {
      top = Math.max(padding, vh - padding - menuEstHeight);
    }
    if (top < padding) top = padding;

    return {
      position: "fixed",
      top,
      left,
      right: "auto",
      bottom: "auto",
    };
  }

  if (!bubbleRect) {
    return { position: "fixed", top: padding, left: padding, right: "auto", bottom: "auto" };
  }

  const spaceBelow = vh - bubbleRect.bottom;
  const openDown = spaceBelow >= menuEstHeight + padding;
  let top = openDown ? bubbleRect.bottom + padding : undefined;
  let bottom = openDown ? undefined : vh - bubbleRect.top + padding;
  if (openDown) {
    const maxTop = vh - padding - menuEstHeight;
    if (top > maxTop) top = Math.max(padding, maxTop);
  } else {
    bottom = Math.min(bottom, vh - padding - menuEstHeight);
  }

  const menuLeftEdge = bubbleRect.right - menuEstWidth;
  const keepRight = menuLeftEdge >= padding;
  const right = keepRight ? vw - bubbleRect.right : undefined;
  const left = keepRight ? "auto" : padding;

  return {
    position: "fixed",
    top,
    bottom,
    right,
    left,
  };
}

/** آیا کلیک/لمس روی این هدف نباید منوی اکشن پیام را باز کند؟ */
function shouldSkipActionsMenuForEventTarget(target, purpose = "gesture") {
  if (!target?.closest) return false;

  const interactiveSelector = [
    ".image-gallery-download-btn",
    ".attachment-error-retry-btn",
    ".attachment-error-download-btn",
    ".attachment-error-to-text-btn",
    ".time-info-icon",
    ".message-status-failed",
    ".message-feedback__trigger",
    ".forwarded-message__source-link",
    ".forwarded-message__profile-link",
    ".image-gallery-item.is-openable",
    ".video-thumbnail-button",
    ".compact-voice-player",
    ".audio-player-with-actions",
    ".audio-attachment",
    ".doc-card-link",
    ".message-item__quickchat-action-btn",
  ].join(", ");

  if (target.closest(interactiveSelector)) {
    return true;
  }

  if (purpose !== "menu" && target.closest(".message-item__attachments")) {
    return !isMobileMessageInteraction();
  }

  if (
    target.closest(
      "a, button, textarea, input, [role='button'], [role='link']"
    )
  ) {
    return true;
  }

  return false;
}

/** پیام متنی کوتاه تک‌خطی (مثل «سلام») — زمان و تیک در همان خط */
function isShortMessageText(text) {
  if (!text || typeof text !== "string") return false;
  const trimmed = text.trim();
  if (!trimmed || trimmed.includes("\n")) return false;
  if (/\[QUOTE_|@\[|https?:\/\//i.test(trimmed)) return false;
  return trimmed.length <= 56;
}

const NON_IMAGE_ATTACHMENT_EXTENSIONS = ["heic", "heif", "svg"];
const NON_IMAGE_ATTACHMENT_MIMES = ["image/heic", "image/heif", "image/heic-sequence", "image/heif-sequence", "image/svg+xml"];

function isImageAttachment(att) {
  if (!att) return false;
  const mime = att.mimetype ? String(att.mimetype).toLowerCase() : "";
  if (mime && NON_IMAGE_ATTACHMENT_MIMES.includes(mime)) return false;
  if (mime && mime.startsWith("image/")) return true;
  if (mime && (mime.startsWith("audio/") || mime.startsWith("video/"))) return false;

  let filename = att.name || att.filename || "";
  try {
    if (filename.startsWith("http")) {
      filename = new URL(filename).pathname.split("/").pop() || filename;
    }
  } catch {
    // keep filename
  }
  const extension = (filename.split(".").pop() || "").toLowerCase();
  if (NON_IMAGE_ATTACHMENT_EXTENSIONS.includes(extension)) return false;
  return ["jpg", "jpeg", "png", "gif", "bmp", "webp"].includes(extension);
}

function isImageOnlyAttachments(attachments) {
  return Array.isArray(attachments) && attachments.length > 0 && attachments.every(isImageAttachment);
}

function isVideoAttachment(att) {
  if (!att) return false;
  const mime = att.mimetype ? String(att.mimetype).toLowerCase() : "";
  if (mime && mime.startsWith("audio/")) return false;
  if (mime && mime.startsWith("video/")) return true;

  let filename = att.name || att.filename || "";
  try {
    if (filename.startsWith("http")) {
      filename = new URL(filename).pathname.split("/").pop() || filename;
    }
  } catch {
    // keep filename
  }
  const extension = (filename.split(".").pop() || "").toLowerCase();
  if (extension === "webm") return false;
  return ["mp4", "mov", "m4v", "ogv", "avi", "mkv"].includes(extension);
}

function isVideoOnlyAttachments(attachments) {
  return (
    Array.isArray(attachments) &&
    attachments.length === 1 &&
    isVideoAttachment(attachments[0])
  );
}

/**
 * Grouping, sender-info, and date-separator helpers
 * (lightweight versions inspired by the old support MessageList.js)
 */
function getSenderId(msg) {
  if (!msg) return null;
  if (msg.sender_remote_id != null) return Number(msg.sender_remote_id);
  if (msg.user?.remote_id != null) return Number(msg.user.remote_id);
  return null;
}

function isAutoReplyMessage(msg) {
  const id = getSenderId(msg);
  return id != null && Number(id) === AUTO_REPLY_SENDER_REMOTE_ID;
}

const STATIC_AUTO_REPLY_KINDS = new Set([
  "static",
  "conversation_start",
  "no_response",
  "quick_chat_start",
]);

/**
 * دستیار هوشمند در برابر پاسخ اتوماتیک ثابت.
 * @returns {boolean|null} true=smart, false=auto, null=هنوز مشخص نیست (جلسهٔ intake لود نشده)
 */
function isSmartIntakeMessage(msg, options = {}) {
  if (!isAutoReplyMessage(msg)) return false;
  const rawKind = String(msg?.auto_reply_kind ?? msg?.autoReplyKind ?? "")
    .trim()
    .toLowerCase();
  // «system» (پیام سامانه، از سرور) برای این تشخیص مثل پیام بی‌نوع است تا ظاهر قبلی عوض نشود
  const kind = rawKind === "system" || rawKind === "patient_intake" || rawKind === "intake_assistant" ? "" : rawKind;
  if (kind === "smart_intake" || kind === "smart-intake") return true;
  if (STATIC_AUTO_REPLY_KINDS.has(kind)) return false;

  // Untagged bot message: DB may omit auto_reply_kind while WS includes it.
  if (!kind) {
    const prefer = options.preferSmartIntakeForUntaggedBot;
    // Session not resolved yet — avoid flashing «پاسخ اتوماتیک» → «دستیار هوشمند».
    if (prefer == null) return null;

    // When an intake session exists, split by time so earlier static auto-replies
    // stay green even if their kind was omitted from the API.
    const sessionAt = options.intakeSessionCreatedAt;
    const msgAt = msg?.created_at ?? msg?.createdAt;
    if (prefer === true && sessionAt != null && msgAt != null) {
      const sessionMs = new Date(sessionAt).getTime();
      const msgMs = new Date(msgAt).getTime();
      if (!Number.isNaN(sessionMs) && !Number.isNaN(msgMs)) {
        // Small skew tolerance: session may be created slightly after the first reply.
        return msgMs >= sessionMs - 5000;
      }
    }

    return prefer === true;
  }
  return false;
}

function getSmartIntakeBadgeLabel(ticket) {
  const name =
    ticket?.assignee?.full_name ||
    ticket?.assignee?.name ||
    ticket?.assignee?.display_name ||
    null;
  const trimmed = name && String(name).trim() ? String(name).trim() : null;
  return trimmed ? `دستیار هوشمند ${trimmed}` : "دستیار هوشمند پزشک";
}

/**
 * منطق تشخیص «پیام مال کاربر فعلی است یا نه»
 * دقیقا مشابه فرانت قدیمی:
 * currentUser.remote_id === content.user.remote_id
 * با یک بهبود کوچک برای WebSocket که فقط sender_remote_id دارد.
 */
function isMessageFromCurrentUser(msg, inferredCurrentUserId) {
  if (!msg || msg.system) return false;

  // 1) اگر بکند گفته این پیام از کاربر فعلی است، به آن اعتماد می‌کنیم
  if (msg.is_current_user_owner === true) return true;

  // 2) اگر توانسته‌ایم remote_id کاربر فعلی را استنتاج کنیم، با sender مقایسه کن
  if (inferredCurrentUserId == null) return false;
  const senderId = getSenderId(msg);
  if (senderId == null) return false;
  return Number(senderId) === Number(inferredCurrentUserId);
}

function messageShowsReportPrompt(message, isMine) {
  if (isMine || !message?.id || message.system) return false;
  if (message.offensive_content_detected === false) return false;
  return message.show_report_prompt === true || message.offensive_content_detected === true;
}

function shouldGroupMessages(current, previous) {
  if (!current || !previous) return false;
  if (current.system || previous.system) return false;

  const currentSenderId = getSenderId(current);
  const previousSenderId = getSenderId(previous);
  if (currentSenderId == null || previousSenderId == null) return false;
  if (currentSenderId !== previousSenderId) return false;

  if (!current.created_at || !previous.created_at) return false;
  const currentTime = new Date(current.created_at).getTime();
  const previousTime = new Date(previous.created_at).getTime();
  if (Number.isNaN(currentTime) || Number.isNaN(previousTime)) return false;

  const diff = currentTime - previousTime;
  // Group messages from same sender within 5 minutes
  return diff > 0 && diff < 5 * 60 * 1000;
}

function shouldShowSenderInfo(current, previous) {
  if (!current) return false;
  // Always show for the first message
  if (!previous) return true;
  // Always show for system messages
  if (current.system) return true;

  const currentSenderId = getSenderId(current);
  const previousSenderId = getSenderId(previous);

  if (currentSenderId != null && previousSenderId != null) {
    return currentSenderId !== previousSenderId;
  }

  const currentName = current.user?.full_name || current.user?.name || "";
  const previousName = previous.user?.full_name || previous.user?.name || "";
  return currentName !== previousName;
}

function shouldShowDateSeparator(current, previous) {
  if (!current) return false;
  if (!previous) return true;
  if (!current.created_at || !previous.created_at) return false;

  const currentDate = new Date(current.created_at);
  const previousDate = new Date(previous.created_at);
  if (Number.isNaN(currentDate.getTime()) || Number.isNaN(previousDate.getTime()))
    return false;

  return currentDate.toDateString() !== previousDate.toDateString();
}

function formatDateLabel(dateInput) {
  if (!dateInput) return "";
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return "";

  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);

  const sameDay = (a, b) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();

  if (sameDay(d, today)) return "امروز";
  if (sameDay(d, yesterday)) return "دیروز";
  return formatPersianDateSmart(d);
}

function DateSeparator({ date }) {
  const label = formatDateLabel(date);
  if (!label) return null;

  return (
    <div className="message-date-separator">
      <div className="message-date-separator__line" />
      <span className="message-date-separator__text">{label}</span>
      <div className="message-date-separator__line" />
    </div>
  );
}

/** Quoted message block – matches old front QuotedMessage (class="quoted-message") */
function QuotedMessage({ quotedMessage, onQuoteClick, onSagaLinkClick, depth = 0 }) {
  if (!quotedMessage) return null;
  if (depth > 3) return null;

  const handleClick = (e) => {
    const linkEl = e.target.closest("a[href]");
    if (linkEl && onSagaLinkClick?.(e, linkEl.getAttribute("href"))) return;
    e.stopPropagation();
    if (onQuoteClick && quotedMessage.id) onQuoteClick(quotedMessage.id);
  };

  const content = stripQuickChatTokensForDisplay(
    quotedMessage.content ?? quotedMessage.body ?? "",
    { htmlLabels: true }
  );
  const formattedContent = formatMessageBody(content);

  const quotedUserName = quotedMessage.sender_name || quotedMessage.user?.full_name || quotedMessage.user?.name || "کاربر";

  return (
    <div
      className={`quoted-message ${depth > 0 ? "quoted-message-nested" : ""} ${!quotedMessage.id ? "quoted-message-no-link" : ""}`}
      onClick={handleClick}
    >
      <div className="quoted-message-header">
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          className="quoted-message-icon"
        >
          <path d="M3 21c3 0 7-1 7-8V5c0-1.25-.756-2.017-2-2H4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2 1 0 1 0 1 1v1c0 1-1 2-2 2s-1 .008-1 1.031V20c0 1 0 1 1 1z" />
          <path d="M15 21c3 0 7-1 7-8V5c0-1.25-.757-2.017-2-2h-4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2h.75c0 2.25.25 4-2.75 4v3c0 1 0 1 1 1z" />
        </svg>
        <span className="quoted-message-sender">
          {quotedUserName}
        </span>
        {quotedMessage.deleted && <span className="quoted-message-deleted">(حذف شده)</span>}
      </div>
      <div
        className={`quoted-message-content ${depth === 0 ? "quoted-message-content-main" : "quoted-message-content-nested"}`}
        dangerouslySetInnerHTML={{ __html: formattedContent }}
      />
    </div>
  );
}

/** بازارسال‌شده — هدر بالای پیام */
function canViewForwardedSource(forwardedFrom) {
  if (!forwardedFrom?.ticket_id || forwardedFrom.source_deleted) return false;
  if (forwardedFrom.source_accessible === false) return false;
  if (forwardedFrom.source_accessible === true) return true;
  const cached = loadTicketsSidebarCacheFromStorage({ allowStale: true });
  return (
    cached?.tickets?.some((ticket) => Number(ticket.id) === Number(forwardedFrom.ticket_id)) ??
    false
  );
}

/** شناسه فرستندهٔ پیام مبدأ برای باز کردن پروفایل */
function resolveForwardedSenderRemoteId(forwardedFrom, ticket) {
  if (!forwardedFrom) return null;
  const raw =
    forwardedFrom.sender_remote_id ??
    forwardedFrom.senderRemoteId ??
    forwardedFrom.forwarded_from_sender_remote_id ??
    forwardedFrom.user?.remote_id ??
    forwardedFrom.sender?.remote_id;
  if (raw != null && raw !== "") {
    const id = Number(raw);
    if (Number.isFinite(id) && id > 0) return id;
  }

  const senderName = String(forwardedFrom.sender_name || "").trim();
  if (!senderName || !ticket) return null;

  const participants = [ticket.owner, ticket.assignee].filter(Boolean);
  for (const participant of participants) {
    const remoteId = participant.remote_id;
    if (remoteId == null) continue;
    const labels = [participant.full_name, participant.name]
      .filter(Boolean)
      .map((value) => String(value).trim());
    if (
      labels.some(
        (label) =>
          label === senderName ||
          label.includes(senderName) ||
          senderName.includes(label)
      )
    ) {
      return Number(remoteId);
    }
  }

  return null;
}

function ForwardedSourceIcon({ className = "" }) {
  return (
    <svg
      className={className}
      width="13"
      height="13"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <polyline points="14 9 9 4 4 9" />
      <path d="M20 20h-7a4 4 0 0 1-4-4V4" />
    </svg>
  );
}

function ForwardedProfileLabel({ senderName, senderRemoteId, avatarUrl }) {
  return (
    <>
      <span className="forwarded-message__prefix">بازارسال‌شده از </span>
      <span className="forwarded-message__sender-avatar" aria-hidden>
        <UserAvatar
          remoteId={senderRemoteId ?? undefined}
          fullName={senderName}
          avatarUrl={avatarUrl ?? undefined}
          style={{ width: "100%", height: "100%" }}
        />
      </span>
      <span className="forwarded-message__name">{senderName}</span>
    </>
  );
}

function ForwardedMessageBlock({ forwardedFrom, ticket, avatarImages, onSourceClick, onProfileClick }) {
  if (!forwardedFrom) return null;

  const senderName = forwardedFrom.sender_name || "کاربر";
  const senderRemoteId = resolveForwardedSenderRemoteId(forwardedFrom, ticket);
  const senderAvatarUrl =
    senderRemoteId != null && avatarImages ? avatarImages[senderRemoteId] : null;
  const canOpenProfile = typeof onProfileClick === "function";
  const canGoToSource =
    canViewForwardedSource(forwardedFrom) && typeof onSourceClick === "function";

  const handleProfileClick = (e) => {
    e.stopPropagation();
    e.preventDefault();
    if (!canOpenProfile) return;
    onProfileClick(forwardedFrom, ticket);
  };

  const handleSourceClick = (e) => {
    e.stopPropagation();
    e.preventDefault();
    if (!canGoToSource) return;
    onSourceClick(forwardedFrom.ticket_id, forwardedFrom.message_id);
  };

  return (
    <div className="forwarded-message">
      <div className="forwarded-message__header">
        {canGoToSource && (
          <button
            type="button"
            className="forwarded-message__source-link"
            onClick={handleSourceClick}
            aria-label="رفتن به پیام مبدأ"
            title="رفتن به پیام مبدأ"
          >
            <ForwardedSourceIcon className="forwarded-message__source-icon" />
          </button>
        )}
        {canOpenProfile ? (
          <button
            type="button"
            className="forwarded-message__profile-link"
            onClick={handleProfileClick}
            onPointerDown={(e) => e.stopPropagation()}
            aria-label={`مشاهده پروفایل ${senderName}`}
          >
            <ForwardedProfileLabel
              senderName={senderName}
              senderRemoteId={senderRemoteId}
              avatarUrl={senderAvatarUrl}
            />
          </button>
        ) : (
          <span className="forwarded-message__label">
            <ForwardedProfileLabel
              senderName={senderName}
              senderRemoteId={senderRemoteId}
              avatarUrl={senderAvatarUrl}
            />
          </span>
        )}
      </div>
      {forwardedFrom.source_deleted && (
        <span className="forwarded-message__note"> (پیام اصلی در دسترس نیست)</span>
      )}
    </div>
  );
}

/** 
 * نمایش زمان پیام:
 * - امروز: فقط ساعت و دقیقه (HH:mm)
 * - روزهای قبل در همان سال: ساعت و دقیقه + روز و ماه
 * - سال‌های قبل: ساعت و دقیقه + روز، ماه و سال
 */
function formatRelativeTime(isoDate) {
  if (!isoDate) return "";
  try {
    const d = new Date(isoDate);
    if (Number.isNaN(d.getTime())) return "";

    const now = new Date();

    const sameDay =
      d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth() &&
      d.getDate() === now.getDate();

    const timePart = d.toLocaleTimeString("fa-IR", {
      hour: "2-digit",
      minute: "2-digit",
    });

    if (sameDay) {
      return timePart;
    }

    const datePart = formatPersianDateSmart(d, now);
    return `${timePart} - ${datePart}`;
  } catch {
    return "";
  }
}

/** Full Shamsi date+time for tooltip (without jalali-moment) */
function formatToShamsiFull(isoDate) {
  if (!isoDate) return "---";
  try {
    const d = new Date(isoDate);
    const dateStr = d.toLocaleDateString("fa-IR", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
    });
    const timeStr = d.toLocaleTimeString("fa-IR", {
      hour: "2-digit",
      minute: "2-digit",
    });
    return `${dateStr} - ${timeStr}`;
  } catch {
    return "---";
  }
}

const TimeInfoIcon = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {/* تیک سبز ساده بدون دایره */}
    <path d="M7 12.5l3 3L17 8" />
  </svg>
);

const PendingSpinnerIcon = () => (
  <svg
    className="message-status-pending__spinner"
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden
  >
    <circle
      cx="12"
      cy="12"
      r="9"
      stroke="currentColor"
      strokeWidth="2.25"
      strokeDasharray="16 44"
      strokeLinecap="round"
      opacity="0.35"
    />
    <circle
      cx="12"
      cy="12"
      r="9"
      stroke="currentColor"
      strokeWidth="2.25"
      strokeDasharray="14 46"
      strokeLinecap="round"
    />
  </svg>
);

function getOtherPersonFromTicket(ticket) {
  if (!ticket) return null;
  const viewerId =
    ticket.viewer_remote_id != null && String(ticket.viewer_remote_id).trim() !== ""
      ? Number(ticket.viewer_remote_id)
      : ticket.viewed_user_remote_id != null
        ? Number(ticket.viewed_user_remote_id)
        : null;
  if (viewerId == null) return null;
  const ownerId = ticket.owner?.remote_id != null ? Number(ticket.owner.remote_id) : null;
  const assigneeId =
    ticket.assignee?.remote_id != null ? Number(ticket.assignee.remote_id) : null;
  if (ownerId != null && viewerId === ownerId) return ticket.assignee || null;
  if (assigneeId != null && viewerId === assigneeId) return ticket.owner || null;
  return null;
}

function showTimeTooltip(e, isoDate, readAt) {
  const fullTime = formatToShamsiFull(isoDate);
  let text = `پیام ارسال شده در ${fullTime}`;
  if (readAt) {
    const readTime = formatToShamsiFull(readAt);
    text += `\nدیده شده در ${readTime}`;
  }

  const existing = document.querySelector(".compact-time-tooltip");
  if (existing) existing.remove();

  const tooltip = document.createElement("div");
  tooltip.className = "compact-time-tooltip";
  tooltip.textContent = text;

  const rect = e.currentTarget.getBoundingClientRect();
  const w = 280;
  let left = rect.left;
  if (left + w > window.innerWidth) left = window.innerWidth - w - 10;
  else if (left < 10) left = 10;

  tooltip.style.cssText = `
    position: fixed;
    top: ${rect.bottom + 5}px;
    left: ${left}px;
    background: rgba(0, 0, 0, 0.9);
    color: white;
    padding: 8px 12px;
    border-radius: 6px;
    font-size: 12px;
    font-weight: 500;
    z-index: 10000;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
    direction: rtl;
    text-align: right;
    font-family: inherit;
    max-width: ${w}px;
    white-space: pre-line;
  `;
  document.body.appendChild(tooltip);
  const remove = () => {
    tooltip.classList.add("fade-out");
    setTimeout(() => tooltip.remove(), 300);
  };
  setTimeout(remove, 3000);
}

const LockIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
  </svg>
);

export function isMessageDeletable(message, isMine, ticket) {
  if (!message || message.system) return false;
  const isCurrentUserAdmin = ticket?.is_current_user_admin ?? false;
  if (isCurrentUserAdmin) return true;
  if (!isMine) return false;
  /** پیام خوش‌بینانه از کاربر فعلی قابل حذف (لغو/حذف از staged) */
  const isOptimistic = message.isOptimistic === true || (message._messageKey && !message.id);
  if (isOptimistic && isMine) return true;
  if (!message.editable_until) return false;
  const editableUntil = new Date(message.editable_until);
  return new Date() < editableUntil;
}

function isForwardedMessage(message) {
  return !!(message?.forwarded_from || message?.forwarded_from_message_id);
}

/** همان شرایط حذف برای ویرایش (قابل ویرایش = قابل حذف)؛ پیام بازارسال‌شده هرگز قابل ویرایش نیست */
function isMessageEditable(message, isMine, ticket) {
  if (isForwardedMessage(message)) return false;
  return isMessageDeletable(message, isMine, ticket);
}

export function isMessageForwardable(message) {
  if (!message || message.system) return false;
  if (message.private) return false;
  const id = message.id;
  if (id == null || Number.isNaN(Number(id))) return false;
  return true;
}

function getMessageActionsKey(message) {
  return message?.id ?? message?._messageKey ?? `msg-${message?.created_at}-${message?.user?.remote_id}`;
}

function isPaziresh24Domain(hostname) {
  if (!hostname) return false;
  const normalized = String(hostname).toLowerCase().trim();
  return normalized === "paziresh24.com" || normalized.endsWith(".paziresh24.com");
}

function getDomainFromHref(href) {
  if (!href) return null;
  try {
    const parsed = new URL(href, window.location.origin);
    return parsed.hostname || null;
  } catch {
    return null;
  }
}

const RETURN_VISIT_CHOICE_SLUG = "return-visit-choice";

/**
 * یادآوری بازگشت بیمار: برخلاف بقیه‌ی quickchat-actionها به apigw نمی‌رود و منتظر
 * redirect_url نیست — نتیجه همین‌جا در چت به‌صورت toast نشان داده می‌شود؛ پیام تأیید
 * واقعی هم چون سرورساید در همان تیکت درج می‌شود، با رفرش معمولی چت خودش می‌آید.
 */
async function executeReturnVisitChoice(part) {
  const res = await apiFetch("/return-visit-offers/choice", {
    method: "POST",
    body: JSON.stringify(part.payload),
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  const message = data?.message || (res.ok ? "ثبت شد." : "انجام عملیات با خطا مواجه شد.");
  if (!res.ok || String(data?.status).toUpperCase() === "ERROR") {
    throw new Error(message);
  }
  // تأییدش همین‌جا در چت می‌آید (پیام سامانه‌ی ویرایش‌شده)؛ تکرارش با توست لازم نیست.
}

async function executeQuickChatAction(part) {
  if (!part?.actionSlug || !part?.payload) return;
  if (String(part.actionSlug).toLowerCase() === RETURN_VISIT_CHOICE_SLUG) {
    return executeReturnVisitChoice(part);
  }
  const endpoint = `https://apigw.paziresh24.com/v1/hami/${encodeURIComponent(part.actionSlug)}`;
  const res = await fetch(endpoint, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(part.payload),
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok) {
    const errorMsg =
      data?.message ||
      data?.msg ||
      toUserMessage(data?.data?.message, "انجام عملیات با خطا مواجه شد.");
    throw new Error(errorMsg);
  }
  const redirectUrl =
    data?.redirect_url ||
    data?.data?.redirect_url ||
    data?.result?.redirect_url;
  if (!redirectUrl) {
    throw new Error("لینک انتقال از سرور دریافت نشد.");
  }
  if (typeof window !== "undefined") {
    window.location.assign(redirectUrl);
  }
}

const CLOSE_QUICK_CHAT_URL_BASE =
  "https://apigw.paziresh24.com/v1/hami/d5e02717-6df6-4c4d-a6a3-8f7b8c1df02f/close-quick-chat";

async function postCloseQuickChatTicket(ticketId) {
  const id = ticketId != null ? String(ticketId).trim() : "";
  if (!id) {
    return {
      ok: false,
      status: 0,
      message: "شناسه تیکت نامعتبر است.",
    };
  }
  const url = `${CLOSE_QUICK_CHAT_URL_BASE}/${encodeURIComponent(id)}`;
  const res = await fetch(url, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({}),
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  const message =
    (data && typeof data === "object"
      ? data.message || data.msg || data.data?.message || data.data?.msg
      : null) ||
    (typeof data === "string" ? data : null) ||
    (res.ok ? "گفتگو بسته شد." : "بستن گفتگو انجام نشد.");
  return { ok: res.ok, status: res.status, message: String(message) };
}

function EasybookPaymentBanner({
  actionPart,
  isSubmitting,
  onAction,
  canPayAsOwner,
  isAssigneeViewer,
  ticketId,
  onCloseChatSuccess,
  closeChatDisabledByStatus,
}) {
  const rawPrice = actionPart?.payload?.price;
  const numericPrice =
    rawPrice == null
      ? null
      : Number(String(rawPrice).replace(/,/g, "").trim());
  /** API مقدار را در واحد کوچک‌تر می‌فرستد؛ برای نمایش تومان تقسیم بر ۱۰ */
  const priceTomans =
    numericPrice != null && Number.isFinite(numericPrice) ? numericPrice / 10 : null;
  const formattedPrice =
    priceTomans != null
      ? `${priceTomans.toLocaleString("fa-IR")} تومان`
      : rawPrice != null && String(rawPrice).trim()
        ? String(rawPrice).trim()
        : null;

  const [closeChatSubmitting, setCloseChatSubmitting] = useState(false);

  const handleCloseQuickChat = useCallback(async () => {
    if (!ticketId || closeChatSubmitting || closeChatDisabledByStatus) return;
    setCloseChatSubmitting(true);
    try {
      const { ok, message } = await postCloseQuickChatTicket(ticketId);
      if (ok) {
        showSuccessToast(message);
        onCloseChatSuccess?.();
      } else {
        showErrorToast(message);
      }
    } catch (err) {
      console.error("Close quick chat failed:", err);
      showErrorToast(toUserMessage(err?.message, "خطا در ارتباط با سرور."));
    } finally {
      setCloseChatSubmitting(false);
    }
  }, [ticketId, closeChatSubmitting, closeChatDisabledByStatus, onCloseChatSuccess]);

  return (
    <div
      className={`message-list__easybook-unpaid-indicator${isAssigneeViewer ? " message-list__easybook-unpaid-indicator--assignee" : ""}`}
      role="status"
      aria-live="polite"
    >
      <div className="message-list__easybook-unpaid-left">
        <span className="message-list__easybook-unpaid-status">
          <span className="message-list__easybook-unpaid-cross" aria-hidden="true">!</span>
          <span>پرداخت نشده</span>
        </span>
        {isAssigneeViewer ? (
          <span className="message-list__easybook-assignee-hint">
            با پاسخ‌گویی به سوالات اولیه کاربر، شانس پرداخت او را بالاتر می‌برید.
          </span>
        ) : (
          !!formattedPrice && (
            <span className="message-list__easybook-unpaid-price-badge">
              <span className="message-list__easybook-price-icon" aria-hidden="true">💳</span>
              <strong>{formattedPrice}</strong>
              <span className="message-list__easybook-banner-price-subtext">+ مالیات</span>
            </span>
          )
        )}
      </div>
      {actionPart &&
        (canPayAsOwner ? (
          <button
            type="button"
            className="message-item__quickchat-action-btn message-list__easybook-action-btn"
            onClick={onAction}
            disabled={isSubmitting}
            data-easybook-submitting={isSubmitting ? "true" : undefined}
          >
            {isSubmitting ? "در حال انتقال..." : actionPart.label || "پرداخت ویزیت"}
          </button>
        ) : isAssigneeViewer ? (
          <div className="message-list__easybook-assignee-actions">
            <button
              type="button"
              className="message-item__quickchat-action-btn message-list__easybook-action-btn message-list__easybook-close-chat-btn"
              onClick={handleCloseQuickChat}
              disabled={closeChatSubmitting || !ticketId || closeChatDisabledByStatus}
              data-easybook-close-submitting={closeChatSubmitting ? "true" : undefined}
              data-close-blocked-by-status={closeChatDisabledByStatus ? "true" : undefined}
              title={
                closeChatDisabledByStatus
                  ? "این گفتگو در وضعیت بسته است و امکان بستن مجدد وجود ندارد."
                  : undefined
              }
            >
              {closeChatSubmitting ? "در حال ارسال..." : "بستن گفتگو"}
            </button>
          </div>
        ) : (
          <button
            type="button"
            className={`message-item__quickchat-action-btn message-list__easybook-action-btn${!isSubmitting ? " message-item__quickchat-action-btn--pay-locked" : ""}`}
            onClick={onAction}
            disabled={isSubmitting || !canPayAsOwner}
            data-easybook-submitting={isSubmitting ? "true" : undefined}
            title={
              !isSubmitting
                ? "فقط مالک این گفتگو می‌تواند به درگاه پرداخت برود."
                : undefined
            }
          >
            {isSubmitting ? "در حال انتقال..." : actionPart.label || "پرداخت ویزیت"}
          </button>
        ))}
    </div>
  );
}

const OWNER_TRANSFER_EVENT = "OWNER_TRANSFERRED";

function isOwnerTransferMessage(message) {
  return String(message?.system || "").toUpperCase() === OWNER_TRANSFER_EVENT;
}

function messageSenderId(message) {
  const id = message?.sender_remote_id ?? message?.user?.remote_id;
  return id == null ? null : Number(id);
}

/** فرستنده‌ی پیام سیستمی انتقال، همان صاحب قبلی گفتگوست */
function collectFormerOwnerIds(messages) {
  const ids = new Set();
  for (const m of messages || []) {
    if (!isOwnerTransferMessage(m)) continue;
    const id = messageSenderId(m);
    if (id != null) ids.add(id);
  }
  return ids;
}

/** پیام یکی از صاحبان قبلی گفتگو (نه صاحب فعلی و نه طرف مقابل) */
function isFormerOwnerSender(message, ticket, formerOwnerIds) {
  if (!formerOwnerIds?.size || message?.system) return false;
  const senderId = messageSenderId(message);
  if (senderId == null || !formerOwnerIds.has(senderId)) return false;
  return (
    senderId !== Number(ticket?.owner?.remote_id) &&
    senderId !== Number(ticket?.assignee?.remote_id)
  );
}

const MessageItem = memo(function MessageItem({ message, isMine, isGrouped, showSenderInfo, avatarImages, ticketId, onAudioToTextSuccess, onImageClick, onVideoClick, onQuoteClick, onQuoteMessage, onForwardMessage, onForwardedSourceClick, onForwardedProfileClick, onDeleteMessage, onEditMessage, ticket, deletingMessageId, onRetryMessage, onCancelUpload, onFeedbackSuccess, isHighlighted, onActionsMenuToggle, onCloseActionsMenu, onAvatarClick, onExternalLinkClick, onOpenReportModal, quickChatActionsEnabled = false, easybookPayAllowedForViewer = true, selectionMode = false, isSelected = false, onToggleSelection, onEnterSelectionMode, preferSmartIntakeForUntaggedBot = null, intakeSessionCreatedAt = null, viewerRemoteId = null, formerOwnerIds = null }) {
  const isOptimisticPending =
    message.isOptimistic &&
    (message.status === "pending" || message.status === "sending");
  const isOptimisticFailed = message.isOptimistic && message.status === "failed";
  const canCancelOutboundUpload =
    isMine &&
    isOptimisticPending &&
    Array.isArray(message.attachments) &&
    message.attachments.length > 0 &&
    typeof onCancelUpload === "function";
  const senderId = getSenderId(message);
  const isAutoReply = isAutoReplyMessage(message);
  const smartIntakeState = isSmartIntakeMessage(message, {
    preferSmartIntakeForUntaggedBot,
    intakeSessionCreatedAt,
  });
  // null = classification pending (session still loading) — don't flash auto→smart
  const botStylePending = isAutoReply && smartIntakeState === null;
  const isSmartIntake = smartIntakeState === true;
  const showBotReplyStyle = isAutoReply && !botStylePending;
  // پیام سامانه به اسم پذیرش۲۴، پاسخ خودکارِ خودِ طرف گفتگو با برچسب «خودکار»
  const isP24System =
    betaP24SenderEnabled && isAutoReply
      ? isPaziresh24SystemMessage(message, { smartIntake: smartIntakeState }) === true
      : false;
  // فقط وقتی سرور نوع پاسخ خودکار را گفته. پیام بی‌نوع قدیمی همان «پاسخ اتوماتیک» می‌ماند
  // پیام بلند (چندخطی یا دکمه‌دار) همان قاب کم‌رنگِ پیام سامانه را چندخطی می‌گیرد
  const p24IsLong =
    isP24System &&
    (String(message.body ?? message.content ?? "").trim().includes(String.fromCharCode(10)) ||
      String(message.body ?? message.content ?? "").length > 70);
  const showOwnAutoLabel =
    betaP24SenderEnabled &&
    showBotReplyStyle &&
    !isSmartIntake &&
    !isP24System &&
    String(message.auto_reply_kind ?? message.autoReplyKind ?? "").trim() !== "";
  const isSenderOwner = ticket?.owner?.remote_id != null && senderId != null && Number(senderId) === Number(ticket.owner.remote_id);
  const rawSenderName = message.user?.full_name || message.user?.name || "کاربر";
  const assigneeName =
    ticket?.assignee?.full_name || ticket?.assignee?.name || null;
  // در پیام‌های پاسخ اتوماتیک / دستیار هوشمند، برای آواتار و پروفایل از نام اساینی استفاده کن
  const senderName = isAutoReply && assigneeName ? assigneeName : rawSenderName;
  const smartIntakeBadgeLabel = isSmartIntake ? getSmartIntakeBadgeLabel(ticket) : null;
  // بعد از انتقال گفتگو، پیام‌های صاحب قبلی با برچسب «فرستنده قبلی» می‌آید
  const isFormerOwnerMessage = isFormerOwnerSender(message, ticket, formerOwnerIds);
  const isPrivate = !!message.private;
  const avatarUserId = message.user?.remote_id;
  // برای پیام‌های پاسخ اتوماتیک، آواتار اساینی گفتگو را نشان بده
  const assigneeAvatarId =
    isAutoReply && ticket?.assignee?.remote_id != null
      ? Number(ticket.assignee.remote_id)
      : null;
  const effectiveAvatarUserId =
    assigneeAvatarId != null ? assigneeAvatarId : avatarUserId;
  const hideOwnerAvatar =
    assigneeAvatarId == null &&
    (message.user?.hide_avatar === true ||
      (isSenderOwner && ticket?.owner?.hide_avatar === true));
  const avatarUrl =
    !hideOwnerAvatar && effectiveAvatarUserId != null && avatarImages
      ? avatarImages[effectiveAvatarUserId]
      : null;
  const [swipeOffset, setSwipeOffset] = useState(0);
  // خلاصه شدن پیام بلند سامانه فقط روی صفحه‌ی باریک
  const narrowScreen = useNarrowScreen();
  const [likeBurstKey, setLikeBurstKey] = useState(null);
  const [optimisticLikeEmoji, setOptimisticLikeEmoji] = useState(null);
  const bubbleRef = useRef(null);
  const touchStartXRef = useRef(null);
  const touchStartYRef = useRef(null);
  const touchDidSwipeRef = useRef(false);
  const lastTapTimeRef = useRef(null);
  const doubleTapTimerRef = useRef(null);
  const suppressClickTimerRef = useRef(null);
  const suppressClickRef = useRef(false);
  const sendingLikeRef = useRef(false);
  const longPressTimerRef = useRef(null);
  const longPressFiredRef = useRef(false);
  const longPressStartRef = useRef({ x: 0, y: 0 });
  const lastTouchTargetRef = useRef(null);
  const lastTouchClientRef = useRef({ x: 0, y: 0 });
  const hasActionsMenu =
    !selectionMode &&
    !!onActionsMenuToggle &&
    (!!onQuoteMessage ||
      !!onForwardMessage ||
      !!onEnterSelectionMode ||
      (onDeleteMessage && isMessageDeletable(message, isMine, ticket)) ||
      (onEditMessage && isMessageEditable(message, isMine, ticket)));
  const canSelectMessage = isMessageForwardable(message);
  const showReportPrompt = messageShowsReportPrompt(message, isMine);
  const rawBodyText = (message.body ?? message.content ?? "").toString();
  const { text: bodyText, resolvedN: rvAnsweredN, isResolved: rvIsAnswered } = useMemo(
    () => extractResolvedMarker(rawBodyText),
    [rawBodyText]
  );
  const bodyHtml = formatMessageBody(bodyText);
  // دکمه‌های لینک مثل تلگرام زیر متن پیام می‌آیند، نه وسط آن
  const { html: bodyHtmlText, buttons: linkButtons } = useMemo(() => extractLinkButtons(bodyHtml), [bodyHtml]);
  const hasForwardedBlock = !!message.forwarded_from;
  const quickChatParts = useMemo(() => {
    if (!quickChatActionsEnabled) return null;
    return parseQuickChatParts(bodyText);
  }, [quickChatActionsEnabled, bodyText]);
  const hasQuickChatAction = !!quickChatParts?.some((part) => part.type === "quickchat-action");
  const [activeQuickChatIndex, setActiveQuickChatIndex] = useState(null);
  // پرونده‌ی سلامت (آزمایشی): تا سرور نگوید روشن است، enabled=false و هیچ چیزی اضافه نمی‌شود.
  const healthRecord = useHealthRecord({ loadRecord: true });
  const healthRecordGallery = useHealthRecordGallery();
  const healthRecordItem =
    healthRecord.enabled && isMine && !message.system
      ? recordItemForMessage(healthRecord.byAttachment, message)
      : null;

  const handleQuickChatAction = useCallback(async (part, partIndex) => {
    if (!part?.actionSlug || !part?.payload) return;
    if (activeQuickChatIndex != null) return;
    const slug = String(part.actionSlug || "").toLowerCase();
    if (isEasybookPaymentTriggerSlug(slug) && !easybookPayAllowedForViewer) return;
    setActiveQuickChatIndex(partIndex);
    try {
      await executeQuickChatAction(part);
    } catch (error) {
      console.error("Quick chat action failed:", error);
      showErrorToast(toUserMessage(error?.message, "در برقراری ارتباط با سرویس رزرو خطا رخ داد."));
    } finally {
      setActiveQuickChatIndex(null);
    }
  }, [activeQuickChatIndex, easybookPayAllowedForViewer]);

  const handleChatRecoverySagaLinkClick = useChatRecoverySagaLink();

  if (message.system) {
    const isReturnVisitResolvedPill = message.system === "RETURN_VISIT_RESOLVED";
    const systemNode = (
      <div
        className="message-item message-item--system"
        data-message-id={message.id ?? message._messageKey}
      >
        <div
          className={`message-item__system-bubble${betaP24SenderEnabled ? " message-item__system-bubble--pill" : ""}${isReturnVisitResolvedPill ? " message-item__system-bubble--resolved" : ""}`}
        >
          {healthRecord.enabled && isHealthRecordAccessMessage(message) ? (
            <HealthRecordAccessCard message={message} ticketId={ticketId ?? message.ticket_id} />
          ) : hasQuickChatAction ? (
            <div className="message-item__system-row message-item__system-row--quickchat">
              <SystemMessageIcon message={message} />
              <div className={`message-item__quickchat-list${rvIsAnswered ? " message-item__quickchat-list--answered" : ""}`}>
                {quickChatParts.map((part, partIndex) => {
                  if (part.type === "text") {
                    if (!part.text || !part.text.trim()) return null;
                    const partHtml = formatMessageBody(part.text);
                    return partHtml && partHtml.trim() ? (
                      <span
                        key={`sys-quickchat-text-${partIndex}`}
                        className="message-item__system-text"
                        onClick={(e) => {
                          const linkEl = e.target.closest("a[href]");
                          if (linkEl) handleChatRecoverySagaLinkClick(e, linkEl.getAttribute("href"));
                        }}
                        dangerouslySetInnerHTML={{ __html: partHtml }}
                      />
                    ) : null;
                  }
                  const isSubmitting = activeQuickChatIndex === partIndex;
                  const { number, text: optionText } = splitQuickChatLabel(part.label);
                  const optionIcon = quickChatOptionIcon(optionText);
                  const optionN = Number(part?.payload?.n);
                  const isSelected = rvIsAnswered && optionN === rvAnsweredN;
                  const isDimmed = rvIsAnswered && !isSelected;
                  const btnClass = [
                    "message-item__quickchat-option-btn",
                    isSelected && "message-item__quickchat-option-btn--selected",
                    isDimmed && "message-item__quickchat-option-btn--dimmed",
                  ].filter(Boolean).join(" ");
                  return (
                    <button
                      key={`sys-quickchat-action-${partIndex}`}
                      type="button"
                      className={btnClass}
                      disabled={isSubmitting || activeQuickChatIndex != null}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleQuickChatAction(part, partIndex);
                      }}
                    >
                      {number && <span className="message-item__quickchat-option-number">{number}</span>}
                      <span className="message-item__quickchat-option-label">{isSubmitting ? "در حال ثبت..." : optionText}</span>
                      {isSelected ? (
                        <svg className="message-item__quickchat-option-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M20 6L9 17l-5-5" />
                        </svg>
                      ) : optionIcon ? (
                        <svg className="message-item__quickchat-option-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d={SYSTEM_ICON_PATHS[optionIcon]} />
                        </svg>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            bodyHtml && (
              <>
              <span className="message-item__system-row">
                <SystemMessageIcon message={message} />
                <span
                  className="message-item__system-text"
                  onClick={(e) => {
                    const linkEl = e.target.closest("a[href]");
                    if (linkEl) handleChatRecoverySagaLinkClick(e, linkEl.getAttribute("href"));
                  }}
                  dangerouslySetInnerHTML={{ __html: bodyHtml }}
                />
              </span>
              </>
            )
          )}
          {isVoiceCallSystemMessage(message) && (
            <VoiceCallMessage ticketId={ticketId ?? message.ticket_id} messageId={message.id} />
          )}
          <div className="message-timestamp">
            <span className="time-display">{formatRelativeTime(message.created_at)}</span>
            <button
              type="button"
              className="time-info-icon"
              onClick={(e) => showTimeTooltip(e, message.created_at)}
              title="نمایش تاریخ کامل"
              aria-label="نمایش تاریخ کامل"
            >
              <TimeInfoIcon />
            </button>
          </div>
        </div>
      </div>
    );
    // آزمایشی ?beta=p24sender: تماس حباب خودش را سمتِ کسی که زنگ زده می‌گیرد
    if (betaP24SenderEnabled && isVoiceCallSystemMessage(message)) {
      return (
        <VoiceCallBubble
          message={message}
          ticketId={ticketId}
          viewerRemoteId={viewerRemoteId}
          time={formatRelativeTime(message.created_at)}
          fallback={systemNode}
        />
      );
    }
    return systemNode;
  }

  // فایل ضبط تماس امن داخل گفتگو نشان داده نمی‌شود (فقط پیش پشتیبانی می‌ماند)
  const allAttachments = (Array.isArray(message.attachments) ? message.attachments : []).filter(
    (a) => !/^secure-call-/i.test(String(a?.filename || a?.name || ""))
  );
  const hasAttachments = allAttachments.length > 0;
  const hasBodyContent = !!(bodyHtml || hasQuickChatAction || message.quoted_message);
  const isAttachmentOnlyMessage =
    hasAttachments && !hasBodyContent && !hasForwardedBlock;
  const isImageOnlyMessage = isAttachmentOnlyMessage && isImageOnlyAttachments(allAttachments);
  const isVideoOnlyMessage = isAttachmentOnlyMessage && isVideoOnlyAttachments(allAttachments);
  const isMediaOnlyMessage = isImageOnlyMessage || isVideoOnlyMessage;
  const isAppearing =
    isMine &&
    (message.isOptimistic === true || (message._messageKey && !message.id)) &&
    !isAttachmentOnlyMessage;
  const hasSenderHeader = (!isMine && showSenderInfo && !isAutoReply) || isAutoReply;
  const isShortTextMessage = isShortMessageText(bodyText);
  const isCompactBubble =
    !!bodyHtml &&
    !hasQuickChatAction &&
    !hasForwardedBlock &&
    // پیام پذیرش۲۴ همیشه قالب ستونی دارد (سر، متن، ساعت)، نه ردیف فشرده‌ی پیام کوتاه
    !isP24System &&
    isShortTextMessage;

  const canDoubleTapLike = useMemo(
    () =>
      !!onFeedbackSuccess &&
      canSubmitMessageFeedback(message, ticket, { isMine }),
    [message, ticket, isMine, onFeedbackSuccess]
  );

  const handleDoubleTapLike = useCallback(async () => {
    if (!canDoubleTapLike || !message.id) return;

    suppressClickRef.current = true;
    if (suppressClickTimerRef.current) {
      window.clearTimeout(suppressClickTimerRef.current);
    }
    suppressClickTimerRef.current = window.setTimeout(() => {
      suppressClickRef.current = false;
      suppressClickTimerRef.current = null;
    }, 400);

    setLikeBurstKey(Date.now());
    setOptimisticLikeEmoji(DOUBLE_TAP_LIKE_EMOJI);

    const alreadyLiked = message.feedback_emoji === DOUBLE_TAP_LIKE_EMOJI;
    if (alreadyLiked && !canChangeMessageFeedback(message)) return;
    if (sendingLikeRef.current) return;

    sendingLikeRef.current = true;
    try {
      const res = await submitMessageFeedback(message.id, DOUBLE_TAP_LIKE_EMOJI);
      if (res.ok) {
        onFeedbackSuccess?.();
      } else {
        setOptimisticLikeEmoji(null);
      }
    } catch (e) {
      console.error("Double-tap like failed:", e);
      setOptimisticLikeEmoji(null);
    } finally {
      sendingLikeRef.current = false;
    }
  }, [canDoubleTapLike, message, onFeedbackSuccess]);

  useEffect(() => {
    if (!optimisticLikeEmoji) return;
    if (!message?.feedback_emoji) return;
    if (message.feedback_emoji === optimisticLikeEmoji) {
      setOptimisticLikeEmoji(null);
      return;
    }
    // اگر واکنش نهایی با مقدار optimistic متفاوت شد، optimistic را حذف کن.
    setOptimisticLikeEmoji(null);
  }, [message?.feedback_emoji, optimisticLikeEmoji]);

  useEffect(() => {
    return () => {
      if (doubleTapTimerRef.current) {
        window.clearTimeout(doubleTapTimerRef.current);
        doubleTapTimerRef.current = null;
      }
      if (suppressClickTimerRef.current) {
        window.clearTimeout(suppressClickTimerRef.current);
        suppressClickTimerRef.current = null;
      }
      if (longPressTimerRef.current) {
        window.clearTimeout(longPressTimerRef.current);
        longPressTimerRef.current = null;
      }
    };
  }, []);

  const clearMessageLongPress = useCallback(() => {
    if (longPressTimerRef.current) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }, []);

  const hasTextSelectionInBubble = useCallback(() => {
    try {
      const selection = window.getSelection ? window.getSelection() : null;
      const selectedText = selection && selection.toString ? selection.toString() : "";
      if (!selection || !selectedText?.trim()) return false;
      const range =
        selection.rangeCount && selection.getRangeAt ? selection.getRangeAt(0) : null;
      return !!(
        range &&
        bubbleRef.current &&
        bubbleRef.current.contains(range.commonAncestorContainer)
      );
    } catch {
      return false;
    }
  }, []);

  const openActionsMenu = useCallback(
    (e) => {
      if (!hasActionsMenu) return;
      if (shouldSkipActionsMenuForEventTarget(e?.target, "menu")) return;
      if (hasTextSelectionInBubble()) return;
      onActionsMenuToggle?.(
        {
          ...e,
          currentTarget: bubbleRef.current || e?.currentTarget,
          clientX: typeof e?.clientX === "number" ? e.clientX : undefined,
          clientY: typeof e?.clientY === "number" ? e.clientY : undefined,
        },
        message
      );
    },
    [hasActionsMenu, hasTextSelectionInBubble, message, onActionsMenuToggle]
  );

  const suppressMenuClickBriefly = useCallback(() => {
    suppressClickRef.current = true;
    if (suppressClickTimerRef.current) {
      window.clearTimeout(suppressClickTimerRef.current);
    }
    suppressClickTimerRef.current = window.setTimeout(() => {
      suppressClickRef.current = false;
      suppressClickTimerRef.current = null;
    }, ACTIONS_MENU_GHOST_CLICK_MS);
  }, []);

  const openActionsMenuFromGesture = useCallback(
    (gesture) => {
      if (isMobileMessageInteraction()) {
        suppressMenuClickBriefly();
      }
      openActionsMenu(gesture);
    },
    [openActionsMenu, suppressMenuClickBriefly]
  );

  const handleBubbleContextMenu = (e) => {
    if (selectionMode) return;
    if (isMobileMessageInteraction()) return;
    if (!hasActionsMenu) return;
    if (shouldSkipActionsMenuForEventTarget(e.target, "menu")) return;
    if (hasTextSelectionInBubble()) return;
    e.preventDefault();
    e.stopPropagation();
    openActionsMenu(e);
  };

  const handleBubbleClick = (e) => {
    if (!selectionMode || !canSelectMessage) return;
    if (shouldSkipActionsMenuForEventTarget(e.target, "menu")) return;
    if (suppressClickRef.current) return;
    e.preventDefault();
    e.stopPropagation();
    onToggleSelection?.(message);
  };

  const handleBubbleMenuClick = (e) => {
    if (selectionMode) return;
    if (suppressClickRef.current) return;
    if (shouldSkipActionsMenuForEventTarget(e.target, "menu")) return;
    if (hasTextSelectionInBubble()) return;
    e.preventDefault();
    e.stopPropagation();
    openActionsMenu(e);
  };

  const scheduleLongPressSelection = useCallback(
    (target, clientX, clientY) => {
      longPressStartRef.current = { x: clientX, y: clientY };
      longPressTimerRef.current = window.setTimeout(() => {
        longPressTimerRef.current = null;
        longPressFiredRef.current = true;
        suppressClickRef.current = true;
        if (suppressClickTimerRef.current) {
          window.clearTimeout(suppressClickTimerRef.current);
        }
        suppressClickTimerRef.current = window.setTimeout(() => {
          suppressClickRef.current = false;
          suppressClickTimerRef.current = null;
        }, 400);
        if (onEnterSelectionMode && canSelectMessage) {
          onEnterSelectionMode(message);
        } else {
          openActionsMenu({
            target,
            currentTarget: bubbleRef.current,
            clientX,
            clientY,
          });
        }
        if (typeof navigator !== "undefined" && navigator.vibrate) {
          navigator.vibrate(10);
        }
      }, MESSAGE_LONG_PRESS_MS);
    },
    [canSelectMessage, message, onEnterSelectionMode, openActionsMenu]
  );

  const handleBubbleMouseDown = (e) => {
    if (selectionMode || isMobileMessageInteraction()) return;
    if (e.button !== 0) return;
    if (!hasActionsMenu) return;
    if (shouldSkipActionsMenuForEventTarget(e.target, "menu")) return;

    longPressFiredRef.current = false;
    clearMessageLongPress();
    scheduleLongPressSelection(e.target, e.clientX, e.clientY);
  };

  const handleBubbleMouseUp = () => {
    clearMessageLongPress();
  };

  const handleBubbleMouseMove = (e) => {
    if (!longPressTimerRef.current) return;
    const dx = e.clientX - longPressStartRef.current.x;
    const dy = e.clientY - longPressStartRef.current.y;
    if (
      Math.abs(dx) > MESSAGE_LONG_PRESS_MOVE_TOLERANCE ||
      Math.abs(dy) > MESSAGE_LONG_PRESS_MOVE_TOLERANCE
    ) {
      clearMessageLongPress();
    }
  };

  const handleBubbleMouseLeave = () => {
    clearMessageLongPress();
  };

  const handleBubbleClickCapture = (e) => {
    if (!suppressClickRef.current) return;
    if (!e?.target?.closest) return;
    if (
      e.target.closest(
        ".image-gallery-item.is-openable.is-ready, .video-thumbnail-button, .compact-voice-player, .audio-player-with-actions"
      )
    ) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  const handleBubbleTouchStart = (e) => {
    if (selectionMode) return;
    if (e.touches.length !== 1) return;
    const t = e.touches[0];
    touchStartXRef.current = t.clientX;
    touchStartYRef.current = t.clientY;
    touchDidSwipeRef.current = false;
    setSwipeOffset(0);

    longPressFiredRef.current = false;
    clearMessageLongPress();
    lastTouchTargetRef.current = e.target;
    lastTouchClientRef.current = { x: t.clientX, y: t.clientY };
    if (
      hasActionsMenu &&
      isMobileMessageInteraction() &&
      !selectionMode &&
      !shouldSkipActionsMenuForEventTarget(e.target, "menu")
    ) {
      scheduleLongPressSelection(e.target, t.clientX, t.clientY);
    }
  };

  const handleBubbleTouchMove = (e) => {
    if (longPressTimerRef.current && e.touches.length === 1) {
      const t = e.touches[0];
      const dx = t.clientX - longPressStartRef.current.x;
      const dy = t.clientY - longPressStartRef.current.y;
      if (
        Math.abs(dx) > MESSAGE_LONG_PRESS_MOVE_TOLERANCE ||
        Math.abs(dy) > MESSAGE_LONG_PRESS_MOVE_TOLERANCE
      ) {
        clearMessageLongPress();
      }
    }

    if (touchStartXRef.current == null || touchStartYRef.current == null) return;
    if (e.touches.length !== 1) return;
    const t = e.touches[0];
    const dx = t.clientX - touchStartXRef.current;
    const dy = t.clientY - touchStartYRef.current;

    if (!onQuoteMessage) return;

    // اگر حرکت عمودی غالب باشد، سوایپ را نادیده بگیر (اجازهٔ اسکرول)
    if (Math.abs(dy) > Math.abs(dx)) {
      setSwipeOffset(0);
      return;
    }

    // فقط سوایپ به راست (dx>0) را در نظر بگیر
    if (dx <= 0) {
      setSwipeOffset(0);
      return;
    }

    if (Math.abs(dx) > 10) {
      touchDidSwipeRef.current = true;
    }

    // کمی از رفتار اسکرول پیش‌فرض جلوگیری کن تا حس سوایپ طبیعی شود
    if (Math.abs(dx) > 10) {
      e.preventDefault();
    }

    const MAX_OFFSET = 80;
    const clamped = Math.min(dx, MAX_OFFSET);
    setSwipeOffset(clamped);
  };

  const handleBubbleTouchEnd = (e) => {
    if (touchStartXRef.current == null || touchStartYRef.current == null) return;

    if (longPressFiredRef.current) {
      longPressFiredRef.current = false;
      touchStartXRef.current = null;
      touchStartYRef.current = null;
      clearMessageLongPress();
      setSwipeOffset(0);
      return;
    }
    clearMessageLongPress();

    // اگر روی لینک/دکمه لمس شده، کاری نکنیم
    if (shouldSkipActionsMenuForEventTarget(e.target)) {
      touchStartXRef.current = null;
      touchStartYRef.current = null;
      return;
    }

    const t = e.changedTouches[0];
    const dx = t.clientX - touchStartXRef.current;
    const dy = t.clientY - touchStartYRef.current;
    touchStartXRef.current = null;
    touchStartYRef.current = null;

    const TAP_MOVE_TOLERANCE = 15;
    const DOUBLE_TAP_MS = 300;
    const SWIPE_THRESHOLD = 60;

    // سوایپ به سمت راست برای پاسخ
    if (
      onQuoteMessage &&
      !touchDidSwipeRef.current &&
      Math.abs(dy) <= 40 &&
      dx > SWIPE_THRESHOLD
    ) {
      const userName =
        message.user?.full_name || message.user?.name || "کاربر";
      const senderName = userName;

      onQuoteMessage({
        id: message.id ?? message._messageKey,
        content: message.body || message.content || "",
        body: message.body || message.content || "",
        sender_name: senderName,
        user: message.user,
      });
      setSwipeOffset(0);
      return;
    }

    // دابل‌تاپ لایک (موبایل — وب و کپسیتور)
    if (
      canDoubleTapLike &&
      !touchDidSwipeRef.current &&
      Math.abs(dx) < TAP_MOVE_TOLERANCE &&
      Math.abs(dy) < TAP_MOVE_TOLERANCE
    ) {
      // در لمس، کلیکِ synthetic بعد از touchend می‌تواند منوی اکشن را باز کند.
      // برای کارکرد پایدار دابل‌تاپ (به‌خصوص در شبیه‌ساز موبایل Chrome)،
      // کلیک را تا انتهای پنجرهٔ دابل‌تاپ suppress می‌کنیم.
      suppressClickRef.current = true;
      if (suppressClickTimerRef.current) {
        window.clearTimeout(suppressClickTimerRef.current);
      }
      suppressClickTimerRef.current = window.setTimeout(() => {
        suppressClickRef.current = false;
        suppressClickTimerRef.current = null;
      }, DOUBLE_TAP_MS + 120);

      const now = Date.now();
      if (lastTapTimeRef.current && now - lastTapTimeRef.current < DOUBLE_TAP_MS) {
        lastTapTimeRef.current = null;
        if (doubleTapTimerRef.current) {
          window.clearTimeout(doubleTapTimerRef.current);
          doubleTapTimerRef.current = null;
        }
        handleDoubleTapLike();
        setSwipeOffset(0);
        return;
      } else {
        lastTapTimeRef.current = now;
        if (doubleTapTimerRef.current) {
          window.clearTimeout(doubleTapTimerRef.current);
        }
        doubleTapTimerRef.current = window.setTimeout(() => {
          lastTapTimeRef.current = null;
          doubleTapTimerRef.current = null;
          if (
            hasActionsMenu &&
            lastTouchTargetRef.current &&
            // لمس پیام ویدیویی، مثل تلگرام، فقط پخش می‌کند
            !lastTouchTargetRef.current.closest?.(".video-note-bubble") &&
            !shouldSkipActionsMenuForEventTarget(lastTouchTargetRef.current, "menu")
          ) {
            // کمی بعد از پنجرهٔ کلیک synthetic (~300ms) باز کن
            window.setTimeout(() => {
              openActionsMenuFromGesture({
                target: lastTouchTargetRef.current,
                currentTarget: bubbleRef.current,
                clientX: lastTouchClientRef.current.x,
                clientY: lastTouchClientRef.current.y,
              });
            }, 60);
          }
        }, DOUBLE_TAP_MS);
        setSwipeOffset(0);
        return;
      }
    }

    if (
      hasActionsMenu &&
      isMobileMessageInteraction() &&
      !touchDidSwipeRef.current &&
      Math.abs(dx) < TAP_MOVE_TOLERANCE &&
      Math.abs(dy) < TAP_MOVE_TOLERANCE &&
      !shouldSkipActionsMenuForEventTarget(e.target, "menu")
    ) {
      openActionsMenuFromGesture({
        target: e.target,
        currentTarget: bubbleRef.current,
        clientX: t.clientX,
        clientY: t.clientY,
      });
      setSwipeOffset(0);
      return;
    }

    setSwipeOffset(0);
  };

  const handleBubbleTouchCancel = () => {
    clearMessageLongPress();
    longPressFiredRef.current = false;
    touchStartXRef.current = null;
    touchStartYRef.current = null;
    setSwipeOffset(0);
  };

  const handleMessageContentClick = (e) => {
    const linkEl = e.target.closest("a[href]");
    if (!linkEl) return;
    const href = linkEl.getAttribute("href");
    if (handleChatRecoverySagaLinkClick(e, href)) return;
    if (!onExternalLinkClick) return;
    onExternalLinkClick(e, href);
  };


  const messageAttachmentsEl = hasAttachments ? (
    <MessageAttachments
      attachments={allAttachments}
      messageCreatedAt={message.created_at ?? ""}
      ticketId={ticketId}
      messageId={message.id}
      messageSenderName={isMine ? "شما" : senderName}
      messageSenderRemoteId={effectiveAvatarUserId}
      messageSenderAvatarUrl={avatarUrl}
      onAudioToTextSuccess={onAudioToTextSuccess}
      messageHasContent={!!(message.body && String(message.body).trim())}
      isAttachmentOnly={isAttachmentOnlyMessage}
      hasHeaderAbove={hasForwardedBlock ? false : hasSenderHeader}
      onImageClick={onImageClick}
      onVideoClick={onVideoClick}
      uploadProgress={message._uploadProgress}
      onCancelUpload={canCancelOutboundUpload ? onCancelUpload : undefined}
      outboundSendId={message._clientSendId}
      fileProgress={message._fileProgress}
    />
  ) : null;

  // کادر تازه (beta): کارت پیش‌نمایش برای لینک‌های خود پذیرش۲۴
  const linkPreview =
    !hasQuickChatAction ? getPaziresh24LinkPreview(bodyText) : null;

  const messageBodyEl = hasBodyContent ? (
    <div className="message-item__content" onClick={handleMessageContentClick}>
      {isPrivate && (
        <span className="message-item__private-lock" title="پیام محرمانه" aria-hidden>
          <LockIcon />
        </span>
      )}
      {message.quoted_message && (
        <QuotedMessage
          quotedMessage={message.quoted_message}
          onQuoteClick={onQuoteClick}
          onSagaLinkClick={handleChatRecoverySagaLinkClick}
        />
      )}
      {hasQuickChatAction ? (
        <div className="message-item__body message-item__body--html message-item__body--quickchat">
          {quickChatParts.map((part, partIndex) => {
            if (part.type === "text") {
              if (!part.text || !part.text.trim()) return null;
              const partHtml = formatMessageBody(part.text);
              return partHtml && partHtml.trim() ? (
                <div
                  key={`quickchat-text-${partIndex}`}
                  className="message-item__quickchat-text"
                  dangerouslySetInnerHTML={{ __html: partHtml }}
                />
              ) : null;
            }
            const isSubmitting = activeQuickChatIndex === partIndex;
            const slug = String(part.actionSlug || "").toLowerCase();
            const easybookBlocked =
              isEasybookPaymentTriggerSlug(slug) && !easybookPayAllowedForViewer;
            return (
              <button
                key={`quickchat-action-${partIndex}`}
                type="button"
                className={`message-item__quickchat-action-btn${easybookBlocked ? " message-item__quickchat-action-btn--pay-locked" : ""}`}
                onClick={(e) => {
                  e.stopPropagation();
                  handleQuickChatAction(part, partIndex);
                }}
                disabled={isSubmitting || activeQuickChatIndex != null || easybookBlocked}
                data-quickchat-submitting={isSubmitting ? "true" : undefined}
                title={
                  easybookBlocked
                    ? "فقط مالک این گفتگو می‌تواند به درگاه پرداخت برود."
                    : undefined
                }
              >
                {isSubmitting ? "در حال انتقال..." : part.label || "انجام عملیات"}
              </button>
            );
          })}
        </div>
      ) : bodyHtmlText ? (
        <div
          className="message-item__body message-item__body--html"
          dangerouslySetInnerHTML={{ __html: bodyHtmlText }}
        />
      ) : null}
      {linkPreview ? (
        <a
          className={`p24-link-card p24-link-card--${linkPreview.kind}`}
          href={linkPreview.url}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => {
            e.stopPropagation();
            handleChatRecoverySagaLinkClick(e, linkPreview.url);
          }}
        >
          <span className="p24-link-card__icon" aria-hidden>
            {linkPreview.kind === "doctor" ? "👩‍⚕️" : linkPreview.kind === "invoice" ? "🧾" : "🩺"}
          </span>
          <span className="p24-link-card__text">
            <b>{linkPreview.title}</b>
            <span>{linkPreview.subtitle}</span>
          </span>
        </a>
      ) : null}
    </div>
  ) : null;

  return (
    <div
      className={`message-item ${
        isMine ? "message-item--owner" : "message-item--other"
      } ${isGrouped ? "message-item--grouped" : ""} ${
        isPrivate ? "message-item--private" : ""
      } ${isHighlighted ? "message-item--highlighted" : ""} ${
        isP24System
          ? "message-item--system message-item--p24-system"
          : showBotReplyStyle
          ? isSmartIntake
            ? "message-item--auto-reply message-item--smart-intake"
            : "message-item--auto-reply"
          : ""
      } ${
        isAttachmentOnlyMessage ? "message-item--attachment-only" : ""
      } ${isAppearing ? "message-item--appearing" : ""}${
        selectionMode ? " message-item--selecting" : ""
      }${isSelected ? " message-item--selected" : ""}`}
      data-message-id={message.id ?? message._messageKey}
      onClick={selectionMode ? handleBubbleClick : undefined}
    >
      {selectionMode && canSelectMessage && (
        <div
          className={`message-item__select-circle${
            isSelected ? " message-item__select-circle--checked" : ""
          }`}
          aria-hidden
        >
          {isSelected && (
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
              <polyline points="20 6 9 17 4 12" />
            </svg>
          )}
        </div>
      )}
      <div
        className={`message-item__bubble ${isP24System ? `message-item__system-bubble message-item__system-bubble--p24${p24IsLong ? " message-item__system-bubble--long" : ""} ` : ""}${hasAttachments ? "message-item__bubble--with-attachments" : ""} ${isAttachmentOnlyMessage ? "message-item__bubble--attachment-only" : ""} ${isMediaOnlyMessage ? "message-item__bubble--media-only" : ""} ${isImageOnlyMessage ? "message-item__bubble--image-only" : ""} ${isVideoOnlyMessage ? "message-item__bubble--video-only" : ""} ${!hasBodyContent ? "message-item__bubble--meta-only" : ""} ${hasAttachments && !hasSenderHeader ? "message-item__bubble--attachments-no-header" : ""} ${isCompactBubble ? "message-item__bubble--compact" : ""}`}
        ref={bubbleRef}
        style={{
          transform: swipeOffset ? `translateX(${swipeOffset}px)` : undefined,
          transition: swipeOffset ? "none" : "transform 0.16s ease-out",
        }}
        onTouchStart={handleBubbleTouchStart}
        onTouchMove={handleBubbleTouchMove}
        onTouchEnd={handleBubbleTouchEnd}
        onTouchCancel={handleBubbleTouchCancel}
        onMouseDown={handleBubbleMouseDown}
        onMouseMove={handleBubbleMouseMove}
        onMouseUp={handleBubbleMouseUp}
        onMouseLeave={handleBubbleMouseLeave}
        onClick={selectionMode || isMobileMessageInteraction() ? undefined : handleBubbleMenuClick}
        onClickCapture={handleBubbleClickCapture}
        onContextMenu={handleBubbleContextMenu}
      >
        {likeBurstKey != null && (
          <span
            key={likeBurstKey}
            className="message-item__like-burst"
            aria-hidden
            onAnimationEnd={() => setLikeBurstKey(null)}
          >
            {DOUBLE_TAP_LIKE_CHAR}
          </span>
        )}
        {!isMine && showSenderInfo && !isAutoReply && (
          <span className="message-item__sender">
            {senderName}
            {isFormerOwnerMessage ? " (فرستنده قبلی)" : ""}
          </span>
        )}
        {showBotReplyStyle && !isP24System && (
          <div
            className={`message-item__auto-reply-badge${
              isSmartIntake ? " message-item__auto-reply-badge--smart-intake" : ""
            }`}
            aria-label={isSmartIntake ? smartIntakeBadgeLabel : showOwnAutoLabel ? "خودکار" : "پاسخ اتوماتیک"}
          >
            {isSmartIntake ? (
              <svg className="message-item__auto-reply-icon" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden>
                <path d="M12 2a7 7 0 0 0-7 7v1.1A4.5 4.5 0 0 0 7.5 19h9A4.5 4.5 0 0 0 19 10.1V9a7 7 0 0 0-7-7zm0 2a5 5 0 0 1 5 5v.7l-.3.1A2.5 2.5 0 0 1 16.5 17h-9A2.5 2.5 0 0 1 7.3 9.8L7 9.7V9a5 5 0 0 1 5-5z" fill="currentColor"/>
                <circle cx="9" cy="12.5" r="1" fill="currentColor"/>
                <circle cx="15" cy="12.5" r="1" fill="currentColor"/>
                <path d="M9.5 15.2c.8.7 1.7 1 2.5 1s1.7-.3 2.5-1" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/>
              </svg>
            ) : (
              <svg className="message-item__auto-reply-icon" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden>
                <path d="M20 9V7c0-1.1-.9-2-2-2h-3c0-1.66-1.34-3-3-3S9 3.34 9 5H6c-1.1 0-2 .9-2 2v2c-1.66 0-3 1.34-3 3s1.34 3 3 3v4c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2v-4c1.66 0 3-1.34 3-3s-1.34-3-3-3zM7.5 11.5c0-.83.67-1.5 1.5-1.5s1.5.67 1.5 1.5S9.83 13 9 13s-1.5-.67-1.5-1.5zM16 17H8v-2h8v2zm-.5-4c-.83 0-1.5-.67-1.5-1.5S14.67 10 15.5 10s1.5.67 1.5 1.5S16.33 13 15.5 13z" fill="currentColor"/>
              </svg>
            )}
            <span>{isSmartIntake ? smartIntakeBadgeLabel : showOwnAutoLabel ? "خودکار" : "پاسخ اتوماتیک"}</span>
          </div>
        )}
        {hasForwardedBlock && (
          <ForwardedMessageBlock
            forwardedFrom={message.forwarded_from}
            ticket={ticket}
            avatarImages={avatarImages}
            onSourceClick={onForwardedSourceClick}
            onProfileClick={onForwardedProfileClick ?? onAvatarClick}
          />
        )}
        {messageAttachmentsEl}
        {healthRecordItem && (
          <HealthRecordFileLine
            item={healthRecordItem}
            onOpen={(e) => {
              e?.stopPropagation?.();
              healthRecordGallery.open([healthRecordItem], 0);
            }}
          />
        )}
        {healthRecordGallery.node}
        {!message.system && isItemShareMessage(message) ? (
          <HealthRecordShareCard message={message} isMine={isMine} ticketId={ticketId ?? message.ticket_id} />
        ) : betaCompactTopEnabled && narrowScreen && isP24System && p24IsLong ? (
          <P24Collapsible>{messageBodyEl}</P24Collapsible>
        ) : (
          messageBodyEl
        )}
        <div className={`message-bubble-footer${isMediaOnlyMessage ? " message-bubble-footer--media-overlay" : ""}`}>
          <div className="message-bubble-actions">
            <div className="message-timestamp">
              {message.edited_at && !message.system ? (
                <span className="message-edited-label">ویرایش‌شده</span>
              ) : null}
              <span className="time-display">{formatRelativeTime(message.created_at)}</span>
              {canCancelOutboundUpload ? null : isMine && isOptimisticPending ? (
              <span
                className="message-status-pending time-info-icon"
                title="در حال ارسال..."
                aria-label="در حال ارسال"
              >
                <PendingSpinnerIcon />
              </span>
            ) : isMine && isOptimisticFailed ? (
              <button
                type="button"
                className="message-status-failed time-info-icon"
                onClick={() => onRetryMessage?.(message._retryData)}
                title="تلاش مجدد برای ارسال پیام"
                aria-label="تلاش مجدد برای ارسال پیام"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M1 4v6h6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                  <path d="M23 20v-6h-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                  <path d="M20.49 9A9 9 0 0 0 5.64 5.64L1 10m22 4l-4.64 4.36A9 9 0 0 1 3.51 15" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              </button>
            ) : (
              <button
                type="button"
                className="time-info-icon"
                onClick={(e) => showTimeTooltip(e, message.created_at, isMine ? message.read_at : null)}
                title="نمایش تاریخ و زمان"
                aria-label="نمایش تاریخ و زمان"
              >
                {isMine && !isOptimisticPending && !isOptimisticFailed ? (
                  message.read_at ? (
                    <span className="message-tick-double" aria-hidden>
                      <TimeInfoIcon />
                      <TimeInfoIcon />
                    </span>
                  ) : (
                    <TimeInfoIcon />
                  )
                ) : (
                  <TimeInfoIcon />
                )}
              </button>
            )}
            </div>
            {isMine && isOptimisticFailed && message._errorMessage ? (
              <p className="message-item__error-text" role="alert">
                {message._errorMessage}
              </p>
            ) : null}
            {message.id && ticket && (() => {
              const viewerId = Number(ticket.viewer_remote_id);
              const ownerId = ticket.owner?.remote_id != null ? Number(ticket.owner.remote_id) : null;
              const assigneeId = ticket.assignee?.remote_id != null ? Number(ticket.assignee.remote_id) : null;
              const isOwnerOrAssignee =
                (ownerId != null && viewerId === ownerId) || (assigneeId != null && viewerId === assigneeId);
              const isWithinThreeDays = isMessageWithinFeedbackWindow(message);
              const senderId = Number(message.sender_remote_id ?? message.user?.remote_id ?? 0);
              const isSender = viewerId === senderId;
              const displayedFeedbackEmoji = message.feedback_emoji ?? optimisticLikeEmoji;
              if (isMine && isSender && message.feedback_emoji) {
                return (
                  <MessageFeedback
                    messageId={message.id}
                    currentFeedback={message.feedback_emoji}
                    canChangeFeedback={false}
                    onSuccess={onFeedbackSuccess}
                  />
                );
              }
              if (!isMine && isOwnerOrAssignee && isWithinThreeDays && onFeedbackSuccess) {
                return (
                  <MessageFeedback
                    messageId={message.id}
                    currentFeedback={displayedFeedbackEmoji}
                    canChangeFeedback={canChangeMessageFeedback(message)}
                    onSuccess={onFeedbackSuccess}
                    onTriggerOpen={onCloseActionsMenu}
                  />
                );
              }
              return null;
            })()}
            {!isMine && showReportPrompt && onOpenReportModal && (
              <button
                type="button"
                className="message-report-prompt__trigger"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenReportModal(message);
                }}
                title="گزارش تخلف"
                aria-label="گزارش تخلف"
              >
                <ReportViolationIcon size={10} />
                <span className="message-report-prompt__label">گزارش تخلف</span>
              </button>
            )}
          </div>
        </div>
        {linkButtons.length > 0 && (
          <div className="message-item__link-buttons">
            {linkButtons.map((b, idx) => (
              <a
                key={`${b.href}-${idx}`}
                className="message-item__link-button"
                href={b.href}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => {
                  e.stopPropagation();
                  handleChatRecoverySagaLinkClick(e, b.href);
                }}
              >
                <span>{b.label}</span>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M7 7l10 10M16 7H7v9" />
                </svg>
              </a>
            ))}
          </div>
        )}
      </div>
      {onQuoteMessage && swipeOffset > 8 && (
        <div
          className="message-swipe-reply-indicator"
          aria-hidden
          style={{ opacity: Math.min(swipeOffset / 60, 1) }}
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M7 11l-4 4 4 4"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M3 15h11a4 4 0 0 0 0-8H9"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      )}
      {!isMine && showSenderInfo && !isP24System && (() => {
        const colorId =
          assigneeAvatarId != null ? assigneeAvatarId : senderId;
        const avatarEl = (
          <UserAvatar
            className="message-item__user-avatar"
            remoteId={colorId}
            fullName={senderName}
            avatarUrl={avatarUrl || null}
            alt={senderName}
            style={{ width: "100%", height: "100%" }}
          />
        );
        return effectiveAvatarUserId != null && onAvatarClick ? (
          <button
            type="button"
            className="message-item__avatar message-item__avatar--clickable"
            title={senderName}
            aria-label="مشاهده پروفایل"
            onClick={(e) => {
              e.stopPropagation();
              onAvatarClick(effectiveAvatarUserId, {
                userDisplayName: senderName,
              });
            }}
          >
            {avatarEl}
          </button>
        ) : (
          <div className="message-item__avatar" title={senderName} aria-hidden>
            {avatarEl}
          </div>
        );
      })()}
      {!isMine && !showSenderInfo && !isP24System && <div className="message-item__avatar-spacer" />}
    </div>
  );
});

const MessageList = forwardRef(function MessageList({
  messages = [],
  unreadAnchor = null,
  currentUserRemoteId,
  ticketId,
  onAudioToTextSuccess,
  onImageClick,
  onVideoClick,
  onQuoteMessage,
  onForwardMessage,
  pinnedMessageId = null,
  onSetPinnedMessage,
  onDeleteMessage,
  onEditMessage,
  ticket,
  deletingMessageId,
  onRetryMessage,
  onCancelUpload,
  onFeedbackSuccess,
  onReconnectSync,
  quickChatActionsEnabled = false,
  isInitialLoading = false,
  onSendStarterMessage,
  starterSending = false,
  starterMessageEnabled = false,
  starterError = null,
  currentUserDisplayName = "کاربر",
  loadError = null,
  onRetryLoad,
  loadRetrying = false,
  selectionMode = false,
  selectedMessageIds = null,
  onToggleMessageSelection,
  onEnterSelectionMode,
  blockStatus = null,
  onBlockStatusChange,
  onActionsMenuItemSelect,
  preferSmartIntakeForUntaggedBot = null,
  intakeSessionCreatedAt = null,
}, ref) {
  const selectedIdSet = useMemo(() => {
    if (!selectedMessageIds) return new Set();
    if (selectedMessageIds instanceof Set) return selectedMessageIds;
    return new Set(selectedMessageIds);
  }, [selectedMessageIds]);

  useEffect(() => {
    if (selectionMode) {
      setActionsMenu(getClosedActionsMenuState());
      actionsMenuBtnRef.current = null;
    }
  }, [selectionMode]);
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { openProfile } = useUserProfileModal();
  const [highlightedMessageId, setHighlightedMessageId] = useState(null);
  const highlightTimeoutRef = useRef(null);
  const [actionsMenu, setActionsMenu] = useState(getClosedActionsMenuState);
  const [downloadingAudioMessageId, setDownloadingAudioMessageId] = useState(null);
  const actionsMenuBtnRef = useRef(null);
  const actionsMenuPortalRef = useRef(null);
  const actionsMenuOpenedAtRef = useRef(0);
  const [actionsMenuInputBlocked, setActionsMenuInputBlocked] = useState(false);
  const reactionBarPortalRef = useRef(null);
  const [reportModalState, setReportModalState] = useState({
    open: false,
    message: null,
    previousMessage: null,
    nextMessage: null,
    reason: "",
    alsoBlockUser: false,
    durationType: "permanent",
    durationPresetId: DEFAULT_BLOCK_DURATION_PRESET_ID,
    submitting: false,
  });
  const [connectionStatus, setConnectionStatus] = useState(() => getConnectionStatus());
  const reconnectSyncPendingRef = useRef(false);
  const [isReconnectSyncing, setIsReconnectSyncing] = useState(false);
  const [showReconnectSuccess, setShowReconnectSuccess] = useState(false);
  const [externalLinkModalState, setExternalLinkModalState] = useState({
    open: false,
    url: "",
    domain: "",
  });
  const isReconnectSyncingRef = useRef(false);
  const reconnectAttemptIdRef = useRef(0);
  const syncedReconnectAttemptIdRef = useRef(0);
  const wasHiddenRef = useRef(
    typeof document !== "undefined" ? document.visibilityState === "hidden" : false
  );
  const connectionInterruptedWhileHiddenRef = useRef(false);
  const lastResumeSyncAtRef = useRef(0);

  useEffect(() => {
    isReconnectSyncingRef.current = isReconnectSyncing;
  }, [isReconnectSyncing]);

  useEffect(() => {
    if (!showReconnectSuccess) return;
    notifyConnectionRestored();
    const timerId = window.setTimeout(() => {
      setShowReconnectSuccess(false);
    }, 3000);
    return () => window.clearTimeout(timerId);
  }, [showReconnectSuccess]);

  useEffect(() => {
    setConnectionSyncing(isReconnectSyncing);
    return () => setConnectionSyncing(false);
  }, [isReconnectSyncing]);

  useEffect(() => {
    const unsubscribe = subscribeToConnectionStatus(setConnectionStatus);
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!wasHiddenRef.current) return;
    if (connectionStatus.state !== "connected") {
      connectionInterruptedWhileHiddenRef.current = true;
    }
  }, [connectionStatus.state]);

  const runReconnectSync = useCallback(
    async (attemptId) => {
      if (syncedReconnectAttemptIdRef.current === attemptId) return;
      syncedReconnectAttemptIdRef.current = attemptId;

      if (typeof onReconnectSync !== "function") {
        reconnectSyncPendingRef.current = false;
        if (isReconnectSyncingRef.current) setIsReconnectSyncing(false);
        return;
      }

      try {
        await onReconnectSync();
      } catch (error) {
        console.error("Reconnect sync failed:", error);
      } finally {
        if (reconnectAttemptIdRef.current === attemptId) {
          reconnectSyncPendingRef.current = false;
          if (isReconnectSyncingRef.current) setIsReconnectSyncing(false);
          setShowReconnectSuccess(true);
        }
      }
    },
    [onReconnectSync]
  );

  useEffect(() => {
    if (!reconnectSyncPendingRef.current) return;
    if (connectionStatus.state !== "connected") return;
    const attemptId = reconnectAttemptIdRef.current;
    void runReconnectSync(attemptId);
  }, [connectionStatus.state, runReconnectSync]);

  useEffect(() => {
    const url = getWebSocketUrl();
    if (!url) return;
    ensureConnection(url);
  }, [ticketId]);

  const handleReconnect = useCallback(() => {
    const url = getWebSocketUrl();
    if (!url) {
      showErrorToast("آدرس اتصال پیام‌ها در دسترس نیست.");
      return;
    }
    reconnectAttemptIdRef.current += 1;
    reconnectSyncPendingRef.current = true;
    syncedReconnectAttemptIdRef.current = 0;
    setShowReconnectSuccess(false);
    if (!isReconnectSyncingRef.current) setIsReconnectSyncing(true);
    reconnectConnection(url);
  }, []);

  useEffect(() => {
    return registerReconnectHandler(handleReconnect);
  }, [handleReconnect]);

  const scheduleResumeSync = useCallback(
    (forceReconnect = false) => {
      if (!forceReconnect && !connectionInterruptedWhileHiddenRef.current) return;

      const now = Date.now();
      if (now - lastResumeSyncAtRef.current < 3000) return;

      const url = getWebSocketUrl();
      if (!url) return;

      lastResumeSyncAtRef.current = now;
      connectionInterruptedWhileHiddenRef.current = false;
      reconnectAttemptIdRef.current += 1;
      reconnectSyncPendingRef.current = true;
      syncedReconnectAttemptIdRef.current = 0;
      setShowReconnectSuccess(false);
      if (!isReconnectSyncingRef.current) setIsReconnectSyncing(true);

      if (!forceReconnect && connectionStatus.state === "connected") {
        void runReconnectSync(reconnectAttemptIdRef.current);
        return;
      }

      reconnectConnection(url);
    },
    [connectionStatus.state, runReconnectSync]
  );

  const prevConnectionStateRef = useRef(connectionStatus.state);
  useEffect(() => {
    const prevState = prevConnectionStateRef.current;
    prevConnectionStateRef.current = connectionStatus.state;
    const wasDisconnected = prevState === "closed" || prevState === "error";
    if (wasDisconnected && connectionStatus.state === "connected") {
      scheduleResumeSync(true);
    }
  }, [connectionStatus.state, scheduleResumeSync]);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (typeof document === "undefined") return;
      const isVisible = document.visibilityState === "visible";
      if (!isVisible) {
        wasHiddenRef.current = true;
        connectionInterruptedWhileHiddenRef.current = connectionStatus.state !== "connected";
        return;
      }
      if (wasHiddenRef.current) {
        wasHiddenRef.current = false;
        scheduleResumeSync(connectionStatus.state !== "connected");
      }
    };

    const handleFocus = () => {
      if (wasHiddenRef.current) {
        wasHiddenRef.current = false;
        scheduleResumeSync(connectionStatus.state !== "connected");
      }
    };

    const handlePageShow = () => {
      if (wasHiddenRef.current || connectionStatus.state !== "connected") {
        wasHiddenRef.current = false;
        scheduleResumeSync(connectionStatus.state !== "connected");
      }
    };

    const handleOnline = () => {
      scheduleResumeSync(true);
    };

    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", handleVisibilityChange);
    }
    if (typeof window !== "undefined") {
      window.addEventListener("focus", handleFocus);
      window.addEventListener("pageshow", handlePageShow);
      window.addEventListener("online", handleOnline);
    }

    return () => {
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", handleVisibilityChange);
      }
      if (typeof window !== "undefined") {
        window.removeEventListener("focus", handleFocus);
        window.removeEventListener("pageshow", handlePageShow);
        window.removeEventListener("online", handleOnline);
      }
    };
  }, [connectionStatus.state, scheduleResumeSync]);

  useEffect(() => () => {
    if (highlightTimeoutRef.current) clearTimeout(highlightTimeoutRef.current);
  }, []);

  const handleActionsMenuToggle = useCallback((e, message) => {
    const msgKey = getMessageActionsKey(message);
    if (actionsMenu.message && getMessageActionsKey(actionsMenu.message) === msgKey) {
      setActionsMenu(getClosedActionsMenuState());
      actionsMenuBtnRef.current = null;
      return;
    }
    const rect = e.currentTarget?.getBoundingClientRect?.() ?? null;
    const { anchorX, anchorY } = getActionsMenuAnchors(e.clientX, e.clientY);
    actionsMenuBtnRef.current = e.currentTarget;
    actionsMenuOpenedAtRef.current = Date.now();
    setActionsMenu({ message, rect, anchorX, anchorY });
  }, [actionsMenu.message]);

  const shieldGhostMenuActivation = useCallback((e) => {
    if (Date.now() - actionsMenuOpenedAtRef.current >= ACTIONS_MENU_GHOST_CLICK_MS) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    if (typeof e.stopImmediatePropagation === "function") {
      e.stopImmediatePropagation();
    }
  }, []);

  useEffect(() => {
    if (!actionsMenu.message) {
      setActionsMenuInputBlocked(false);
      return undefined;
    }
    setActionsMenuInputBlocked(true);
    const timer = window.setTimeout(() => {
      setActionsMenuInputBlocked(false);
    }, ACTIONS_MENU_GHOST_CLICK_MS);
    return () => window.clearTimeout(timer);
  }, [actionsMenu.message, actionsMenu.anchorX, actionsMenu.anchorY, actionsMenu.rect]);

  const closeActionsMenu = useCallback(() => {
    setActionsMenu(getClosedActionsMenuState());
    actionsMenuBtnRef.current = null;
  }, []);

  const healthRecordState = useHealthRecord();
  const [healthRecordMoveItem, setHealthRecordMoveItem] = useState(null);
  const handleHealthRecordMove = useCallback(async (kind) => {
    const item = healthRecordMoveItem;
    setHealthRecordMoveItem(null);
    if (!item) return;
    try {
      await moveHealthRecordItem(item.id, kind);
      refreshHealthRecord();
    } catch (err) {
      showErrorToast(toUserMessage(err?.message, "انجام نشد."));
    }
  }, [healthRecordMoveItem]);
  const handleHealthRecordRemove = useCallback(async (item) => {
    try {
      await removeHealthRecordItem(item.id);
      refreshHealthRecord();
    } catch (err) {
      showErrorToast(toUserMessage(err?.message, "انجام نشد."));
    }
  }, []);

  const finishActionsMenuSelection = useCallback(() => {
    setActionsMenu(getClosedActionsMenuState());
    actionsMenuBtnRef.current = null;
    onActionsMenuItemSelect?.();
  }, [onActionsMenuItemSelect]);

  const openActionsMenuForMessage = useCallback((message, gesture) => {
    if (!message) return;
    const msgKey = getMessageActionsKey(message);
    if (actionsMenu.message && getMessageActionsKey(actionsMenu.message) === msgKey) {
      setActionsMenu(getClosedActionsMenuState());
      actionsMenuBtnRef.current = null;
      return;
    }
    const rect = gesture?.currentTarget?.getBoundingClientRect?.() ?? null;
    const { anchorX, anchorY } = getActionsMenuAnchors(gesture?.clientX, gesture?.clientY);
    actionsMenuBtnRef.current = gesture?.currentTarget ?? null;
    actionsMenuOpenedAtRef.current = Date.now();
    setActionsMenu({ message, rect, anchorX, anchorY });
  }, [actionsMenu.message]);

  useImperativeHandle(ref, () => ({
    openActionsMenuForMessage,
    closeActionsMenu,
  }), [openActionsMenuForMessage, closeActionsMenu]);

  useEffect(() => {
    if (!actionsMenu.message) return;
    const handler = (e) => {
      const inBtn = actionsMenuBtnRef.current?.contains(e.target);
      const inMenu = actionsMenuPortalRef.current?.contains(e.target);
      const inReaction = reactionBarPortalRef.current?.contains(e.target);
      if (!inBtn && !inMenu && !inReaction) {
        setActionsMenu(getClosedActionsMenuState());
        actionsMenuBtnRef.current = null;
      }
    };
    document.addEventListener("mousedown", handler);
    document.addEventListener("touchstart", handler, { passive: true });
    return () => {
      document.removeEventListener("mousedown", handler);
      document.removeEventListener("touchstart", handler);
    };
  }, [actionsMenu.message]);

  useEffect(() => {
    if (!actionsMenu.message || !actionsMenu.rect) return;
    const onResize = () => {
      if (actionsMenuBtnRef.current) {
        const rect = actionsMenuBtnRef.current.getBoundingClientRect();
        setActionsMenu((prev) => prev.message ? { ...prev, rect } : prev);
      }
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [actionsMenu.message]);

  const handleQuoteClick = useCallback((quotedMessageId) => {
    const el = document.querySelector(`[data-message-id="${quotedMessageId}"]`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      setHighlightedMessageId(quotedMessageId);
      if (highlightTimeoutRef.current) clearTimeout(highlightTimeoutRef.current);
      highlightTimeoutRef.current = setTimeout(() => {
        setHighlightedMessageId(null);
        highlightTimeoutRef.current = null;
      }, 2500);
    }
  }, []);

  const handleForwardedSourceClick = useCallback(
    (sourceTicketId, sourceMessageId) => {
      if (!sourceTicketId) return;
      if (Number(sourceTicketId) === Number(ticketId)) {
        if (sourceMessageId) handleQuoteClick(sourceMessageId);
        return;
      }
      const path = sourceMessageId
        ? `/chats/${sourceTicketId}?m=${sourceMessageId}`
        : `/chats/${sourceTicketId}`;
      navigate(path);
    },
    [navigate, ticketId, handleQuoteClick]
  );

  const forwardedSenderIdCacheRef = useRef(new Map());

  const handleForwardedProfileClick = useCallback(
    async (forwardedFrom, ticketForMatch) => {
      if (!forwardedFrom) return;

      const senderName = String(forwardedFrom.sender_name || "").trim() || "کاربر";
      const cacheKey = [
        forwardedFrom.message_id ?? "",
        forwardedFrom.ticket_id ?? "",
        senderName,
      ].join("|");

      let userId =
        forwardedSenderIdCacheRef.current.get(cacheKey) ??
        resolveForwardedSenderRemoteId(forwardedFrom, ticketForMatch);

      if (userId == null && senderName !== "کاربر") {
        try {
          userId = await findUserRemoteIdByDisplayName(senderName);
        } catch {
          userId = null;
        }
      }

      if (userId == null) {
        showErrorToast("پروفایل این کاربر در دسترس نیست.");
        return;
      }

      forwardedSenderIdCacheRef.current.set(cacheKey, userId);
      openProfile(userId, {
        currentUserRemoteId: currentUserRemoteId ?? undefined,
        userDisplayName: senderName,
        currentTicketId: ticketId ?? null,
      });
    },
    [openProfile, currentUserRemoteId, ticketId]
  );

  useEffect(() => {
    const raw = searchParams.get("m");
    if (!raw || !ticketId) return undefined;
    const messageId = Number(raw);
    if (!messageId) return undefined;

    const clearHighlightParam = () => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.delete("m");
          return next;
        },
        { replace: true }
      );
    };

    const tryHighlight = () => {
      const el = document.querySelector(`[data-message-id="${messageId}"]`);
      if (!el) return false;
      handleQuoteClick(messageId);
      clearHighlightParam();
      return true;
    };

    if (tryHighlight()) return undefined;

    const intervalId = window.setInterval(() => {
      if (tryHighlight()) window.clearInterval(intervalId);
    }, 200);
    const timeoutId = window.setTimeout(() => window.clearInterval(intervalId), 10000);

    return () => {
      window.clearInterval(intervalId);
      window.clearTimeout(timeoutId);
    };
  }, [searchParams, ticketId, messages, handleQuoteClick, setSearchParams]);

  // callback پایدار برای کلیک روی آواتار؛ تابع inline در map باعث رندر مجدد همه‌ی MessageItemها می‌شد
  const handleAvatarClick = useCallback(
    (userId, opts) =>
      openProfile(userId, { ...opts, currentUserRemoteId: currentUserRemoteId ?? undefined }),
    [openProfile, currentUserRemoteId]
  );

  // آواتارها مانند فرانت قدیم: گرفتن تصویر با API جداگانه
  const [avatarImages, setAvatarImages] = useState({});

  const fetchUserAvatar = useCallback(async (userId) => {
    if (!userId) return;
    setAvatarImages((prev) => ({
      ...prev,
      [userId]: getPazireshAvatarUrl(userId),
    }));
  }, []);

  // گرفتن آواتار برای همه‌ی کاربران منحصربه‌فرد در پیام‌ها (الگوی فرانت قبلی)
  // و همچنین آواتار اساینی برای پیام‌های پاسخ اتوماتیک
  useEffect(() => {
    if (isBrowserOffline()) return;
    if (!messages || messages.length === 0) return;

    const uniqueUserIds = new Set();
    messages.forEach((msg) => {
      if (msg?.user?.remote_id && !msg.system && !msg.user.hide_avatar) {
        uniqueUserIds.add(msg.user.remote_id);
      }
      if (isAutoReplyMessage(msg) && ticket?.assignee?.remote_id != null) {
        uniqueUserIds.add(Number(ticket.assignee.remote_id));
      }
      const forwardedSenderId = resolveForwardedSenderRemoteId(msg?.forwarded_from, ticket);
      if (forwardedSenderId != null) {
        uniqueUserIds.add(forwardedSenderId);
      }
    });

    uniqueUserIds.forEach((userId) => {
      if (avatarImages[userId] === undefined) {
        fetchUserAvatar(userId);
      }
    });
  }, [messages, fetchUserAvatar, avatarImages, ticket?.assignee?.remote_id, ticket]);

  // تلاش برای استنتاج remote_id کاربر فعلی از روی پیام‌هایی که is_current_user_owner=true دارند
  const inferredCurrentUserId = useMemo(() => {
    for (const msg of messages) {
      if (msg && msg.is_current_user_owner && msg.user?.remote_id != null) {
        return Number(msg.user.remote_id);
      }
    }
    return null;
  }, [messages]);

  // شناسه مؤثر کاربر فعلی: اولویت با prop و بعد مقدار استنتاج‌شده
  const effectiveCurrentUserId = useMemo(() => {
    if (currentUserRemoteId != null) return Number(currentUserRemoteId);
    return inferredCurrentUserId;
  }, [currentUserRemoteId, inferredCurrentUserId]);

  /** پرداخت ایزی‌بوک فقط برای مالک تیکت؛ برای اساینی/بقیه غیرفعال */
  const canEasybookPayAsOwner = useMemo(() => {
    const ownerRid = ticket?.owner?.remote_id;
    if (ownerRid == null) return false;
    const ownerId = Number(ownerRid);
    if (!Number.isFinite(ownerId)) return false;

    const viewerFromTicket =
      ticket?.viewer_remote_id != null && String(ticket.viewer_remote_id).trim() !== ""
        ? Number(ticket.viewer_remote_id)
        : null;
    if (viewerFromTicket != null && Number.isFinite(viewerFromTicket)) {
      return viewerFromTicket === ownerId;
    }
    if (effectiveCurrentUserId != null && Number.isFinite(Number(effectiveCurrentUserId))) {
      return Number(effectiveCurrentUserId) === ownerId;
    }
    return false;
  }, [ticket?.owner?.remote_id, ticket?.viewer_remote_id, effectiveCurrentUserId]);

  const isAssigneeViewer = useMemo(() => {
    const assigneeRid = ticket?.assignee?.remote_id;
    if (assigneeRid == null) return false;
    const assigneeId = Number(assigneeRid);
    if (!Number.isFinite(assigneeId)) return false;
    const viewerFromTicket =
      ticket?.viewer_remote_id != null && String(ticket.viewer_remote_id).trim() !== ""
        ? Number(ticket.viewer_remote_id)
        : null;
    if (viewerFromTicket != null && Number.isFinite(viewerFromTicket)) {
      return viewerFromTicket === assigneeId;
    }
    if (effectiveCurrentUserId != null && Number.isFinite(Number(effectiveCurrentUserId))) {
      return Number(effectiveCurrentUserId) === assigneeId;
    }
    return false;
  }, [ticket?.assignee?.remote_id, ticket?.viewer_remote_id, effectiveCurrentUserId]);

  const easybookBannerTicketId =
    ticketId != null && String(ticketId).trim() !== ""
      ? ticketId
      : ticket?.id != null
        ? ticket.id
        : null;

  /** وضعیت ۵ = بسته (مطابق ChatHeader و PUT با status_id: 5) */
  const closeChatDisabledByTicketStatus = useMemo(() => {
    const raw = ticket?.status_id ?? ticket?.ticket_status;
    if (raw == null) return false;
    return Number(raw) === 5;
  }, [ticket?.status_id, ticket?.ticket_status]);

  // ترتیب پیام‌ها از ChatPage می‌آید (API/WS + خوش‌بینانه همیشه آخر) — دوباره sort نکن.
  const sortedMessages = useMemo(() => {
    const list = messages || [];
    if (!betaP24SenderEnabled) return list;
    // فرم پیش‌پذیرشی که خودِ صاحب گفتگو پر کرده، پیام خودِ اوست
    return attributePatientIntakeToOwner(list, ticket);
  }, [messages, ticket]);
  const formerOwnerIds = useMemo(() => collectFormerOwnerIds(messages), [messages]);
  const easybookActionPart = useMemo(
    () => findLatestEasybookActionPart(sortedMessages, quickChatActionsEnabled),
    [sortedMessages, quickChatActionsEnabled]
  );
  const easybookPaymentStatus = useMemo(
    () => getEasybookPaymentStatus(sortedMessages, ticket, quickChatActionsEnabled),
    [sortedMessages, ticket, quickChatActionsEnabled]
  );
  const [isEasybookSubmitting, setIsEasybookSubmitting] = useState(false);
  const handleEasybookBannerAction = useCallback(async () => {
    if (!easybookActionPart || isEasybookSubmitting || !canEasybookPayAsOwner) return;
    setIsEasybookSubmitting(true);
    try {
      await executeQuickChatAction(easybookActionPart);
    } catch (error) {
      console.error("Easybook banner action failed:", error);
      showErrorToast(toUserMessage(error?.message, "در برقراری ارتباط با سرویس رزرو خطا رخ داد."));
    } finally {
      setIsEasybookSubmitting(false);
    }
  }, [easybookActionPart, isEasybookSubmitting, canEasybookPayAsOwner]);

  useEffect(() => {
    if (!DEBUG_MESSAGE_OWNERSHIP || sortedMessages.length === 0) return;
    const log = sortedMessages.map((msg, index) => {
      const previous = index > 0 ? sortedMessages[index - 1] : null;
      const isGrouped = shouldGroupMessages(msg, previous);
      const showSenderInfo = shouldShowSenderInfo(msg, previous);
      const isMine = isMessageFromCurrentUser(msg, effectiveCurrentUserId);
      const senderId = getSenderId(msg);
      const styleClasses = [
        isMine ? "message-item--owner" : "message-item--other",
        isGrouped ? "message-item--grouped" : null,
        msg.system ? "message-item--system" : null,
      ]
        .filter(Boolean)
        .join(" ");
      return {
        id: msg.id,
        bodyPreview: (msg.body || "").slice(0, 30),
        sender_remote_id: msg.sender_remote_id,
        "user.remote_id": msg.user?.remote_id,
        senderId,
        senderName: msg.user?.full_name || msg.user?.name || "—",
        owner: msg.owner,
        is_current_user_owner: msg.is_current_user_owner,
        inferredCurrentUserId,
        effectiveCurrentUserId,
        isMine,
        styleClasses,
      };
    });
    console.groupCollapsed(
      `[MessageList] ${sortedMessages.length} پیام | inferredCurrentUserId=${inferredCurrentUserId}`
    );
    console.table(log);
    log.forEach((r) => {
      console.log(
        `#${r.id} → ${r.isMine ? "کاربر فعلی (من)" : "کاربر دیگر"} | sender=${r.senderId} | style: ${r.styleClasses}`
      );
    });
    console.groupEnd();
  }, [sortedMessages, inferredCurrentUserId]);

  const actionsMenuMsg = actionsMenu.message;
  const actionsMenuRect = actionsMenu.rect;

  const canReactToActionsMenuMsg = useMemo(() => {
    if (!actionsMenuMsg || !ticket || effectiveCurrentUserId == null) return false;
    const isMine = isMessageFromCurrentUser(actionsMenuMsg, effectiveCurrentUserId);
    if (isMine) return false;

    const viewerId = Number(ticket.viewer_remote_id ?? 0);
    const ownerId =
      ticket.owner?.remote_id != null ? Number(ticket.owner.remote_id) : null;
    const assigneeId =
      ticket.assignee?.remote_id != null ? Number(ticket.assignee.remote_id) : null;
    const isOwnerOrAssignee =
      (ownerId != null && viewerId === ownerId) ||
      (assigneeId != null && viewerId === assigneeId);
    const isWithinThreeDays = isMessageWithinFeedbackWindow(actionsMenuMsg);

    if (!isOwnerOrAssignee || !isWithinThreeDays || !onFeedbackSuccess) return false;
    if (!actionsMenuMsg.feedback_emoji) return true;
    return canChangeMessageFeedback(actionsMenuMsg);
  }, [actionsMenuMsg, ticket, effectiveCurrentUserId, onFeedbackSuccess]);

  const openReportModalForMessage = useCallback(
    (message) => {
      if (!message) return;
      const msgKey = getMessageActionsKey(message);
      const idx = sortedMessages.findIndex(
        (m) => getMessageActionsKey(m) === msgKey
      );
      const previousMessage = idx > 0 ? sortedMessages[idx - 1] : null;
      const nextMessage =
        idx >= 0 && idx + 1 < sortedMessages.length ? sortedMessages[idx + 1] : null;
      setReportModalState({
        open: true,
        message,
        previousMessage,
        nextMessage,
        reason: VIOLATION_REASONS[0]?.reportCode ?? "",
        alsoBlockUser: false,
        durationType: "permanent",
        durationPresetId: DEFAULT_BLOCK_DURATION_PRESET_ID,
        submitting: false,
      });
    },
    [sortedMessages]
  );

  const closeReportModal = useCallback(() => {
    setReportModalState((s) => ({
      ...s,
      open: false,
      submitting: false,
    }));
  }, []);

  const handleChangeReportReason = useCallback((value) => {
    setReportModalState((s) => ({
      ...s,
      reason: value,
    }));
  }, []);

  const canAlsoBlockInReportModal = useMemo(() => {
    const otherPerson = getOtherPersonFromTicket(ticket);
    return !blockStatus?.is_blocked && otherPerson?.remote_id != null;
  }, [ticket, blockStatus?.is_blocked]);

  const handleSubmitReport = useCallback(async () => {
    if (!reportModalState.message || reportModalState.submitting) return;
    const {
      message,
      previousMessage,
      nextMessage,
      reason,
      alsoBlockUser,
      durationType,
      durationPresetId,
    } = reportModalState;

    if (!reason) {
      showErrorToast("لطفاً دلیل گزارش را انتخاب کنید.");
      return;
    }

    const violationReason = getViolationReasonByReportCode(reason);
    if (!violationReason) {
      showErrorToast("دلیل گزارش معتبر نیست.");
      return;
    }

    const otherPerson = getOtherPersonFromTicket(ticket);
    const canAlsoBlock = !blockStatus?.is_blocked && otherPerson?.remote_id != null;
    const durationPreset =
      durationType === "temporary"
        ? BLOCK_DURATION_PRESETS.find((preset) => preset.id === durationPresetId)
        : null;

    if (alsoBlockUser && canAlsoBlock) {
      if (durationType === "temporary" && !durationPreset) {
        showErrorToast("مدت مسدود کردن را انتخاب کنید.");
        return;
      }
    }

    setReportModalState((state) => ({ ...state, submitting: true }));

    const reportPayload = buildReportMessagePayload({
      ticketId,
      ticket,
      message,
      previousMessage,
      nextMessage,
      reason: violationReason.reportCode,
    });

    const requests = [reportMessage(reportPayload)];

    if (alsoBlockUser && canAlsoBlock) {
      const blockPayload = {
        blocked_remote_id: otherPerson.remote_id,
        reason_code: violationReason.blockCode,
        is_permanent: durationType === "permanent",
      };
      if (durationType === "temporary") {
        blockPayload.duration_days = durationPreset.days;
      }
      requests.push(blockUserApi(ticketId, blockPayload));
    }

    try {
      const results = await Promise.allSettled(requests);
      const reportResult = results[0];
      const blockResult = results[1];

      if (reportResult.status === "rejected") {
        throw reportResult.reason;
      }

      if (alsoBlockUser && blockResult?.status === "rejected") {
        showSuccessToast("گزارش تخلف ثبت شد، اما مسدود کردن کاربر ناموفق بود.");
        onBlockStatusChange?.();
        closeReportModal();
        return;
      }

      if (alsoBlockUser && blockResult?.status === "fulfilled") {
        showSuccessToast("گزارش تخلف ثبت شد و کاربر مسدود شد.");
        onBlockStatusChange?.();
      } else {
        showSuccessToast(toUserMessage(reportResult.value?.message, "گزارش پیام با موفقیت ثبت شد."));
      }
      closeReportModal();
    } catch (err) {
      console.error("Error reporting message:", err);
      showErrorToast(toUserMessage(err?.message, "در برقراری ارتباط برای ارسال گزارش مشکلی پیش آمد."));
      setReportModalState((state) => ({ ...state, submitting: false }));
    }
  }, [reportModalState, ticketId, ticket, blockStatus, onBlockStatusChange, closeReportModal]);

  const handleExternalLinkClick = useCallback((event, href) => {
    if (!href || typeof window === "undefined") return;
    if (isChatRecoverySagaUrl(href)) return;
    const domain = getDomainFromHref(href);
    if (!domain) return;
    if (isPaziresh24Domain(domain)) return;
    event.preventDefault();
    event.stopPropagation();
    setExternalLinkModalState({
      open: true,
      url: href,
      domain,
    });
  }, []);

  const closeExternalLinkModal = useCallback(() => {
    setExternalLinkModalState((s) => ({
      ...s,
      open: false,
    }));
  }, []);

  const handleConfirmExternalLink = useCallback(() => {
    if (externalLinkModalState.url && typeof window !== "undefined") {
      window.open(externalLinkModalState.url, "_blank", "noopener,noreferrer");
    }
    closeExternalLinkModal();
  }, [externalLinkModalState.url, closeExternalLinkModal]);

  if (!messages.length) {
    if (isInitialLoading) {
      return null;
    }
    if (loadError) {
      return (
        <div className="message-list message-list--empty message-list--error" dir="rtl">
          <ErrorState
            embedded
            showBack={false}
            status={loadError.status}
            message={loadError.message}
            onRetry={onRetryLoad}
            retrying={loadRetrying}
          />
        </div>
      );
    }
    return (
      <div className="message-list message-list--empty" dir="rtl">
        {starterMessageEnabled && onSendStarterMessage ? (
          <EmptyChatStarter
            displayName={currentUserDisplayName}
            onSend={onSendStarterMessage}
            sending={starterSending}
            error={starterError}
          />
        ) : (
          <p>{starterError || "هنوز پیامی در این گفتگو نیست."}</p>
        )}
      </div>
    );
  }

  return (
    <div className="message-list" dir="rtl">
      {easybookPaymentStatus === "unpaid" && (
        <EasybookPaymentBanner
          actionPart={easybookActionPart}
          isSubmitting={isEasybookSubmitting}
          onAction={handleEasybookBannerAction}
          canPayAsOwner={canEasybookPayAsOwner}
          isAssigneeViewer={isAssigneeViewer}
          ticketId={easybookBannerTicketId}
          onCloseChatSuccess={onFeedbackSuccess}
          closeChatDisabledByStatus={closeChatDisabledByTicketStatus}
        />
      )}
      {sortedMessages.map((msg, index) => {
        const previous = index > 0 ? sortedMessages[index - 1] : null;
        const isGrouped = shouldGroupMessages(msg, previous);
        const showSenderInfo = shouldShowSenderInfo(msg, previous);
        const showDateSeparator = shouldShowDateSeparator(msg, previous);
        const isMine = isMessageFromCurrentUser(msg, effectiveCurrentUserId);
        const msgId = msg.id != null ? Number(msg.id) : null;
        const isSelected =
          selectionMode && msgId != null && !Number.isNaN(msgId) && selectedIdSet.has(msgId);
        return (
          <Fragment key={msg._clientSendId || msg._messageKey || msg.id || `msg-${index}`}>
            {showDateSeparator && <DateSeparator date={msg.created_at} />}
            {unreadAnchor && (msg.id ?? msg._messageKey) === unreadAnchor.key ? (
              <div className="message-unread-divider" role="separator">
                <span>{unreadAnchor.count.toLocaleString("fa-IR")} پیام خوانده‌نشده</span>
              </div>
            ) : null}
            <MessageItem
              message={msg}
              viewerRemoteId={effectiveCurrentUserId}
              formerOwnerIds={formerOwnerIds}
              isMine={!!isMine}
              isGrouped={isGrouped}
              showSenderInfo={showSenderInfo}
              avatarImages={avatarImages}
              ticketId={ticketId}
              onAudioToTextSuccess={onAudioToTextSuccess}
              onImageClick={onImageClick}
              onVideoClick={onVideoClick}
              onQuoteClick={handleQuoteClick}
              onQuoteMessage={selectionMode ? undefined : onQuoteMessage}
              onForwardMessage={onForwardMessage}
              onForwardedSourceClick={handleForwardedSourceClick}
              onForwardedProfileClick={handleForwardedProfileClick}
              onDeleteMessage={onDeleteMessage}
              onEditMessage={onEditMessage}
              ticket={ticket}
              deletingMessageId={deletingMessageId}
              onRetryMessage={onRetryMessage}
              onCancelUpload={onCancelUpload}
              onFeedbackSuccess={onFeedbackSuccess}
              isHighlighted={highlightedMessageId != null && (msg.id == highlightedMessageId || msg._messageKey === highlightedMessageId)}
              onActionsMenuToggle={selectionMode ? undefined : handleActionsMenuToggle}
              onCloseActionsMenu={closeActionsMenu}
              onAvatarClick={handleAvatarClick}
              onExternalLinkClick={handleExternalLinkClick}
              quickChatActionsEnabled={quickChatActionsEnabled}
              easybookPayAllowedForViewer={canEasybookPayAsOwner}
              selectionMode={selectionMode}
              isSelected={isSelected}
              onToggleSelection={onToggleMessageSelection}
              onEnterSelectionMode={onEnterSelectionMode}
              onOpenReportModal={openReportModalForMessage}
              preferSmartIntakeForUntaggedBot={preferSmartIntakeForUntaggedBot}
              intakeSessionCreatedAt={intakeSessionCreatedAt}
            />
          </Fragment>
        );
      })}
      <div className="message-list__end" aria-hidden="true" />
      {actionsMenuMsg && actionsMenuRect && (() => {
        const actionsMenuIsMine = isMessageFromCurrentUser(
          actionsMenuMsg,
          effectiveCurrentUserId
        );
        let menuItemCount = 1; // رونوشت (کپی متن)
        if (onQuoteMessage) menuItemCount += 1;
        if (onEnterSelectionMode && isMessageForwardable(actionsMenuMsg)) menuItemCount += 1;
        if (onForwardMessage && isMessageForwardable(actionsMenuMsg)) menuItemCount += 1;
        if (!actionsMenuIsMine) menuItemCount += 1;
        if (
          onEditMessage &&
          isMessageEditable(actionsMenuMsg, actionsMenuIsMine, ticket)
        ) {
          menuItemCount += 1;
        }
        if (
          onDeleteMessage &&
          isMessageDeletable(actionsMenuMsg, actionsMenuIsMine, ticket)
        ) {
          menuItemCount += 1;
        }
        const actionsMenuRecordItem =
          healthRecordState.enabled && actionsMenuIsMine
            ? recordItemForMessage(healthRecordState.byAttachment, actionsMenuMsg)
            : null;
        if (actionsMenuRecordItem) menuItemCount += 2;
        const downloadableAudioAttachments = getDownloadableAudioAttachments(actionsMenuMsg);
        const canDownloadAudio = downloadableAudioAttachments.length > 0;
        if (canDownloadAudio) menuItemCount += 1;
        const menuEstHeight = menuItemCount * ACTIONS_MENU_ITEM_HEIGHT + 8;
        const menuEstWidth = 180;
        const menuPosition = computeActionsMenuFixedStyle({
          anchorX: actionsMenu.anchorX,
          anchorY: actionsMenu.anchorY,
          bubbleRect: actionsMenuRect,
          menuEstWidth,
          menuEstHeight,
        });

        return createPortal(
          <>
            <div
              ref={actionsMenuPortalRef}
              className={`message-actions-menu message-actions-menu--fixed message-actions-menu--beta${
                actionsMenuInputBlocked ? " message-actions-menu--input-blocked" : ""
              }`}
              role="menu"
              onClickCapture={shieldGhostMenuActivation}
              onTouchEndCapture={shieldGhostMenuActivation}
              onPointerUpCapture={shieldGhostMenuActivation}
              style={{
                ...menuPosition,
                minWidth: "150px",
                zIndex: 10002,
              }}
            >
            {onQuoteMessage && (
              <button
                type="button"
                data-action="reply"
                className="message-actions-menu-item"
                role="menuitem"
                onClick={() => {
                  const userName = actionsMenuMsg.user?.full_name || actionsMenuMsg.user?.name || "کاربر";
                  onQuoteMessage({
                    id: actionsMenuMsg.id ?? actionsMenuMsg._messageKey,
                    content: actionsMenuMsg.body || actionsMenuMsg.content || "",
                    body: actionsMenuMsg.body || actionsMenuMsg.content || "",
                    sender_name: userName,
                    user: actionsMenuMsg.user,
                  });
                  finishActionsMenuSelection();
                }}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M15 14l5-5-5-5" />
                    <path d="M20 9H9.5A5.5 5.5 0 0 0 4 14.5 5.5 5.5 0 0 0 9.5 20H13" />
                  </svg>
                <span>پاسخ</span>
              </button>
            )}
            {onEnterSelectionMode && isMessageForwardable(actionsMenuMsg) && (
              <button
                type="button"
                data-action="select"
                className="message-actions-menu-item"
                role="menuitem"
                onClick={() => {
                  onEnterSelectionMode(actionsMenuMsg);
                  finishActionsMenuSelection();
                }}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2" />
                  <path d="M9 12l2 2 4-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span>انتخاب</span>
              </button>
            )}
            {onForwardMessage && isMessageForwardable(actionsMenuMsg) && (
              <button
                type="button"
                data-action="forward"
                className="message-actions-menu-item"
                role="menuitem"
                onClick={() => {
                  onForwardMessage(actionsMenuMsg);
                  finishActionsMenuSelection();
                }}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M9 14L4 9l5-5" />
                    <path d="M4 9h10.5A5.5 5.5 0 0 1 20 14.5 5.5 5.5 0 0 1 14.5 20H11" />
                  </svg>
                <span>هدایت</span>
              </button>
            )}
            <button
              type="button"
              data-action="copy"
                className="message-actions-menu-item"
              role="menuitem"
              onClick={async () => {
                try {
                  const copied = await copyMessageTextsToClipboard(actionsMenuMsg);
                  if (copied) {
                    showSuccessToast("متن پیام در کلیپ‌بورد کپی شد.");
                  } else {
                    showErrorToast("متن قابل کپی برای این پیام وجود ندارد.");
                  }
                } catch (err) {
                  console.error("Copy message failed:", err);
                  showErrorToast("خطا در کپی کردن متن پیام.");
                } finally {
                  finishActionsMenuSelection();
                }
              }}
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <rect
                  x="9"
                  y="9"
                  width="11"
                  height="13"
                  rx="2"
                  ry="2"
                  stroke="currentColor"
                  strokeWidth="2"
                />
                <rect
                  x="4"
                  y="4"
                  width="11"
                  height="13"
                  rx="2"
                  ry="2"
                  stroke="currentColor"
                  strokeWidth="2"
                />
              </svg>
              <span>کپی</span>
            </button>
            {canDownloadAudio && (
              <button
                type="button"
                data-action="download"
                className="message-actions-menu-item"
                role="menuitem"
                disabled={downloadingAudioMessageId === (actionsMenuMsg.id ?? actionsMenuMsg._messageKey)}
                onClick={async () => {
                  const messageKey = actionsMenuMsg.id ?? actionsMenuMsg._messageKey;
                  const audios = getDownloadableAudioAttachments(actionsMenuMsg);
                  finishActionsMenuSelection();
                  if (!audios.length) return;
                  setDownloadingAudioMessageId(messageKey);
                  try {
                    let downloaded = 0;
                    for (const att of audios) {
                      const ok = await downloadMessageAttachment(
                        att,
                        getAttachmentDownloadName(att, "audio-file")
                      );
                      if (ok) downloaded += 1;
                    }
                    if (downloaded > 0) {
                      showSuccessToast(
                        downloaded > 1 ? "فایل‌های صوتی دانلود شدند." : "فایل صوتی دانلود شد."
                      );
                    }
                  } finally {
                    setDownloadingAudioMessageId(null);
                  }
                }}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path
                    d="M21 15V19C21 19.5304 20.7893 20.0391 20.4142 20.4142C20.0391 20.7893 19.5304 21 19 21H5C4.46957 21 3.96086 20.7893 3.58579 20.4142C3.21071 20.0391 3 19.5304 3 19V15"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M7 10L12 15L17 10"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M12 15V3"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <span>
                  {downloadingAudioMessageId === (actionsMenuMsg.id ?? actionsMenuMsg._messageKey)
                    ? "در حال دانلود..."
                    : "دانلود"}
                </span>
              </button>
            )}
            {!isMessageFromCurrentUser(actionsMenuMsg, effectiveCurrentUserId) && (
              <button
                type="button"
                data-action="report"
                className="message-actions-menu-item"
                role="menuitem"
                onClick={() => {
                  openReportModalForMessage(actionsMenuMsg);
                  finishActionsMenuSelection();
                }}
              >
                <ReportViolationIcon size={16} />
                <span>گزارش تخلف</span>
              </button>
            )}
            {actionsMenuRecordItem && (
              <>
                <button
                  type="button"
                  data-action="health-record-move"
                  className="message-actions-menu-item"
                  role="menuitem"
                  onClick={() => {
                    setHealthRecordMoveItem(actionsMenuRecordItem);
                    finishActionsMenuSelection();
                  }}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
                    <path d="M10 13h6M14 11l2 2-2 2" />
                  </svg>
                  <span>جابه‌جا در پرونده</span>
                </button>
                <button
                  type="button"
                  data-action="health-record-remove"
                  className="message-actions-menu-item"
                  role="menuitem"
                  onClick={() => {
                    handleHealthRecordRemove(actionsMenuRecordItem);
                    finishActionsMenuSelection();
                  }}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
                    <path d="M10 11l4 4M14 11l-4 4" />
                  </svg>
                  <span>در پرونده نباشد</span>
                </button>
              </>
            )}
            {onSetPinnedMessage && actionsMenuMsg.id && !actionsMenuMsg.system && !actionsMenuMsg.private ? (
              <button
                type="button"
                data-action="pin"
                className="message-actions-menu-item"
                role="menuitem"
                onClick={() => {
                  const isPinned = Number(pinnedMessageId) === Number(actionsMenuMsg.id);
                  onSetPinnedMessage(isPinned ? null : actionsMenuMsg.id);
                  finishActionsMenuSelection();
                }}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M15 4.5l-4 4l-4 1.5l-1.5 1.5l7 7l1.5 -1.5l1.5 -4l4 -4" />
                  <path d="M9 15l-4.5 4.5" />
                  <path d="M14.5 4l5.5 5.5" />
                </svg>
                <span>
                  {Number(pinnedMessageId) === Number(actionsMenuMsg.id) ? "برداشتن سنجاق" : "سنجاق در گفتگو"}
                </span>
              </button>
            ) : null}
            {betaQuickReplyEnabled &&
              ticket?.to_department?.id &&
              isMessageFromCurrentUser(actionsMenuMsg, effectiveCurrentUserId) &&
              String(actionsMenuMsg?.body ?? actionsMenuMsg?.content ?? "").trim() && (
              <button
                type="button"
                data-action="save-quick-reply"
                className="message-actions-menu-item"
                role="menuitem"
                onClick={() => {
                  const content = String(actionsMenuMsg?.body ?? actionsMenuMsg?.content ?? "").trim();
                  finishActionsMenuSelection();
                  window.dispatchEvent(new CustomEvent("openAddQuickReplyModal", { detail: { content } }));
                }}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
                </svg>
                <span>ذخیره به‌عنوان پاسخ سریع</span>
              </button>
            )}
            {onEditMessage && isMessageEditable(actionsMenuMsg, isMessageFromCurrentUser(actionsMenuMsg, effectiveCurrentUserId), ticket) && (
              <button
                type="button"
                data-action="edit"
                className="message-actions-menu-item"
                role="menuitem"
                onClick={() => {
                  onEditMessage(actionsMenuMsg);
                  finishActionsMenuSelection();
                }}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                  <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
                <span>ویرایش</span>
              </button>
            )}
            {onDeleteMessage && isMessageDeletable(actionsMenuMsg, isMessageFromCurrentUser(actionsMenuMsg, effectiveCurrentUserId), ticket) && (
              <button
                type="button"
                data-action="delete"
                className="message-actions-menu-item message-actions-menu-item--danger"
                role="menuitem"
                onClick={() => {
                  onDeleteMessage(actionsMenuMsg);
                  finishActionsMenuSelection();
                }}
                disabled={deletingMessageId === actionsMenuMsg.id}
              >
                {deletingMessageId === actionsMenuMsg.id ? (
                  <span className="message-actions-menu-spinner" aria-hidden />
                ) : (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M3 6H21" stroke="currentColor" strokeWidth="2"/>
                    <path d="M19 6V20C19 20.5304 18.7893 21.0391 18.4142 21.4142C18.0391 21.7893 17.5304 22 17 22H7C6.46957 22 5.96086 21.7893 5.58579 21.4142C5.21071 21.0391 5 20.5304 5 20V6" stroke="currentColor" strokeWidth="2"/>
                    <path d="M8 6V4C8 3.46957 8.21071 2.96086 8.58579 2.58579C8.96086 2.21071 9.46957 2 10 2H14C14.5304 2 15.0391 2.21071 15.4142 2.58579C15.7893 2.96086 16 3.46957 16 4V6" stroke="currentColor" strokeWidth="2"/>
                  </svg>
                )}
                <span>{deletingMessageId === actionsMenuMsg.id ? "در حال حذف..." : "حذف"}</span>
              </button>
            )}
            </div>
            {canReactToActionsMenuMsg && actionsMenuMsg.id && (
              <MessageReactionBar
                barRef={reactionBarPortalRef}
                actionsMenuRef={actionsMenuPortalRef}
                anchorRect={actionsMenuRect}
                messageId={actionsMenuMsg.id}
                currentFeedback={actionsMenuMsg.feedback_emoji}
                onSuccess={onFeedbackSuccess}
                onClose={() => setActionsMenu({ message: null, rect: null })}
              />
            )}
          </>,
          document.body
        );
      })()}
      <Modal
        opened={externalLinkModalState.open}
        onClose={closeExternalLinkModal}
        centered
        withCloseButton
        title={(
          <div className="external-link-modal__modal-title" dir="rtl">
            <span className="external-link-modal__icon-wrap" aria-hidden>
              <svg
                className="external-link-modal__icon"
                viewBox="0 0 24 24"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  d="M12 3L22 20H2L12 3Z"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path d="M12 9V13" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                <circle cx="12" cy="17" r="1" fill="currentColor" />
              </svg>
            </span>
            <span className="external-link-modal__title">
              شما در حال خروج از پذیرش ۲۴ هستید.
            </span>
          </div>
        )}
        overlayProps={{ opacity: 0.4, blur: 2 }}
        radius="md"
        zIndex={4100}
      >
        <div className="external-link-modal" dir="rtl">
          <p className="external-link-modal__subtitle">
            لطفا مطمئن شوید که این دامنه را می شناسید.
          </p>
          <p className="external-link-modal__domain" dir="ltr">
            {externalLinkModalState.domain}
          </p>
          <div className="external-link-modal__actions">
            <button type="button" className="violation-action-modal__btn external-link-modal__btn violation-action-modal__btn--primary" onClick={handleConfirmExternalLink}>
              مطمئنم
            </button>
            <button type="button" className="violation-action-modal__btn external-link-modal__btn violation-action-modal__btn--secondary" onClick={closeExternalLinkModal}>
              منصرف شدم
            </button>
          </div>
        </div>
      </Modal>
      {healthRecordState.enabled && (
        <MoveToFolderSheet
          open={!!healthRecordMoveItem}
          item={healthRecordMoveItem}
          onPick={handleHealthRecordMove}
          onClose={() => setHealthRecordMoveItem(null)}
        />
      )}
      <AppSheetModal
        open={reportModalState.open}
        onClose={closeReportModal}
        className="violation-sheet"
        zIndex={4200}
        header={
          <ViolationModalHeader
            tone="report"
            icon={ReportViolationIcon}
            remoteId={getOtherPersonFromTicket(ticket)?.remote_id}
            fullName={
              getOtherPersonFromTicket(ticket)?.full_name ||
              getOtherPersonFromTicket(ticket)?.name ||
              ""
            }
            title="گزارش تخلف"
            subtitle="محرمانه برای تیم حامی"
            onClose={closeReportModal}
          />
        }
        footer={
          <ViolationModalActions
            onCancel={closeReportModal}
            onSubmit={handleSubmitReport}
            submitting={reportModalState.submitting}
            submitLabel={
              reportModalState.alsoBlockUser && canAlsoBlockInReportModal
                ? "گزارش و مسدود"
                : "ارسال گزارش"
            }
          />
        }
      >
        <div className="violation-sheet__form">
          {reportModalState.message && (
            <section className="asm-card">
              <div className="violation-action-modal__preview">
                <div className="violation-action-modal__preview-label">متن پیام</div>
                <div className="violation-action-modal__preview-body">
                  {(reportModalState.message.body || reportModalState.message.content || "")
                    .toString()
                    .slice(0, 220) || "بدون متن"}
                  {((reportModalState.message.body || reportModalState.message.content || "")
                    .length || 0) > 220 && "…"}
                </div>
              </div>
            </section>
          )}
          <section className="asm-card">
            <ViolationReasonList
              name="report-reason"
              value={reportModalState.reason}
              onChange={handleChangeReportReason}
              disabled={reportModalState.submitting}
              label="دلیل"
            />
          </section>
          {canAlsoBlockInReportModal && (
            <section className="asm-card">
              <ViolationCompanionAction
                variant="block"
                enabled={reportModalState.alsoBlockUser}
                onEnabledChange={(checked) =>
                  setReportModalState((state) => ({
                    ...state,
                    alsoBlockUser: checked,
                  }))
                }
                disabled={reportModalState.submitting}
              >
                <ViolationDurationPicker
                  durationType={reportModalState.durationType}
                  setDurationType={(value) =>
                    setReportModalState((state) => ({ ...state, durationType: value }))
                  }
                  durationPresetId={reportModalState.durationPresetId}
                  setDurationPresetId={(value) =>
                    setReportModalState((state) => ({ ...state, durationPresetId: value }))
                  }
                  disabled={reportModalState.submitting}
                />
              </ViolationCompanionAction>
            </section>
          )}
        </div>
      </AppSheetModal>
    </div>
  );
});

export default MessageList;
