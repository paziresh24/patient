import Loading from "@/common/components/atom/loading";
import { isSupportMode } from "../support/mode";
import { canUse } from "../support/capabilities";
import SupportMessageFeedback, { SupportFeedbackBadge, findSupportFeedbackTarget } from "../support/SupportMessageFeedback";
import { ENV } from "../env";
import { useEffect, useLayoutEffect, useRef, Fragment, useMemo, useState, useCallback, memo, forwardRef, useImperativeHandle } from "react";
import { betaQuickReplyEnabled } from "../utils/betaQuickReply";
import { betaP24SenderEnabled, isPaziresh24SystemMessage } from "../utils/betaP24Sender";
import { betaCompactTopEnabled, useNarrowScreen } from "../utils/betaCompactTop";
import P24Collapsible from "./P24Collapsible";
import { attributePatientIntakeToOwner } from "../utils/betaP24Sender";
import VoiceCallMessage from "../voiceCall/VoiceCallMessage";
import { getTicketVoiceCallsSync, isVoiceCallSystemMessage, listTicketVoiceCalls, subscribeToTicketVoiceCallsInvalidation } from "../api/voiceCall";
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
import { useNavigate, useSearchParams } from "../router";
import Modal from "@/common/components/atom/modal";
import Button from "@/common/components/atom/button";
import MessageAttachments from "./MessageAttachments";
import MessageFeedback, { FEEDBACK_EMOJIS, MessageReactionBar } from "./MessageFeedback";
import AppleEmoji from "./AppleEmoji";
import UserAvatar from "./UserAvatar";
import { formatMessageBody, extractLinkButtons } from "../utils/formatMessageBody";
import { markSensitiveHtml, sensitiveNameWords } from "../utils/sensitiveText";
import { getPazireshAvatarUrl } from "../utils/pazireshAvatarUrl";
import DoctorReplacementCard from "./DoctorReplacementCard";
import { parseDoctorReplacementOffer } from "../utils/doctorReplacementOffer";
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
import { SettingsSection } from "@/common/components/settings/settingsList";
import "../styles/app-sheet-modal.css";
import {
  parseQuickChatParts,
  findLatestEasybookActionPart,
  getEasybookPaymentStatus,
  isEasybookPaymentTriggerSlug,
  stripQuickChatTokensForDisplay,
} from "../utils/easybookPayment";
import { isBrowserOffline } from "../utils/offline";
import { formatPersianDateSmart, formatPersianDayMonth } from "../utils/persianDate.js";
import { POPUP_MENU, POPUP_MENU_ITEM } from "../styles/popupMenu.js";
import {
  ACTIONS_MENU_GHOST_CLICK_MS,
  ACTIONS_MENU_ITEM_HEIGHT,
  ACTIONS_MENU_SCRIM_CLASS,
  MESSAGE_LONG_PRESS_MOVE_TOLERANCE,
  MESSAGE_LONG_PRESS_MS,
  MessageSpotlight,
  computeActionsStackLayout,
  getActionsMenuAnchors,
  getClosedActionsMenuState,
  isMobileMessageInteraction,
  shieldGhostActivation,
  shouldSkipActionsMenuForEventTarget,
  useActionsMenuDismiss,
  useActionsMenuInputBlocked,
  useActionsStackSize,
} from "./messageActionsMenu";
import { copyMessageTextsToClipboard } from "../utils/copyMessageText";
import {
  downloadMessageAttachment,
  getAttachmentDownloadName,
  getDownloadableAudioAttachments,
} from "../utils/attachmentDownload";
import EmptyChatStarter from "./EmptyChatStarter";
import ErrorState from "./ErrorState";
import { getPaziresh24LinkPreview } from "../utils/paziresh24LinkPreview";
import classNames from "@/common/utils/classNames";
import "./MessageList.css";
import CheckIcon from "@/common/components/icons/check";
import RefreshIcon from "@/common/components/icons/refresh";
import SiteReplyIcon from "@/common/components/icons/reply";
import ExternalLinkIcon from "../icons/ExternalLinkIcon";
import CopyIcon from "@/common/components/icons/copy";
import EditIcon from "@/common/components/icons/edit";
import TrashIcon from "@/common/components/icons/trash";
import BookmarkIcon from "@/common/components/icons/bookmark";
import WarningIcon from "@/common/components/icons/warning";
import CheckCircleIcon from "../icons/CheckCircleIcon";
import ForwardIcon from "../icons/ForwardIcon";
import DownloadIcon from "../icons/DownloadIcon";
import { ShareIcon } from "@/common/components/icons/share";
import { fetchAttachmentBlob, triggerBlobDownload } from "../utils/fetchAttachmentBlob";
import { shareOrDownloadBlob } from "../utils/fileShare";
import { audioKindFromName } from "../utils/audioDownload";
import { RecordingShareConfirm } from "./FileShareButton";
import PinIcon from "../icons/PinIcon";
import FolderMoveIcon from "../icons/FolderMoveIcon";
import FolderRemoveIcon from "../icons/FolderRemoveIcon";
import DoctorIcon from "@/common/components/icons/doctor";
import ReceiptIcon from "@/common/components/icons/receipt";
import HospitalIcon from "@/common/components/icons/hospital";
import LockSmallIcon from "../icons/LockIcon";
import EyeIcon from "@/common/components/icons/eye";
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

/** a call bubble belongs to whoever placed the call (Telegram); other system messages to no one */
function getGroupSenderId(msg, callCallers) {
  if (msg.system) {
    if (!callCallers || !betaP24SenderEnabled || !isVoiceCallSystemMessage(msg)) return null;
    return callCallers.get(String(msg.id)) ?? null;
  }
  return getSenderId(msg);
}

/** systemMessageId → caller, so consecutive calls group like messages of one sender */
function useCallCallers(ticketId, messages) {
  const hasCalls = betaP24SenderEnabled && (messages || []).some(isVoiceCallSystemMessage);
  const toCallers = (calls) => {
    const map = new Map();
    for (const c of calls) {
      if (c?.systemMessageId != null && c.callerUserId != null) map.set(String(c.systemMessageId), Number(c.callerUserId));
    }
    return map;
  };
  // the saved list first, so the groups (and their gaps) are right in the first frame
  const [callers, setCallers] = useState(() => {
    const known = ticketId != null ? getTicketVoiceCallsSync(ticketId) : undefined;
    return known ? toCallers(known) : null;
  });
  useEffect(() => {
    if (!hasCalls || ticketId == null) return undefined;
    let cancelled = false;
    const load = () =>
      listTicketVoiceCalls(ticketId).then((calls) => {
        if (cancelled) return;
        setCallers(toCallers(calls));
      });
    load();
    const off = subscribeToTicketVoiceCallsInvalidation((tid) => {
      if (tid === String(ticketId)) load(); // invalidate already dropped the cached request: every row shares one new one
    });
    return () => {
      cancelled = true;
      off();
    };
  }, [hasCalls, ticketId]);
  return callers;
}

function shouldGroupMessages(current, previous, callCallers = null) {
  if (!current || !previous) return false;

  const currentSenderId = getGroupSenderId(current, callCallers);
  const previousSenderId = getGroupSenderId(previous, callCallers);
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
  return formatPersianDayMonth(d);
}

/**
 * استایل محتوای HTML ساخته‌شده توسط formatMessageBody (نقل‌قول گفت‌وگو، منشن، دکمهٔ لینک).
 * این کلاس‌ها از utils/formatMessageBody.js می‌آیند، پس با variant روی والد (متن پیام) استایل می‌شوند.
 */
const RICH_TEXT = [
  "[&_img]:h-auto [&_img]:max-w-full [&_img]:rounded-lg [&_img]:align-middle",
  "[&_.conversation-quote]:my-[0.4em] [&_.conversation-quote]:[direction:rtl] [&_.conversation-quote]:text-start",
  "[&_.conversation-quote_.quote-header]:flex [&_.conversation-quote_.quote-header]:items-center [&_.conversation-quote_.quote-header]:gap-1.5 [&_.conversation-quote_.quote-header]:pt-1.5 [&_.conversation-quote_.quote-header]:pb-1 [&_.conversation-quote_.quote-header]:text-xs [&_.conversation-quote_.quote-header]:font-semibold [&_.conversation-quote_.quote-header]:mb-1",
  "[&_.conversation-quote_.quote-header_svg]:h-3.5 [&_.conversation-quote_.quote-header_svg]:w-3.5 [&_.conversation-quote_.quote-header_svg]:shrink-0",
  "[&_.conversation-quote_.quote-content]:inline-block [&_.conversation-quote_.quote-content]:max-w-full [&_.conversation-quote_.quote-content]:rounded-xl [&_.conversation-quote_.quote-content]:px-3.5 [&_.conversation-quote_.quote-content]:py-2.5 [&_.conversation-quote_.quote-content]:text-start [&_.conversation-quote_.quote-content]:text-sm [&_.conversation-quote_.quote-content]:leading-[1.6]",
  "[&_.conversation-quote-user_.quote-header]:justify-start [&_.conversation-quote-user_.quote-header]:text-blue-900",
  "[&_.conversation-quote-user_.quote-header_svg]:text-primary",
  "[&_.conversation-quote-user_.quote-content]:!bg-blue-200 [&_.conversation-quote-user_.quote-content]:text-blue-800 [&_.conversation-quote-user_.quote-content]:rounded-bl",
  "[&_.conversation-quote-ai_.quote-header]:justify-start [&_.conversation-quote-ai_.quote-header]:text-blue-900",
  "[&_.conversation-quote-ai_.quote-header_svg]:text-primary",
  "[&_.conversation-quote-ai_.quote-content]:!bg-slate-200 [&_.conversation-quote-ai_.quote-content]:text-slate-800 [&_.conversation-quote-ai_.quote-content]:rounded-bl",
  "[&_.conversation-quote-warning]:mt-[1em] [&_.conversation-quote-warning]:!px-4 [&_.conversation-quote-warning]:!py-3 [&_.conversation-quote-warning]:bg-amber-400/10 [&_.conversation-quote-warning]:border-2 [&_.conversation-quote-warning]:border-amber-400 [&_.conversation-quote-warning]:rounded-lg ",
  "[&_.conversation-quote-warning_.quote-header]:!p-0 [&_.conversation-quote-warning_.quote-header]:!pb-2 [&_.conversation-quote-warning_.quote-header]:!mb-2 [&_.conversation-quote-warning_.quote-header]:!text-sm [&_.conversation-quote-warning_.quote-header]:!font-bold [&_.conversation-quote-warning_.quote-header]:text-amber-800 [&_.conversation-quote-warning_.quote-header]:border-b-2 [&_.conversation-quote-warning_.quote-header]:border-amber-400",
  "[&_.conversation-quote-warning_.quote-header_svg]:!h-[18px] [&_.conversation-quote-warning_.quote-header_svg]:!w-[18px] [&_.conversation-quote-warning_.quote-header_svg]:text-amber-500",
  "[&_.conversation-quote-warning_.quote-content]:!p-0 [&_.conversation-quote-warning_.quote-content]:!bg-transparent [&_.conversation-quote-warning_.quote-content]:!rounded-none [&_.conversation-quote-warning_.quote-content]:font-medium [&_.conversation-quote-warning_.quote-content]:text-amber-800",
  "[&_.mention-highlight]:mx-0.5 [&_.mention-highlight]:inline-flex [&_.mention-highlight]:items-center [&_.mention-highlight]:gap-1 [&_.mention-highlight]:rounded [&_.mention-highlight]:bg-indigo-100 [&_.mention-highlight]:py-0.5 [&_.mention-highlight]:ps-1.5 [&_.mention-highlight]:pe-2 [&_.mention-highlight]:align-middle [&_.mention-highlight]:font-medium [&_.mention-highlight]:leading-[inherit] [&_.mention-highlight]:text-primary",
  "[&_.ticket-link-button]:my-0.5 [&_.ticket-link-button]:ms-1 [&_.ticket-link-button]:inline-block [&_.ticket-link-button]:cursor-pointer [&_.ticket-link-button]:rounded-md [&_.ticket-link-button]:border-none [&_.ticket-link-button]:bg-primary [&_.ticket-link-button]:px-2.5 [&_.ticket-link-button]:py-1 [&_.ticket-link-button]:text-[0.9rem] [&_.ticket-link-button]:text-white [&_.ticket-link-button]:no-underline [&_.ticket-link-button]:transition-all [&_.ticket-link-button]:duration-200",
  "[&_.ticket-link-button:hover]:opacity-90",
  "[&_a.wp-block-button__link.wp-element-button]:my-1 [&_a.wp-block-button__link.wp-element-button]:ms-1.5 [&_a.wp-block-button__link.wp-element-button]:inline-block [&_a.wp-block-button__link.wp-element-button]:rounded-lg [&_a.wp-block-button__link.wp-element-button]:bg-primary [&_a.wp-block-button__link.wp-element-button]:px-3.5 [&_a.wp-block-button__link.wp-element-button]:py-1.5 [&_a.wp-block-button__link.wp-element-button]:text-sm [&_a.wp-block-button__link.wp-element-button]:text-white [&_a.wp-block-button__link.wp-element-button]:no-underline",
  "[&_a.wp-block-button__link.wp-element-button:hover]:opacity-90",
  "[&_a:not(.ticket-link-button):not(.wp-block-button__link)]:text-primary [&_a:not(.ticket-link-button):not(.wp-block-button__link)]:underline",
  "[&_a:not(.ticket-link-button):not(.wp-block-button__link):hover]:no-underline",
].join(" ");

const MENU_ITEM = POPUP_MENU_ITEM;
const AVATAR_CLASS =
  "message-item__avatar relative flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full text-[10px] font-semibold text-white [@media(min-width:481px)_and_(max-width:999px)]:h-8 [@media(min-width:481px)_and_(max-width:999px)]:w-8 [@media(min-width:481px)_and_(max-width:999px)]:text-xs [@media(min-width:1000px)]:h-9 [@media(min-width:1000px)]:w-9 [@media(min-width:1000px)]:text-sm [&_.user-avatar-root]:h-full [&_.user-avatar-root]:w-full [&_img]:h-full [&_img]:w-full [&_img]:rounded-full [&_img]:object-cover";

/** ساعت و تیک زیر پیام */
const TS_ICON_BASE =
  "time-info-icon me-0.5 inline-flex h-3.5 w-3.5 shrink-0 cursor-pointer items-center justify-center rounded-full border-none bg-transparent p-px transition duration-200 md:h-4 md:w-4 [&_svg]:block [&_svg]:h-3.5 [&_svg]:w-3.5";
const TS_ICON_DEFAULT =
  // Telegram: the ticks take the time's colour
  "text-inherit hover:scale-110 hover:bg-slate-100 hover:text-slate-500 hover:opacity-100 active:scale-95";
const TS_ICON_TONED = "text-inherit hover:scale-110 hover:bg-slate-100 active:scale-95";
const TS_ICON_MEDIA =
  "!me-0 !h-3.5 !w-3.5 text-white/95 hover:bg-white/15 hover:text-white [&_svg]:!h-[13px] [&_svg]:!w-[13px]";
const TS_FAILED =
  "message-status-failed time-info-icon me-0.5 inline-flex h-3.5 w-3.5 shrink-0 cursor-pointer items-center justify-center rounded-[3px] border-none bg-transparent p-px text-red-500 transition duration-200 hover:scale-[1.08] hover:bg-red-500/10 active:scale-95 md:h-4 md:w-4 [&_svg]:block [&_svg]:h-3.5 [&_svg]:w-3.5";
const TS_TICK_DOUBLE =
  "inline-flex items-center gap-0 ms-px [&_svg:first-child]:relative [&_svg:first-child]:z-[1] [&_svg:last-child]:relative [&_svg:last-child]:z-0 [&_svg:last-child]:-ms-2";

/** حباب پیام: رنگ و سایه بر اساس نوع پیام (حباب خودم = رنگ اصلی سایت، دیگران = سفید) */
const BUBBLE_TONE = {
  other: "bg-white text-slate-900 shadow-[0_0.5px_1px_rgba(0,0,0,0.24)]",
  owner: "bg-[#dbeafe] text-slate-900 shadow-[0_0.5px_1px_rgba(0,0,0,0.24)]",
  private: "border border-indigo-200 border-e-[3px] border-e-indigo-400 bg-indigo-50 text-slate-800",
  // پاسخ خودکار و دستیار هوشمند مثل پیام ربات در تلگرام: همان حباب سفید، فقط برچسب کوچک رنگی بالای متن
  auto: "bg-white text-slate-900 shadow-[0_0.5px_1px_rgba(0,0,0,0.24)]",
  smart: "bg-white text-slate-900 shadow-[0_0.5px_1px_rgba(0,0,0,0.24)]",
  p24: "border-none bg-white text-slate-900 shadow-[0_0.5px_1px_rgba(0,0,0,0.24)]",
};

/**
 * support: an internal note (private). The support site draws it light yellow with an amber edge; the Hami tone
 * (indigo, a border that comes out dark on the phone) is not used. Here it is the same soft yellow bubble with the same fine shadow as the others and a coloured edge made with
 * an inset shadow (no border at all), on the end side.
 */
const SUPPORT_PRIVATE_BUBBLE =
  "border-0 bg-[#fffbeb] text-slate-800 shadow-[0_0.5px_1px_rgba(0,0,0,0.18),inset_0_0_0_1px_#fde68a,inset_-3px_0_0_#f59e0b] rtl:shadow-[0_0.5px_1px_rgba(0,0,0,0.18),inset_0_0_0_1px_#fde68a,inset_3px_0_0_#f59e0b]";

/** support: the automatic reply, as the support site draws it: light cyan with a fine cyan edge (no dark border) */
const SUPPORT_AUTO_BUBBLE =
  "border-0 bg-[#ecfeff] text-slate-900 shadow-[0_0.5px_1px_rgba(0,0,0,0.18),inset_0_0_0_1px_rgba(6,182,212,0.45)]";

/** Telegram service chip (date, «گفت‌وگو بسته شد»): translucent dark on the chat background, white medium text, no border */
const SERVICE_CHIP = "bg-[rgba(60,70,85,0.42)] text-white";

function DateSeparator({ date }) {
  const label = formatDateLabel(date);
  if (!label) return null;

  return (
    <div className="message-date-separator mb-0 mt-2 flex justify-center">
      <span className={classNames("message-date-separator__text whitespace-nowrap rounded-full px-2.5 py-0.5 text-[13px] font-medium leading-[18px] [&_a]:!text-white [&_a]:underline", SERVICE_CHIP)}>
        {label}
      </span>
    </div>
  );
}

/**
 * Telegram: while the chat scrolls, the date of the topmost messages floats under the header;
 * the next day's chip pushes it up, and it fades out a moment after the scrolling stops.
 */
function FloatingDateChip({ listRef }) {
  const [state, setState] = useState({ label: null, top: 0, shift: 0, visible: false });
  useEffect(() => {
    const list = listRef.current;
    const scroller = list?.closest(".chat-page__list") || list?.parentElement;
    if (!list || !scroller) return undefined;
    let hideTimer = null;
    let raf = 0;
    const update = (fromScroll) => {
      raf = 0;
      const box = scroller.getBoundingClientRect();
      const overlay = parseFloat(getComputedStyle(scroller).getPropertyValue("--top-overlay-height")) || 72;
      const line = box.top + overlay + 4;
      const chips = list.querySelectorAll(".message-date-separator");
      let current = null;
      let nextTop = Infinity;
      for (const el of chips) {
        const r = el.getBoundingClientRect();
        if (r.top + 8 <= line) current = el;
        else {
          nextTop = r.top + 8;
          break;
        }
      }
      if (!current) {
        setState((p) => (p.visible ? { ...p, visible: false } : p));
        return;
      }
      const label = current.textContent;
      // the next day's chip pushes the floating one up (22px chip + 4px gap)
      const shift = Math.min(0, nextTop - (line + 26));
      setState((p) => ({ label, top: line, shift, visible: fromScroll ? true : p.visible }));
      if (fromScroll) {
        window.clearTimeout(hideTimer);
        hideTimer = window.setTimeout(() => setState((p) => ({ ...p, visible: false })), 1200);
      }
    };
    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(() => update(true));
    };
    scroller.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      scroller.removeEventListener("scroll", onScroll);
      window.clearTimeout(hideTimer);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, [listRef]);
  if (!state.label || typeof document === "undefined") return null;
  // the chat page sits in a transformed container, so the chip is laid out from <body>
  return createPortal(
    <div
      className={classNames(
        "pointer-events-none fixed inset-x-0 z-[25] flex justify-center transition-opacity duration-200",
        state.visible ? "opacity-100" : "opacity-0"
      )}
      style={{ top: state.top, transform: state.shift ? `translateY(${state.shift}px)` : undefined }}
      aria-hidden
    >
      <span className={classNames("whitespace-nowrap rounded-full px-2.5 py-0.5 text-[13px] font-medium leading-[18px]", SERVICE_CHIP)}>
        {state.label}
      </span>
    </div>,
    document.body
  );
}

/** A tap on the quoted block jumps to the quoted message: it must not also open this message's menu (long-press still does) */
const isOnQuotedJump = (target) => !!target?.closest?.("[data-quoted-jump]");

/** Quoted message block – matches old front QuotedMessage (class="quoted-message") */
function QuotedMessage({ quotedMessage, onQuoteClick, onSagaLinkClick, depth = 0, className }) {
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
      className={classNames(
        "overflow-hidden text-ellipsis rounded-[6px] border-s-[3px] border-primary bg-primary/10 py-[5px] pe-2 ps-[7px] text-[13px] leading-normal transition-colors duration-200",
        depth > 0 && "mt-1.5",
        "mb-[5px]",
        quotedMessage.id ? "cursor-pointer active:bg-primary/[0.16]" : "cursor-default",
        className
      )}
      onClick={handleClick}
      data-quoted-jump={quotedMessage.id && onQuoteClick ? "" : undefined}
    >
      <div className="flex items-center text-[13px] font-semibold leading-[18px] text-primary">
        <span className="truncate font-semibold">
          {quotedUserName}
        </span>
        {quotedMessage.deleted && <span className="ms-2 text-[11px] font-normal text-slate-400">(حذف شده)</span>}
      </div>
      <div
        className={classNames(
          "overflow-hidden text-ellipsis [word-break:break-word] text-[13px] leading-[18px] text-slate-800 [display:-webkit-box] [-webkit-box-orient:vertical] [&_br]:hidden",
          "[&_.quote-quickchat-action-label]:whitespace-nowrap [&_.quote-quickchat-action-label]:rounded [&_.quote-quickchat-action-label]:bg-primary/10 [&_.quote-quickchat-action-label]:px-1.5 [&_.quote-quickchat-action-label]:py-px [&_.quote-quickchat-action-label]:text-[0.95em] [&_.quote-quickchat-action-label]:font-bold [&_.quote-quickchat-action-label]:text-primary",
          "[&_.mention-highlight]:inline [&_.mention-highlight]:rounded [&_.mention-highlight]:bg-indigo-100 [&_.mention-highlight]:py-0.5 [&_.mention-highlight]:ps-1.5 [&_.mention-highlight]:pe-2 [&_.mention-highlight]:font-medium [&_.mention-highlight]:text-primary",
          "[-webkit-line-clamp:1]"
        )}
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
    <svg className={classNames("h-3.5 w-3.5", className)} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <polyline points="14 9 9 4 4 9" />
      <path d="M20 20h-7a4 4 0 0 1-4-4V4" />
    </svg>
  );
}

function ForwardedProfileLabel({ senderName, senderRemoteId, avatarUrl }) {
  return (
    <>
      <span className="m-0 inline-flex items-center border-none bg-transparent p-0 text-inherit [font:inherit]">بازارسال‌شده از </span>
      <span
        className="me-0.5 ms-[3px] inline-flex h-4 w-4 shrink-0 items-center justify-center self-center overflow-hidden rounded-full align-middle leading-[0] [&_.user-avatar-initials-layer]:text-[9px] [&_.user-avatar-initials-layer]:font-bold [&_.user-avatar-initials-layer]:leading-none [&_.user-avatar-root]:h-full [&_.user-avatar-root]:w-full"
        aria-hidden
      >
        <UserAvatar
          remoteId={senderRemoteId ?? undefined}
          fullName={senderName}
          avatarUrl={avatarUrl ?? undefined}
          style={{ width: "100%", height: "100%" }}
        />
      </span>
      <span className="m-0 inline-flex items-center border-none bg-transparent p-0 text-inherit [font:inherit]">{senderName}</span>
    </>
  );
}

/** tone: "owner" | "other" when the bubble is media-only (header sits on top of edge-to-edge media) */
function ForwardedMessageBlock({ forwardedFrom, ticket, avatarImages, onSourceClick, onProfileClick, mediaTone, className }) {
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
    <div
      className={classNames(
        "relative z-[2] block text-[11px] font-semibold leading-[1.45]",
        mediaTone
          ? classNames(
              "m-0 rounded-t-[18px] px-2.5 pb-[7px] pt-2 text-primary",
              mediaTone === "owner" ? "bg-[#ebeffe]" : "bg-slate-50"
            )
          : "mb-2 border-b border-slate-900/10 pb-[7px] text-primary",
        className
      )}
    >
      <div className={classNames("inline-flex max-w-full items-center gap-1.5 [direction:ltr]", mediaTone && "w-full")}>
        {canGoToSource && (
          <button
            type="button"
            className="forwarded-message__source-link m-0 inline-flex shrink-0 cursor-pointer items-center justify-center rounded border-none bg-transparent p-0.5 align-middle leading-[0] text-inherit opacity-80 [touch-action:manipulation] hover:bg-primary/10 hover:opacity-100"
            onClick={handleSourceClick}
            aria-label="رفتن به پیام مبدأ"
            title="رفتن به پیام مبدأ"
          >
            <ForwardedSourceIcon className="block shrink-0" />
          </button>
        )}
        {canOpenProfile ? (
          <button
            type="button"
            className="forwarded-message__profile-link m-0 inline-flex cursor-pointer flex-wrap items-center gap-0 border-none bg-transparent p-0 text-start text-inherit no-underline [direction:rtl] [font:inherit] [line-height:inherit] [pointer-events:auto] [touch-action:manipulation] hover:opacity-85"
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
          <span className="inline-flex flex-wrap items-center text-start [direction:rtl]">
            <ForwardedProfileLabel
              senderName={senderName}
              senderRemoteId={senderRemoteId}
              avatarUrl={senderAvatarUrl}
            />
          </span>
        )}
      </div>
      {forwardedFrom.source_deleted && (
        <span className="font-medium opacity-75"> (پیام اصلی در دسترس نیست)</span>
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
/** Telegram shows just the clock inside a bubble; the day is already in the date separator. */
// toLocaleTimeString builds a new Intl formatter on every call (slow on phones, and it runs for every
// message on every render); one shared formatter gives the same text
const CLOCK_FMT = new Intl.DateTimeFormat("fa-IR", { hour: "2-digit", minute: "2-digit" });
const FULL_DATE_FMT = new Intl.DateTimeFormat("fa-IR", { weekday: "long", year: "numeric", month: "long", day: "numeric" });

function formatClockTime(isoDate) {
  if (!isoDate) return "";
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return "";
  return CLOCK_FMT.format(d);
}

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

    const timePart = CLOCK_FMT.format(d);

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
    const dateStr = FULL_DATE_FMT.format(d);
    const timeStr = CLOCK_FMT.format(d);
    return `${dateStr} - ${timeStr}`;
  } catch {
    return "---";
  }
}

/* تیک ساده بدون دایره */
const TimeInfoIcon = () => <CheckIcon className="h-4 w-4" />;

const PendingSpinnerIcon = () => (
  <svg
    className="block h-3.5 w-3.5 origin-center animate-spin [animation-duration:0.85s]"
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

const LockIcon = () => <LockSmallIcon className="h-3 w-3" />;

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
  if (!canUse("messageForward")) return false;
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
  // تأیید واقعی همین‌جا در چت می‌آید (پیام سامانه‌ی ویرایش‌شده)؛ تا آن موقع، همین متن را که خودِ درخواست برگردانده، فوراً نشان می‌دهیم.
  return message;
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
      message: "شناسه گفت‌وگو نامعتبر است.",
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
    (res.ok ? "گفت‌وگو بسته شد." : "بستن گفت‌وگو انجام نشد.");
  return { ok: res.ok, status: res.status, message: String(message) };
}

/** دکمهٔ اکشن داخل حباب (پرداخت ویزیت و ...). نام کلاس برای beta-flat-all.css می‌ماند. */
const QUICKCHAT_ACTION_BTN =
  "message-item__quickchat-action-btn cursor-pointer rounded-xl border-none bg-primary px-3.5 py-[7px] font-[inherit] text-[13px] font-bold text-white transition duration-200 hover:enabled:bg-primary/90 active:enabled:scale-[0.98] disabled:cursor-wait disabled:opacity-75";
/** وقتی فقط مالک مجاز به پرداخت است: خاکستری غیرفعال */
const QUICKCHAT_ACTION_BTN_LOCKED =
  "bg-slate-100 text-slate-500 hover:enabled:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-100";
const EASYBOOK_ACTION_BTN =
  "min-h-[28px] max-w-[116px] shrink-0 !rounded-xl px-2 py-[5px] text-[0.72rem] leading-tight sm:min-h-[30px] sm:max-w-[140px] sm:overflow-hidden sm:text-ellipsis sm:whitespace-nowrap sm:px-2.5 sm:py-1.5 sm:text-[0.68rem] sm:leading-normal";
const EASYBOOK_PILL_SEGMENT_BG = "bg-amber-50";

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
      className={classNames(
        "sticky top-0 isolate z-[120] inline-flex w-full max-w-full items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-2 py-1.5",
        isAssigneeViewer ? "[@media(max-width:640px)]:flex-nowrap [@media(max-width:640px)]:gap-1" : "[@media(max-width:640px)]:flex-wrap"
      )}
      role="status"
      aria-live="polite"
    >
      <div
        className={classNames(
          "inline-flex min-w-0 flex-1 items-stretch overflow-hidden rounded-full border border-amber-200 bg-white",
          isAssigneeViewer && "[@media(max-width:640px)]:basis-0"
        )}
      >
        <span className="inline-flex items-center gap-1 whitespace-nowrap bg-amber-100 px-2 py-1 text-[0.65rem] font-extrabold text-amber-800">
          <span className="text-[0.72rem] font-black leading-none text-red-600" aria-hidden="true">!</span>
          <span>پرداخت نشده</span>
        </span>
        {isAssigneeViewer ? (
          <span
            className={classNames(
              "block min-w-0 flex-1 border-s border-amber-200 px-2 py-1 text-start text-[0.62rem] font-semibold leading-[1.45] text-amber-900",
              EASYBOOK_PILL_SEGMENT_BG,
              "[@media(max-width:640px)]:flex-auto [@media(max-width:640px)]:overflow-hidden [@media(max-width:640px)]:text-[0.58rem] [@media(max-width:640px)]:leading-[1.35] [@media(max-width:640px)]:[-webkit-box-orient:vertical] [@media(max-width:640px)]:[-webkit-line-clamp:3] [@media(max-width:640px)]:[display:-webkit-box] [@media(max-width:640px)]:[word-break:break-word]"
            )}
          >
            با پاسخ‌گویی به سوالات اولیه کاربر، شانس پرداخت او را بالاتر می‌برید.
          </span>
        ) : (
          !!formattedPrice && (
            <span
              className={classNames(
                "inline-flex items-baseline gap-1 whitespace-nowrap border-s border-amber-200 px-2 py-1 text-[0.62rem] text-amber-800",
                EASYBOOK_PILL_SEGMENT_BG
              )}
            >
              <span className="text-[0.72rem] leading-none" aria-hidden="true">💳</span>
              <strong>{formattedPrice}</strong>
              <span className="whitespace-nowrap text-[0.6rem] text-amber-700">+ مالیات</span>
            </span>
          )
        )}
      </div>
      {actionPart &&
        (canPayAsOwner ? (
          <button
            type="button"
            className={classNames(QUICKCHAT_ACTION_BTN, EASYBOOK_ACTION_BTN, "ms-auto disabled:cursor-not-allowed disabled:data-[easybook-submitting=true]:cursor-wait")}
            onClick={onAction}
            disabled={isSubmitting}
            data-easybook-submitting={isSubmitting ? "true" : undefined}
          >
            {isSubmitting ? "در حال انتقال..." : actionPart.label || "پرداخت ویزیت"}
          </button>
        ) : isAssigneeViewer ? (
          <div className="ms-auto flex max-w-[min(340px,100%)] shrink-0 flex-col items-end gap-1 text-end [@media(max-width:640px)]:ms-0 [@media(max-width:640px)]:w-auto [@media(max-width:640px)]:max-w-[min(118px,32vw)] [@media(max-width:640px)]:items-stretch [@media(max-width:640px)]:text-center">
            <button
              type="button"
              className={classNames(
                QUICKCHAT_ACTION_BTN,
                EASYBOOK_ACTION_BTN,
                "ms-auto sm:max-w-[160px] [@media(max-width:640px)]:box-border [@media(max-width:640px)]:w-full [@media(max-width:640px)]:max-w-full",
                "disabled:data-[easybook-close-submitting=true]:cursor-wait disabled:data-[easybook-close-submitting=true]:opacity-[0.85]",
                "disabled:data-[close-blocked-by-status=true]:cursor-not-allowed disabled:data-[close-blocked-by-status=true]:opacity-[0.72] disabled:data-[close-blocked-by-status=true]:grayscale-[0.12]"
              )}
              onClick={handleCloseQuickChat}
              disabled={closeChatSubmitting || !ticketId || closeChatDisabledByStatus}
              data-easybook-close-submitting={closeChatSubmitting ? "true" : undefined}
              data-close-blocked-by-status={closeChatDisabledByStatus ? "true" : undefined}
              title={
                closeChatDisabledByStatus
                  ? "این گفت‌وگو در وضعیت بسته است و امکان بستن مجدد وجود ندارد."
                  : undefined
              }
            >
              {closeChatSubmitting ? "در حال ارسال..." : "بستن گفت‌وگو"}
            </button>
          </div>
        ) : (
          <button
            type="button"
            className={classNames(
              QUICKCHAT_ACTION_BTN,
              EASYBOOK_ACTION_BTN,
              "ms-auto",
              !isSubmitting && QUICKCHAT_ACTION_BTN_LOCKED,
              "data-[easybook-submitting=true]:disabled:cursor-wait"
            )}
            onClick={onAction}
            disabled={isSubmitting || !canPayAsOwner}
            data-easybook-submitting={isSubmitting ? "true" : undefined}
            title={
              !isSubmitting
                ? "فقط مالک این گفت‌وگو می‌تواند به درگاه پرداخت برود."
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

/** فرستنده‌ی پیام سیستمی انتقال، همان صاحب قبلی گفت‌وگوست */
function collectFormerOwnerIds(messages) {
  const ids = new Set();
  for (const m of messages || []) {
    if (!isOwnerTransferMessage(m)) continue;
    const id = messageSenderId(m);
    if (id != null) ids.add(id);
  }
  return ids;
}

/** پیام یکی از صاحبان قبلی گفت‌وگو (نه صاحب فعلی و نه طرف مقابل) */
function isFormerOwnerSender(message, ticket, formerOwnerIds) {
  if (!formerOwnerIds?.size || message?.system) return false;
  const senderId = messageSenderId(message);
  if (senderId == null || !formerOwnerIds.has(senderId)) return false;
  return (
    senderId !== Number(ticket?.owner?.remote_id) &&
    senderId !== Number(ticket?.assignee?.remote_id)
  );
}

/**
 * کانال (اطلاع‌رسانی پذیرش۲۴): ری‌اکشنِ همه‌ی بیننده‌ها با شمارش، مثل کانال تلگرام زیر متن و داخل حباب.
 * لمسِ هر چیپ همان ایموجی را برای بیننده می‌زند/برمی‌دارد.
 */
function ChannelReactions({ reactions, onReact }) {
  const chips = FEEDBACK_EMOJIS.map((e) => ({ ...e, count: Number(reactions?.counts?.[e.key]) || 0 }))
    .filter((e) => e.count > 0)
    .sort((a, b) => b.count - a.count);
  if (chips.length === 0) return null;
  return (
    <div className="mb-0.5 mt-1 flex w-full flex-wrap gap-1" role="group" aria-label="ری‌اکشن‌ها">
      {chips.map(({ key, emoji, label, count }) => {
        const mine = reactions?.viewer_reaction === key;
        return (
          <button
            key={key}
            type="button"
            className={classNames(
              "inline-flex h-[26px] cursor-pointer items-center gap-1 rounded-full border-0 px-[9px] text-[12px] font-semibold transition-colors [font-family:inherit]",
              mine ? "bg-primary text-white" : "bg-primary/[0.08] text-primary hover:bg-primary/[0.14]"
            )}
            onClick={(e) => {
              e.stopPropagation();
              onReact?.(key);
            }}
            title={label}
            aria-label={`${label}: ${count.toLocaleString("fa-IR")}`}
            aria-pressed={mine}
          >
            <AppleEmoji emoji={emoji} size={16} />
            <span>{count.toLocaleString("fa-IR")}</span>
          </button>
        );
      })}
    </div>
  );
}

function hasChannelReactionCounts(reactions) {
  return FEEDBACK_EMOJIS.some((e) => Number(reactions?.counts?.[e.key]) > 0);
}

const MessageItem = memo(function MessageItem({ message, isMine, isGrouped, hasNextInGroup = false, showSenderInfo, avatarImages, ticketId, onAudioToTextSuccess, onImageClick, onVideoClick, onQuoteClick, onQuoteMessage, onForwardMessage, onForwardedSourceClick, onForwardedProfileClick, onDeleteMessage, onEditMessage, ticket, deletingMessageId, onRetryMessage, onCancelUpload, onFeedbackSuccess, onReconnectSync, isHighlighted, isFresh = false, onActionsMenuToggle, onCloseActionsMenu, onAvatarClick, onExternalLinkClick, onOpenReportModal, quickChatActionsEnabled = false, easybookPayAllowedForViewer = true, selectionMode = false, isSelected = false, onToggleSelection, onEnterSelectionMode, preferSmartIntakeForUntaggedBot = null, intakeSessionCreatedAt = null, viewerRemoteId = null, formerOwnerIds = null, channel = null }) {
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
  // پیام سامانه به اسم پذیرش۲۴، پاسخ خودکارِ خودِ طرف گفت‌وگو با برچسب «خودکار»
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
  // بعد از انتقال گفت‌وگو، پیام‌های صاحب قبلی با برچسب «فرستنده قبلی» می‌آید
  const isFormerOwnerMessage = isFormerOwnerSender(message, ticket, formerOwnerIds);
  const isPrivate = !!message.private;
  const avatarUserId = message.user?.remote_id;
  // برای پیام‌های پاسخ اتوماتیک، آواتار اساینی گفت‌وگو را نشان بده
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
  const timeBlockRef = useRef(null);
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
    (!!channel ||
      !!onQuoteMessage ||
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
  // تکه‌های هویتی متن (نام بیمار، عدد ۵ رقم به بالا) را لایهٔ DRM می‌کشد (useDrmLiveLayer)
  const sensitiveWords = useMemo(
    () => sensitiveNameWords([ticket?.owner?.full_name, ticket?.owner?.name, ticket?.owner?.first_name, ticket?.owner?.last_name]),
    [ticket?.owner?.full_name, ticket?.owner?.name, ticket?.owner?.first_name, ticket?.owner?.last_name]
  );
  const bodyHtml = useMemo(() => markSensitiveHtml(formatMessageBody(bodyText), sensitiveWords), [bodyText, sensitiveWords]);
  // دکمه‌های لینک مثل تلگرام زیر متن پیام می‌آیند، نه وسط آن
  const { html: bodyHtmlText, buttons: linkButtons } = useMemo(() => extractLinkButtons(bodyHtml), [bodyHtml]);
  const replacementOffer = useMemo(() => parseDoctorReplacementOffer(bodyText), [bodyText]);
  const hasForwardedBlock = !!message.forwarded_from;
  const quickChatParts = useMemo(() => {
    if (!quickChatActionsEnabled) return null;
    return parseQuickChatParts(bodyText);
  }, [quickChatActionsEnabled, bodyText]);
  const hasQuickChatAction = !!quickChatParts?.some((part) => part.type === "quickchat-action");
  const [activeQuickChatIndex, setActiveQuickChatIndex] = useState(null);
  // تا پیام زنده (یا رفرش) برسد، نتیجه‌ی موفقِ همین کلیک را فوراً نشان بده — منتظر
  // وب‌ساکت نمان، چون آن کانال گاهی چند ثانیه طول می‌کشد.
  const [optimisticRvChoiceN, setOptimisticRvChoiceN] = useState(null);
  const [optimisticRvConfirmText, setOptimisticRvConfirmText] = useState(null);
  useEffect(() => {
    if (optimisticRvChoiceN != null && rvAnsweredN === optimisticRvChoiceN) {
      setOptimisticRvChoiceN(null);
    }
  }, [rvAnsweredN, optimisticRvChoiceN]);
  const effectiveRvAnsweredN = optimisticRvChoiceN ?? rvAnsweredN;
  const effectiveRvIsAnswered = optimisticRvChoiceN != null || rvIsAnswered;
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
      const result = await executeQuickChatAction(part);
      if (slug === RETURN_VISIT_CHOICE_SLUG) {
        const chosenN = Number(part?.payload?.n);
        if (Number.isFinite(chosenN)) setOptimisticRvChoiceN(chosenN);
        if (typeof result === "string" && result) setOptimisticRvConfirmText(result);
        // خودِ پیام تاییدیه‌ی واقعی یک رکورد جداست که فقط از طریق وب‌ساکت آپدیت می‌شد؛ رفرش
        // ساکت تضمین می‌کند بدون وابستگی به آن کانال هم درست شود.
        if (typeof onReconnectSync === "function") {
          onReconnectSync().catch(() => {});
        }
      }
    } catch (error) {
      console.error("Quick chat action failed:", error);
      showErrorToast(toUserMessage(error?.message, "در برقراری ارتباط با سرویس رزرو خطا رخ داد."));
    } finally {
      setActiveQuickChatIndex(null);
    }
  }, [activeQuickChatIndex, easybookPayAllowedForViewer, onReconnectSync]);

  const handleChatRecoverySagaLinkClick = useChatRecoverySagaLink();

  // فایل ضبط تماس امن داخل گفت‌وگو نشان داده نمی‌شود (فقط پیش پشتیبانی می‌ماند)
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
  // Telegram voice bubble: the time sits in the bottom corner instead of a row of its own
  const isVoiceOnlyMessage =
    isAttachmentOnlyMessage && allAttachments.every((a) => String(a?.mimetype || "").toLowerCase().startsWith("audio/"));
  const isAppearing =
    isMine &&
    (message.isOptimistic === true || (message._messageKey && !message.id)) &&
    !isAttachmentOnlyMessage;
  // the optimistic bubble is swapped for the server's one a moment later and isAppearing turns false at once; dropping the
  // class then would cut the slide-in in half, so it stays for as long as the animation takes
  const [appearKept, setAppearKept] = useState(false);
  useEffect(() => {
    if (isAppearing) setAppearKept(true);
  }, [isAppearing]);
  useEffect(() => {
    if (!appearKept) return undefined;
    const t = setTimeout(() => setAppearKept(false), 900);
    return () => clearTimeout(t);
  }, [appearKept]);
  // ticks: pop when a message that was still sending is delivered, and again when it is read
  const sawPendingRef = useRef(false);
  const sawUnreadRef = useRef(false);
  if (isMine && message.isOptimistic && (message.status === "pending" || message.status === "sending")) sawPendingRef.current = true;
  if (isMine && !message.isOptimistic && !message.read_at) sawUnreadRef.current = true;
  const tickAnimated = (sawPendingRef.current && !message.isOptimistic) || (sawUnreadRef.current && !!message.read_at);
  // Telegram private chat: no avatars or sender names on bubbles; they only help a third person (admin) tell the two sides apart
  const viewerIsParticipant =
    ticket?.viewer_remote_id != null &&
    [ticket?.owner?.remote_id, ticket?.assignee?.remote_id].some((rid) => rid != null && Number(rid) === Number(ticket.viewer_remote_id));
  // only hide when the sender is the other side of the two-person chat; other staff, bots and former owners keep name/avatar
  const senderIsParticipant =
    senderId != null &&
    !isFormerOwnerMessage &&
    [ticket?.owner?.remote_id, ticket?.assignee?.remote_id].some((rid) => rid != null && Number(rid) === Number(senderId));
  const hideSenderInfo = viewerIsParticipant && senderIsParticipant;
  const hasSenderHeader = (!isMine && showSenderInfo && !isAutoReply && !hideSenderInfo) || isAutoReply;
  const isShortTextMessage = isShortMessageText(bodyText);
  // کانال: شمارشِ ری‌اکشن‌ها زیر متن می‌آید، پس ساعت در ردیف خودش می‌نشیند
  const showChannelReactions = !!channel && hasChannelReactionCounts(message.reactions);
  // Telegram: the time sits on the last text line when it fits, else on a line of its own at the bubble's bottom end.
  // An invisible spacer as wide as the time block ends the text; the real time block is pinned to the corner.
  const isTimeInline =
    !!bodyHtmlText &&
    !hasQuickChatAction &&
    linkButtons.length === 0 &&
    !getPaziresh24LinkPreview(bodyText) &&
    !/\[QUOTE_/.test(bodyText) &&
    !(isOptimisticFailed && message._errorMessage) &&
    !(betaCompactTopEnabled && isP24System) &&
    !showChannelReactions;
  // the spacer at the end of the text takes the real width of the time block (edited, ticks, reaction);
  // measured before the first paint too, so the bubble never grows a line after it is on screen
  useLayoutEffect(() => {
    const el = timeBlockRef.current;
    const bubble = bubbleRef.current;
    if (!isTimeInline || !el || !bubble || typeof ResizeObserver === "undefined") return undefined;
    const text = bubble.querySelector(".tg-time-spacer")?.previousElementSibling;
    const measure = () => {
      bubble.style.setProperty("--tg-time-w", `${Math.ceil(el.offsetWidth)}px`);
      if (!text) return;
      const tops = new Set([...text.getClientRects()].map((r) => Math.round(r.top)));
      bubble.toggleAttribute("data-tg-time-own-line", tops.size > 1 && /[\u0600-\u06FF]/.test(text.textContent || ""));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    if (text) ro.observe(text.parentElement);
    return () => ro.disconnect();
  }, [isTimeInline]);
  const isCompactBubble =
    !isTimeInline &&
    !!bodyHtml &&
    !hasQuickChatAction &&
    !hasForwardedBlock &&
    // پیام پذیرش۲۴ همیشه قالب ستونی دارد (سر، متن، ساعت)، نه ردیف فشرده‌ی پیام کوتاه
    !isP24System &&
    isShortTextMessage;

  const canDoubleTapLike = useMemo(
    () =>
      !!onFeedbackSuccess &&
      !isSupportMode() &&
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

  // کلیک، راست‌کلیک و لانگ‌پرس در ردیف پیام و بیرون از حباب هم مثل خود حباب کار کند
  const outsideBubble = (e) => !!bubbleRef.current && !bubbleRef.current.contains(e.target);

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
    if (isOnQuotedJump(e.target)) return;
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

    // like Telegram: the bubble slides to the left (towards the middle of the screen for own messages)
    if (dx >= 0) {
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
    const clamped = Math.min(-dx, MAX_OFFSET);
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
      Math.abs(dy) <= 40 &&
      -dx > SWIPE_THRESHOLD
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
            !isOnQuotedJump(lastTouchTargetRef.current) &&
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
      !isOnQuotedJump(e.target) &&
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


  // ───── کلاس‌های ظاهری حباب (Tailwind) ─────
  const bubbleTone = isP24System
    ? "p24"
    : showBotReplyStyle
      ? isSmartIntake
        ? "smart"
        : "auto"
      : isPrivate
        ? "private"
        : isMine
          ? "owner"
          : "other";
  // عکس/ویدیوی بدون کپشن: حباب شفاف، ساعت روی رسانه
  const bubblePlainMedia = isMediaOnlyMessage && (bubbleTone === "owner" || bubbleTone === "other");
  // Telegram: 11px from the bubble edge to the text, one text line makes a 33px bubble
  const bubblePadClass = isMediaOnlyMessage
    ? "p-0"
    : isVoiceOnlyMessage
      ? "px-3 pb-[19px] pt-2.5"
    : !hasBodyContent
      ? "px-2 pb-1.5 pt-1.5"
      : isTimeInline
        ? "px-[11px] pb-[4.3px] pt-[9.7px]"
        : isCompactBubble
          ? "px-[11px] pb-1.5 pt-1.5"
          : "px-[11px] pb-1.5 pt-[7px]";
  // MessageAttachments.css این دو متغیر را برای کشیدن رسانه تا لبهٔ حباب می‌خواند
  const bubblePadVars = isMediaOnlyMessage
    ? "[--bubble-pad-block:0px] [--bubble-pad-inline:0px]"
    : isAttachmentOnlyMessage
      ? "[--bubble-pad-block:8px] [--bubble-pad-inline:8px] md:[--bubble-pad-block:6px]"
      : isCompactBubble
        ? "[--bubble-pad-block:6px] [--bubble-pad-inline:10px]"
        : "[--bubble-pad-block:8px] [--bubble-pad-inline:10px]";
  // Telegram: 17px corners, 6px on the sender's side between bubbles of one group; the last one grows the tail
  // voice messages keep their tail too (Telegram); photos/videos are clipped to the bubble, so they do not
  const hasBubbleTail =
    (!hasAttachments || isVoiceOnlyMessage) && !isMediaOnlyMessage && !replacementOffer && !hasNextInGroup && (bubbleTone === "owner" || bubbleTone === "other" || bubbleTone === "p24" || bubbleTone === "auto" || bubbleTone === "smart");
  const tailOnStart = isMine && !isP24System;
  const bubbleShapeClass = classNames(
    "rounded-[17px]",
    isGrouped && (tailOnStart ? "rounded-ss-[6px]" : "rounded-se-[6px]"),
    hasNextInGroup ? (tailOnStart ? "rounded-es-[6px]" : "rounded-ee-[6px]") : hasBubbleTail && (tailOnStart ? "rounded-es-none" : "rounded-ee-none")
  );
  const bubbleClassName = classNames(
    "message-item__bubble relative",
    isP24System && "message-item__system-bubble",
    isAttachmentOnlyMessage && "message-item__bubble--attachment-only hb-attachment-only",
    isImageOnlyMessage && "message-item__bubble--image-only hb-image-only",
    isVideoOnlyMessage && "message-item__bubble--video-only hb-video-only",
    hasAttachments && !hasSenderHeader && "message-item__bubble--attachments-no-header hb-attachments-no-header",

    isP24System
      ? "block w-auto min-w-0 max-w-[80%] text-start md:max-w-[70%]"
      : classNames(
          // Telegram: a long press selects the message, never a run of text
          "min-w-0 [-webkit-touch-callout:none] [@media(max-width:768px)]:select-none",
          hasBodyContent ? "w-fit" : "w-auto",
          hasAttachments
            ? "max-w-[min(84%,500px)] overflow-hidden md:max-w-[min(82%,500px)]"
            : "max-w-[calc(100%-36px)] md:max-w-[70%]",
          isAttachmentOnlyMessage &&
            "overflow-hidden [&:has(.audio-attachment)]:min-w-[min(220px,100%)] md:[&:has(.audio-attachment)]:min-w-[min(260px,100%)]",
          isCompactBubble &&
            "inline-flex flex-wrap items-end justify-start gap-x-[5px] gap-y-0.5 md:gap-x-1.5 [&_.enhanced-attachments-container--with-content]:mb-1 [&_.message-item__attachments]:w-full [&_.message-item__attachments]:basis-full",
          (isMediaOnlyMessage || isVoiceOnlyMessage) && "[&_.message-item__attachments]:mb-0",
          isVoiceOnlyMessage && "!overflow-visible",
          bubblePadVars
        ),
    bubblePadClass,
    bubbleShapeClass,
    hasBubbleTail && (tailOnStart ? "tg-tail tg-tail--out" : "tg-tail tg-tail--in"),
    isTimeInline && (isMine ? "[--tg-time-w-fallback:58px]" : "[--tg-time-w-fallback:36px]"),
    bubblePlainMedia
      ? "border-0 bg-transparent"
      : bubbleTone === "private" && isSupportMode()
        ? SUPPORT_PRIVATE_BUBBLE
        : bubbleTone === "auto" && isSupportMode()
          ? SUPPORT_AUTO_BUBBLE
          : BUBBLE_TONE[bubbleTone],
    // حباب دور کارت پیشنهاد جایگزینی: بی‌پس‌زمینه تا کارت دوبار قاب نشود
    replacementOffer && "!border-0 !bg-transparent !p-0 !shadow-none",
    isHighlighted && "message-item__bubble--highlighted",
    isHighlighted &&
      "before:pointer-events-none before:absolute before:inset-0 before:animate-[message-highlight-bg_2.2s_ease-out_forwards] before:rounded-[inherit] before:bg-[rgba(74,144,226,0.2)] before:content-['']"
  );
  // رنگ ساعت و تیک
  const tsToneClass = isMediaOnlyMessage
    ? "text-white/95"
    : bubbleTone === "private"
          ? (isSupportMode() ? "text-amber-700 opacity-[0.85]" : "text-indigo-500 opacity-[0.85]")
          : bubbleTone === "owner"
            ? "text-primary/70"
            : "text-slate-400";
  const tsIconClass = isMediaOnlyMessage
    ? TS_ICON_MEDIA
    : bubbleTone === "smart" || bubbleTone === "auto" || bubbleTone === "private"
      ? TS_ICON_TONED
      : TS_ICON_DEFAULT;
  const messageItemClassName = classNames(
    "message-item relative flex shrink-0 items-end gap-1.5 overflow-visible px-[11px] md:gap-2",
    isMine ? "message-item--owner" : "message-item--other",
    // 6px between bubbles of one sender (white on the light grey needs a visible gap), 8px when the sender changes
    isGrouped ? "mb-0 mt-1.5" : "mb-0 mt-2",
    // پذیرش۲۴ like a bot in Telegram: an ordinary incoming bubble
    isP24System ? "message-item--p24-system justify-end" : isMine ? "justify-start" : "justify-end",
    isPrivate && "message-item--private",
    !isP24System && showBotReplyStyle && "message-item--auto-reply",
    (isAppearing || appearKept) && "message-item--appearing",
    isFresh && !isMine && "message-item--arriving",
    selectionMode && "message-item--selecting cursor-pointer !ps-10",
    // Telegram: the whole row of a selected message is tinted, the bubble stays as it is
    isSelected && "bg-primary/[0.12]"
  );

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

  const messageBodyClass = classNames(
    "m-0 w-auto min-w-0 max-w-full flex-auto whitespace-normal text-[14px] leading-[18.75px] text-slate-900 [word-break:break-word]",
    !isTimeInline && "mb-0.5",
    "[&_p]:mb-[0.5em] [&_p]:mt-0 [&_p:last-child]:mb-0",
    isCompactBubble && "inline !m-0 p-0",

    RICH_TEXT
  );
  const messageBodyEl = hasBodyContent ? (
    <div
      className={classNames(
        "flex w-auto max-w-full flex-col flex-wrap items-start",
        isCompactBubble && "contents",
        isAttachmentOnlyMessage && "w-full min-w-0 self-stretch",
        isPrivate && "!text-slate-800 [&_*]:!text-slate-800"
      )}
      onClick={handleMessageContentClick}
    >
      {isPrivate && (
        <span
          className={classNames(
            "inline-flex shrink-0 items-center align-middle [&_svg]:h-3 [&_svg]:w-3",
            isSupportMode() ? "text-amber-600" : "text-indigo-500",
            isCompactBubble ? "me-1" : "me-1.5"
          )}
          title="پیام محرمانه"
          aria-hidden={!isSupportMode()}
        >
          <LockIcon />
          {isSupportMode() && <span className="ms-1 text-[11px] font-medium leading-none text-amber-700">یادداشت داخلی</span>}
        </span>
      )}
      {message.quoted_message && (
        <QuotedMessage
          quotedMessage={message.quoted_message}
          onQuoteClick={onQuoteClick}
          onSagaLinkClick={handleChatRecoverySagaLinkClick}
          className={isCompactBubble ? "block w-full basis-full" : "w-full"}
        />
      )}
      {hasQuickChatAction ? (
        <div className={classNames(messageBodyClass, "flex flex-col items-start gap-2")}>
          {quickChatParts.map((part, partIndex) => {
            if (part.type === "text") {
              if (!part.text || !part.text.trim()) return null;
              const partHtml = markSensitiveHtml(formatMessageBody(part.text), sensitiveWords);
              return partHtml && partHtml.trim() ? (
                <div
                  key={`quickchat-text-${partIndex}`}
                  className="w-full"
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
                className={classNames(
                  QUICKCHAT_ACTION_BTN,
                  easybookBlocked && QUICKCHAT_ACTION_BTN_LOCKED,
                  isP24System &&
                    "border-primary/15 bg-primary/[0.06] bg-none text-[12.5px] shadow-none hover:enabled:translate-y-0 hover:enabled:border-primary/15 hover:enabled:bg-primary/[0.06] hover:enabled:bg-none hover:enabled:shadow-none"
                )}
                onClick={(e) => {
                  e.stopPropagation();
                  handleQuickChatAction(part, partIndex);
                }}
                disabled={isSubmitting || activeQuickChatIndex != null || easybookBlocked}
                data-quickchat-submitting={isSubmitting ? "true" : undefined}
                title={
                  easybookBlocked
                    ? "فقط مالک این گفت‌وگو می‌تواند به درگاه پرداخت برود."
                    : undefined
                }
              >
                {isSubmitting ? "در حال انتقال..." : part.label || "انجام عملیات"}
              </button>
            );
          })}
        </div>
      ) : bodyHtmlText ? (
        isTimeInline ? (
          <div className={messageBodyClass}>
            <span dangerouslySetInnerHTML={{ __html: bodyHtmlText }} />
            <span className="tg-time-spacer" aria-hidden />
          </div>
        ) : (
          <div
            className={messageBodyClass}
            dangerouslySetInnerHTML={{ __html: bodyHtmlText }}
          />
        )
      ) : null}
      {linkPreview ? (
        <a
          className="mt-2 flex max-w-[280px] items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-inherit no-underline"
          href={linkPreview.url}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => {
            e.stopPropagation();
            handleChatRecoverySagaLinkClick(e, linkPreview.url);
          }}
        >
          <span className="flex h-[34px] w-[34px] flex-none items-center justify-center rounded-full bg-slate-100 text-primary" aria-hidden>
            {linkPreview.kind === "doctor" ? <DoctorIcon className="h-5 w-5" /> : linkPreview.kind === "invoice" ? <ReceiptIcon className="h-5 w-5" /> : <HospitalIcon className="h-5 w-5" />}
          </span>
          <span className="flex min-w-0 flex-col [&_b]:overflow-hidden [&_b]:text-ellipsis [&_b]:whitespace-nowrap [&_b]:text-[13px] [&_b]:font-semibold [&_b]:text-slate-800 [&_span]:text-xs [&_span]:text-primary">
            <b>{linkPreview.title}</b>
            <span>{linkPreview.subtitle}</span>
          </span>
        </a>
      ) : null}
    </div>
  ) : null;

  // نکته: این بلوک عمداً بعد از همه‌ی هوک‌های بالا و درست قبل از return اصلی قرار دارد
  // (نه قبل‌تر، نه با یک return زودهنگام) تا تعداد هوک‌های فراخوانی‌شده برای پیام سیستمی
  // و غیرسیستمی همیشه یکسان بماند؛ وگرنه React با خطای #300 کرش می‌کند.
  if (message.system) {
    const isReturnVisitResolvedPill = message.system === "RETURN_VISIT_RESOLVED";
    // OFF_HOURS_NOTICE stays a two-line card (its bold first line does not fit a chip). طرح v4: قاب
    // خاکستری کم‌رنگ وسط‌چین بدون آیکون، نه کارت سفید سیستمی معمولی.
    const isOffHoursCard = message.system === "OFF_HOURS_NOTICE";
    const isSystemCard = hasQuickChatAction || isOffHoursCard;
    // Telegram chip shows no time; tapping the chip shows it instead
    const isPlainSystemChip =
      !isSystemCard &&
      !isVoiceCallSystemMessage(message) &&
      !(healthRecord.enabled && isHealthRecordAccessMessage(message));
    const systemNode = (
      <div
        className="message-item relative mb-0 mt-2 flex shrink-0 items-end justify-center gap-1.5 overflow-visible px-2.5"
        data-message-id={message.id ?? message._messageKey}
      >
        <div
          className={classNames(
            "message-item__system-bubble text-brand [&:has(>.vc-message)]:flex-wrap [&:has(>.vc-message)]:justify-center [&:has(>.vc-message)>.message-timestamp]:order-1",
            betaP24SenderEnabled && "message-item__system-bubble--stacked",
            isOffHoursCard
              ? "block max-w-[min(88%,360px)] rounded-[14px] border border-solid border-slate-500/[0.14] bg-slate-500/[0.08] px-3.5 py-2 text-center text-[12px] font-normal leading-5 text-slate-600"
              : isSystemCard
              ? "block max-w-[min(88%,360px)] rounded-[18px] border-0 bg-white px-3.5 pb-3 pt-2.5 text-start text-[14px] leading-5 text-slate-900 shadow-[0_1px_1.5px_rgba(0,0,0,0.12)]"
              : betaP24SenderEnabled
                ? classNames("inline-flex max-w-[85%] items-center gap-1 rounded-[11px] border-none px-2.5 py-0.5 text-center text-[13px] font-medium leading-[18px] [&_a]:!text-white [&_a]:underline", SERVICE_CHIP)
                : classNames("inline-flex max-w-[85%] items-center gap-1 rounded-[11px] border-none px-2.5 py-0.5 text-center text-[13px] font-medium leading-[18px] [&_a]:!text-white [&_a]:underline", SERVICE_CHIP)
          )}
          onClick={
            isPlainSystemChip
              ? (e) => {
                  if (e.target.closest("a[href], button")) return;
                  showTimeTooltip(e, message.created_at);
                }
              : undefined
          }
        >
          {healthRecord.enabled && isHealthRecordAccessMessage(message) ? (
            <HealthRecordAccessCard message={message} ticketId={ticketId ?? message.ticket_id} />
          ) : hasQuickChatAction ? (
            <div className="inline-flex items-center gap-1.5">
              <SystemMessageIcon message={message} />
              <div className="flex w-full flex-col items-stretch gap-2">
                {quickChatParts.map((part, partIndex) => {
                  if (part.type === "text") {
                    if (!part.text || !part.text.trim()) return null;
                    const partHtml = markSensitiveHtml(formatMessageBody(part.text), sensitiveWords);
                    return partHtml && partHtml.trim() ? (
                      <span
                        key={`sys-quickchat-text-${partIndex}`}
                        className={classNames(
                          "whitespace-pre-wrap [word-break:break-word]",
                          isReturnVisitResolvedPill && "font-semibold text-emerald-800",
                          RICH_TEXT
                        )}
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
                  const isSelected = effectiveRvIsAnswered && optionN === effectiveRvAnsweredN;
                  const isDimmed = effectiveRvIsAnswered && !isSelected;
                  const btnClass = classNames(
                    "flex min-h-12 w-full cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 font-[inherit] text-[13px] leading-[1.4] text-slate-800 transition duration-150 hover:enabled:bg-slate-50 disabled:cursor-default [@media(min-width:481px)]:min-h-11",
                    isSelected && "border-primary bg-primary text-white opacity-100 hover:enabled:bg-primary",
                    isDimmed && "border-slate-200 bg-transparent text-slate-400 opacity-70"
                  );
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
                      {number && (
                        <span
                          className={classNames(
                            "min-w-4 flex-none text-center text-xs font-semibold text-slate-400",
                            isSelected && "bg-white/25 text-white"
                          )}
                        >
                          {number}
                        </span>
                      )}
                      <span className="flex-1 text-start">{isSubmitting ? "در حال ثبت..." : optionText}</span>
                      {isSelected ? (
                        <CheckIcon className="h-4 w-4 flex-none text-white opacity-85" />
                      ) : optionIcon ? (
                        <svg className="h-4 w-4 flex-none text-primary opacity-85" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                          <path d={SYSTEM_ICON_PATHS[optionIcon]} />
                        </svg>
                      ) : null}
                    </button>
                  );
                })}
              </div>
              {optimisticRvConfirmText ? (
                <div className="mt-2 text-[13px] font-semibold text-emerald-800">{optimisticRvConfirmText}</div>
              ) : null}
            </div>
          ) : (
            bodyHtml && (
              <>
              <span
                className={classNames(
                  "inline-flex items-center gap-1.5",
                  // in the chip the icon shrinks to the text line so the chip keeps its height
                  !isSystemCard && "[&>span:first-child]:h-[18px] [&>span:first-child]:w-[18px] [&>span:first-child>svg]:h-3 [&>span:first-child>svg]:w-3"
                )}
              >
                {isOffHoursCard ? null : <SystemMessageIcon message={message} />}
                <span
                  className={classNames(
                          "whitespace-pre-wrap [word-break:break-word]",
                          isReturnVisitResolvedPill && "font-semibold",
                          RICH_TEXT
                        )}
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
          <div
            className={classNames(
              "message-timestamp inline-flex shrink-0 items-center justify-start gap-0.5 text-slate-400 [direction:rtl]",
              // Telegram service messages carry no time; quick-chat cards (white) keep theirs
              !isSystemCard && !isVoiceCallSystemMessage(message) && "!hidden",
              betaP24SenderEnabled
                ? "m-0 text-[11px] before:me-1 before:content-['·']"
                : "mt-0 text-[9px] md:mt-0.5 md:text-[10px]"
            )}
          >
            <span>{formatRelativeTime(message.created_at)}</span>
            <button
              type="button"
              className={classNames(TS_ICON_BASE, TS_ICON_DEFAULT)}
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
          isGrouped={isGrouped}
          hasNextInGroup={hasNextInGroup}
          ticketId={ticketId}
          viewerRemoteId={viewerRemoteId}
          time={formatClockTime(message.created_at)}
          fallback={systemNode}
        />
      );
    }
    return systemNode;
  }

  return (
    <div
      className={messageItemClassName}
      data-message-id={message.id ?? message._messageKey}
      style={onQuoteMessage ? { touchAction: "pan-y" } : undefined}
      onClick={selectionMode ? handleBubbleClick : (e) => outsideBubble(e) && !isMobileMessageInteraction() && handleBubbleMenuClick(e)}
      onContextMenu={(e) => outsideBubble(e) && handleBubbleContextMenu(e)}
      onMouseDown={(e) => outsideBubble(e) && handleBubbleMouseDown(e)}
      onMouseMove={(e) => outsideBubble(e) && handleBubbleMouseMove(e)}
      onMouseUp={(e) => outsideBubble(e) && handleBubbleMouseUp(e)}
      onMouseLeave={(e) => outsideBubble(e) && handleBubbleMouseLeave(e)}
      onTouchStart={(e) => outsideBubble(e) && handleBubbleTouchStart(e)}
      onTouchMove={(e) => outsideBubble(e) && handleBubbleTouchMove(e)}
      onTouchEnd={(e) => outsideBubble(e) && handleBubbleTouchEnd(e)}
      onTouchCancel={(e) => outsideBubble(e) && handleBubbleTouchCancel(e)}
    >
      {selectionMode && canSelectMessage && (
        <div
          className={classNames(
            "pointer-events-none absolute start-2.5 top-1/2 z-[2] flex h-[22px] w-[22px] -translate-y-1/2 items-center justify-center rounded-full border-2 border-white text-white shadow-[0_0_0_1px_rgba(0,0,0,0.08)]",
            isSelected ? "bg-primary" : "bg-black/[0.12]"
          )}
          aria-hidden
        >
          {isSelected && (
            <CheckIcon className="tg-pop h-3 w-3" />
          )}
        </div>
      )}
      <div
        className={bubbleClassName}
        ref={bubbleRef}
        style={{
          transform: swipeOffset ? `translateX(${-swipeOffset}px)` : undefined,
          transition: swipeOffset ? "none" : "transform 0.16s ease-out",
          touchAction: onQuoteMessage ? "pan-y" : undefined,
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
            className="pointer-events-none absolute left-1/2 top-1/2 z-[6] -translate-x-1/2 -translate-y-1/2 animate-[message-like-burst_0.7s_ease-out_forwards] select-none text-5xl leading-none motion-reduce:animate-none motion-reduce:opacity-0"
            aria-hidden
            onAnimationEnd={() => setLikeBurstKey(null)}
          >
            {DOUBLE_TAP_LIKE_CHAR}
          </span>
        )}
        {!isMine && showSenderInfo && !isAutoReply && !hideSenderInfo && (
          <span
            className={classNames(
              "mb-0.5 block text-[11px] font-semibold text-slate-600 md:mb-1 md:text-xs",
              isCompactBubble && "w-full basis-full",
              (isAttachmentOnlyMessage || hasAttachments) && !isMediaOnlyMessage && "overflow-visible px-0.5",
              isMediaOnlyMessage && "!m-0 box-border max-w-full rounded-t-[18px] bg-white !px-3.5 !pb-1.5 !pt-2",
              isPrivate && (isSupportMode() ? "!font-semibold !text-amber-700" : "!font-semibold !text-indigo-600")
            )}
          >
            {senderName}
            {isFormerOwnerMessage ? " (فرستنده قبلی)" : ""}
            {message._channelBadge ? (
              <span className="ms-1.5 whitespace-nowrap rounded-full bg-primary/10 px-[7px] py-px align-middle text-[10px] font-semibold text-primary">
                {message._channelBadge}
              </span>
            ) : null}
          </span>
        )}
        {/* its row is there from the first frame (hidden until the kind is known), so nothing moves */}
        {isAutoReply && !isP24System && (
          <div
            className={classNames(
              botStylePending && "invisible",
              "mb-0.5 flex w-fit max-w-full items-center gap-1 text-[12.5px] font-semibold leading-[18px]",
              isSmartIntake
                ? "message-item__auto-reply-badge--smart-intake text-primary [&_span]:overflow-hidden [&_span]:text-ellipsis [&_span]:whitespace-nowrap"
                : isSupportMode()
                  ? "w-fit rounded-lg border border-cyan-500/45 bg-cyan-500/15 px-2 py-0.5 text-[11px] font-bold text-cyan-700"
                  : "text-green-600",
              isMediaOnlyMessage &&
                `!m-0 box-border w-full max-w-full rounded-t-[18px] rounded-b-none border-none bg-none !px-3.5 !pb-1.5 !pt-2 ${isMine ? "bg-[#ebeffe]" : "bg-white"}`
            )}
            aria-label={isSmartIntake ? smartIntakeBadgeLabel : showOwnAutoLabel ? "خودکار" : "پاسخ اتوماتیک"}
          >
            {isSmartIntake ? (
              <svg className="h-3.5 w-3.5 shrink-0 opacity-90" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden>
                <path d="M12 2a7 7 0 0 0-7 7v1.1A4.5 4.5 0 0 0 7.5 19h9A4.5 4.5 0 0 0 19 10.1V9a7 7 0 0 0-7-7zm0 2a5 5 0 0 1 5 5v.7l-.3.1A2.5 2.5 0 0 1 16.5 17h-9A2.5 2.5 0 0 1 7.3 9.8L7 9.7V9a5 5 0 0 1 5-5z" fill="currentColor"/>
                <circle cx="9" cy="12.5" r="1" fill="currentColor"/>
                <circle cx="15" cy="12.5" r="1" fill="currentColor"/>
                <path d="M9.5 15.2c.8.7 1.7 1 2.5 1s1.7-.3 2.5-1" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/>
              </svg>
            ) : (
              <svg className="h-3.5 w-3.5 shrink-0 opacity-90" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden>
                <path d="M20 9V7c0-1.1-.9-2-2-2h-3c0-1.66-1.34-3-3-3S9 3.34 9 5H6c-1.1 0-2 .9-2 2v2c-1.66 0-3 1.34-3 3s1.34 3 3 3v4c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2v-4c1.66 0 3-1.34 3-3s-1.34-3-3-3zM7.5 11.5c0-.83.67-1.5 1.5-1.5s1.5.67 1.5 1.5S9.83 13 9 13s-1.5-.67-1.5-1.5zM16 17H8v-2h8v2zm-.5-4c-.83 0-1.5-.67-1.5-1.5S14.67 10 15.5 10s1.5.67 1.5 1.5S16.33 13 15.5 13z" fill="currentColor"/>
              </svg>
            )}
            <span>{isSmartIntake ? smartIntakeBadgeLabel : showOwnAutoLabel ? "خودکار" : isSupportMode() ? "پاسخ خودکار" : "پاسخ اتوماتیک"}</span>
          </div>
        )}
        {hasForwardedBlock && (
          <ForwardedMessageBlock
            forwardedFrom={message.forwarded_from}
            ticket={ticket}
            avatarImages={avatarImages}
            onSourceClick={onForwardedSourceClick}
            onProfileClick={onForwardedProfileClick ?? onAvatarClick}
            mediaTone={isMediaOnlyMessage ? (isMine ? "owner" : "other") : undefined}
            className={isCompactBubble ? "w-full basis-full" : undefined}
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
        ) : replacementOffer ? (
          <DoctorReplacementCard offer={replacementOffer} onActionClick={handleChatRecoverySagaLinkClick} />
        ) : betaCompactTopEnabled && narrowScreen && isP24System && p24IsLong ? (
          <P24Collapsible>{messageBodyEl}</P24Collapsible>
        ) : (
          messageBodyEl
        )}
        {showChannelReactions && (
          <ChannelReactions reactions={message.reactions} onReact={(key) => channel.onReact?.(message, key)} />
        )}
        <div
          ref={timeBlockRef}
          className={classNames(
            "flex w-full items-center justify-start gap-2 [direction:ltr]",
            isTimeInline
              ? classNames("absolute bottom-[2.5px] m-0 w-auto", isMine ? "left-[7px]" : "left-[11px]")
              : isMediaOnlyMessage
              ? "pointer-events-none absolute bottom-1.5 left-1.5 right-auto z-[4] m-0 w-auto gap-1 [&>*]:pointer-events-auto [&_.message-feedback__trigger--readonly]:p-0 [&_.message-feedback__trigger--readonly]:text-white/95 [&_.message-feedback__trigger:hover]:bg-transparent [&_.message-feedback__trigger:hover]:text-white [&_.message-feedback__trigger]:p-0 [&_.message-feedback__trigger]:text-white/95"
              : isVoiceOnlyMessage
                ? classNames("absolute bottom-[3px] m-0 w-auto", isMine ? "right-[7px]" : "right-3")
                : "mt-0.5",
            isCompactBubble && "m-0 w-auto flex-none self-end me-auto"
          )}
        >
          <div
            className={classNames(
              "flex items-center gap-1",
              isCompactBubble && "items-end",
              isMediaOnlyMessage &&
                "inline-flex rounded-full bg-black/50 py-0.5 ps-1.5 pe-[7px]"
            )}
          >
            <div
              className={classNames(
                "message-timestamp inline-flex shrink-0 items-center justify-start gap-0.5 text-[12px] leading-4 mt-0 [direction:rtl]",
                tsToneClass,
                isCompactBubble && "!mt-0 whitespace-nowrap",
                isMediaOnlyMessage && "!mt-0 !text-[11px] leading-[1.2]"
              )}
            >
              {message.edited_at && !message.system ? (
                <span className="me-1 whitespace-nowrap opacity-80">ویرایش‌شده</span>
              ) : null}
              {channel && message._channelBadge ? (
                <span className="me-1.5 whitespace-nowrap rounded-full bg-primary/10 px-1.5 py-px text-[10px] font-semibold text-primary">
                  {message._channelBadge}
                </span>
              ) : null}
              {channel && message.view_count != null ? (
                <span className="me-1.5 inline-flex items-center gap-0.5 whitespace-nowrap" aria-label="تعداد بازدید">
                  <EyeIcon className="h-3 w-3" aria-hidden />
                  {(Number(message.view_count) || 0).toLocaleString("fa-IR")}
                </span>
              ) : null}
              {/* Telegram: incoming bubbles show only the time (tap it for the full date) */}
              {!isMine ? (
                <button
                  type="button"
                  className="cursor-pointer border-none bg-transparent p-0 font-[inherit] text-inherit [line-height:inherit]"
                  aria-label="نمایش تاریخ و زمان"
                  onClick={(e) => showTimeTooltip(e, message.created_at, null)}
                >
                  {formatClockTime(message.created_at)}
                </button>
              ) : (
                <span>{formatClockTime(message.created_at)}</span>
              )}
              {canCancelOutboundUpload ? null : isMine && isOptimisticPending ? (
              <span
                className={classNames(TS_ICON_BASE, tsIconClass)}
                title="در حال ارسال..."
                aria-label="در حال ارسال"
              >
                <PendingSpinnerIcon />
              </span>
            ) : isMine && isOptimisticFailed ? (
              <button
                type="button"
                className={classNames(TS_FAILED, isMediaOnlyMessage && "!text-red-200")}
                onClick={() => onRetryMessage?.(message._retryData)}
                title="تلاش مجدد برای ارسال پیام"
                aria-label="تلاش مجدد برای ارسال پیام"
              >
                <RefreshIcon className="h-3.5 w-3.5" />
              </button>
            ) : !isMine ? null : (
              <button
                type="button"
                className={classNames(TS_ICON_BASE, tsIconClass)}
                onClick={(e) => showTimeTooltip(e, message.created_at, isMine ? message.read_at : null)}
                title="نمایش تاریخ و زمان"
                aria-label="نمایش تاریخ و زمان"
              >
                {isMine && !isOptimisticPending && !isOptimisticFailed ? (
                  message.read_at ? (
                    <span key="read" className={classNames(TS_TICK_DOUBLE, isMediaOnlyMessage && "[&_svg:last-child]:!-ms-[7px]", tickAnimated && "tg-tick-in")} aria-hidden>
                      <TimeInfoIcon />
                      <TimeInfoIcon />
                    </span>
                  ) : (
                    <span key="sent" className={classNames("inline-flex", tickAnimated && "tg-tick-in")}>
                      <TimeInfoIcon />
                    </span>
                  )
                ) : (
                  <TimeInfoIcon />
                )}
              </button>
            )}
            </div>
            {isMine && isOptimisticFailed && message._errorMessage ? (
              <p
                className={classNames(
                  "m-0 mt-1 min-w-0 flex-1 px-1 text-xs font-semibold leading-[1.45] text-red-700 [overflow-wrap:anywhere]",
                  isMine ? "text-right" : "text-left"
                )}
                role="alert"
              >
                {message._errorMessage}
              </p>
            ) : null}
            {message.id && ticket && !isSupportMode() && (() => {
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
            {canUse("messageReport") && !isMine && showReportPrompt && onOpenReportModal && (
              <button
                type="button"
                className={classNames(
                  "inline-flex shrink-0 animate-[message-report-prompt-in_0.22s_ease] items-center gap-0.5 whitespace-nowrap rounded-[3px] border-none bg-transparent px-[3px] text-[10px] font-medium leading-none text-slate-400 transition duration-200 hover:bg-red-600/[0.08] hover:text-red-600",
                  isMediaOnlyMessage && "!p-0 text-white/90 hover:bg-transparent hover:text-red-200"
                )}
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenReportModal(message);
                }}
                title="گزارش تخلف"
                aria-label="گزارش تخلف"
              >
                <ReportViolationIcon size={10} />
                <span className="tracking-[-0.01em] [font-size:inherit] [line-height:inherit]">گزارش تخلف</span>
              </button>
            )}
          </div>
        </div>
        {linkButtons.length > 0 && !replacementOffer && (
          <div className="mt-1.5 flex min-w-[160px] flex-col gap-1">
            {linkButtons.map((b, idx) => (
              <a
                key={`${b.href}-${idx}`}
                className={classNames(
                  "flex h-[34px] items-center justify-center gap-1 overflow-hidden text-ellipsis whitespace-nowrap rounded-xl bg-primary/10 px-3 text-[13px] font-medium text-primary no-underline transition-colors duration-150 hover:bg-primary/[0.14] active:bg-primary/20",
                  isMine && "bg-white hover:bg-white active:bg-white",
                  isP24System &&
                    "bg-slate-100 text-[12.5px] hover:bg-slate-100"
                )}
                href={b.href}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => {
                  e.stopPropagation();
                  handleChatRecoverySagaLinkClick(e, b.href);
                }}
              >
                <span>{b.label}</span>
                <ExternalLinkIcon className="h-3.5 w-3.5" />
              </a>
            ))}
          </div>
        )}
      </div>
      {onQuoteMessage && swipeOffset > 8 && (
        <div
          // Telegram: a round reply badge in the service colour grows in as the bubble slides
          className={classNames("pointer-events-none absolute right-2.5 top-1/2 flex h-8 w-8 items-center justify-center rounded-full text-white", SERVICE_CHIP)}
          aria-hidden
          style={{
            opacity: Math.min(swipeOffset / 60, 1),
            transform: `translateY(-50%) scale(${0.5 + Math.min(swipeOffset / 60, 1) * 0.5})`,
          }}
        >
          <SiteReplyIcon className="h-[18px] w-[18px]" />
        </div>
      )}
      {!channel && !isMine && showSenderInfo && !isP24System && !hideSenderInfo && !isAutoReply && (() => {
        const colorId =
          assigneeAvatarId != null ? assigneeAvatarId : senderId;
        const avatarEl = (
          <UserAvatar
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
            className={classNames(AVATAR_CLASS, "cursor-pointer border-none bg-transparent p-0 hover:brightness-95")}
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
          <div className={AVATAR_CLASS} title={senderName} aria-hidden>
            {avatarEl}
          </div>
        );
      })()}
      {!channel && !isMine && !showSenderInfo && !isP24System && !hideSenderInfo && !isAutoReply && <div className="h-px w-7 shrink-0 [@media(min-width:481px)_and_(max-width:999px)]:w-8 [@media(min-width:1000px)]:w-9" />}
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
  // کانال (اطلاع‌رسانی پذیرش۲۴): { onReact(message, emojiKey), menuItems(message) => [{ key, label, icon, danger, onClick }] }.
  // بی‌آن (همه‌ی گفت‌وگوها) هیچ چیزی عوض نمی‌شود.
  channel = null,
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
  // ضبط تماس: صداهای منتظرِ تأیید قبل از اشتراک
  const [recordingShareAudios, setRecordingShareAudios] = useState(null);
  /** همه‌ی صداهای پیام را یکجا به اشتراک می‌گذارد؛ اگر نشد، دانلود می‌کند. */
  const shareMessageAudios = useCallback(async (audios) => {
    if (!audios?.length) return;
    try {
      const blobs = await Promise.all(audios.map((att) => fetchAttachmentBlob(att)));
      const names = audios.map((att) => getAttachmentDownloadName(att, "audio-file"));
      if (blobs.length === 1) {
        await shareOrDownloadBlob(blobs[0], names[0]);
        return;
      }
      const files =
        typeof File === "function"
          ? blobs.map((blob, i) => new File([blob], names[i], { type: blob.type || "audio/mpeg" }))
          : [];
      if (files.length && navigator.canShare?.({ files })) {
        await navigator.share({ files });
      } else {
        blobs.forEach((blob, i) => triggerBlobDownload(blob, names[i]));
      }
    } catch (error) {
      if (error?.name !== "AbortError") showErrorToast("اشتراک‌گذاری فایل صوتی ممکن نشد.");
    }
  }, []);
  const actionsMenuBtnRef = useRef(null);
  const actionsMenuPortalRef = useRef(null);
  const actionsMenuOpenedAtRef = useRef(0);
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
    shieldGhostActivation(e, actionsMenuOpenedAtRef.current);
  }, []);

  const actionsMenuInputBlocked = useActionsMenuInputBlocked(actionsMenu);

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

  useActionsMenuDismiss({
    open: actionsMenu.message,
    openedAtRef: actionsMenuOpenedAtRef,
    bubbleRef: actionsMenuBtnRef,
    menuRef: actionsMenuPortalRef,
    barRef: reactionBarPortalRef,
    onClose: closeActionsMenu,
    setMenuState: setActionsMenu,
  });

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

  // the player bar and the floating video circle send the user to a message and ask for the same
  // scroll and flash as a tap on the pinned message
  useEffect(() => {
    const onHighlight = (e) => {
      const id = e?.detail?.id;
      if (id != null) handleQuoteClick(id);
    };
    window.addEventListener("hami:highlight-message", onHighlight);
    return () => window.removeEventListener("hami:highlight-message", onHighlight);
  }, [handleQuoteClick]);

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
    // the message never came: drop the param so nothing keeps waiting for it
    const timeoutId = window.setTimeout(() => {
      window.clearInterval(intervalId);
      clearHighlightParam();
    }, 10000);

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
    // فرم پیش‌پذیرشی که خودِ صاحب گفت‌وگو پر کرده، پیام خودِ اوست
    return attributePatientIntakeToOwner(list, ticket);
  }, [messages, ticket]);
  const formerOwnerIds = useMemo(() => collectFormerOwnerIds(messages), [messages]);
  // support: the one agent answer the owner is asked to rate (the support site's rule)
  const supportFeedbackTargetId = useMemo(
    () => (isSupportMode() ? findSupportFeedbackTarget(ticket, sortedMessages) : null),
    [ticket, sortedMessages]
  );
  // a message that arrives while the chat is open slides in; the ones loaded with the chat, or older pages, do not
  const arrivalRef = useRef({ seen: null, armedAt: 0, fresh: new Map() });
  {
    const st = arrivalRef.current;
    const keys = sortedMessages.map((m) => m.id ?? m._messageKey).filter((k) => k != null);
    if (!st.seen) {
      if (keys.length) {
        st.seen = new Set(keys);
        st.armedAt = performance.now();
      }
    } else {
      const armed = performance.now() - st.armedAt > 1500;
      keys.slice(-3).forEach((k) => {
        if (!st.seen.has(k) && armed) st.fresh.set(k, performance.now());
      });
      keys.forEach((k) => st.seen.add(k));
    }
  }
  const callCallers = useCallCallers(ticketId, sortedMessages);
  const messageListRootRef = useRef(null);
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

  const actionsStackSize = useActionsStackSize(!!actionsMenuMsg, actionsMenuPortalRef, reactionBarPortalRef);

  const canReactToActionsMenuMsg = useMemo(() => {
    if (channel) return !!actionsMenuMsg?.id;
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
  }, [actionsMenuMsg, ticket, effectiveCurrentUserId, onFeedbackSuccess, channel]);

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
        <div className="message-list flex min-h-full w-full flex-1 flex-col items-center justify-center gap-2.5 text-[0.95rem] text-slate-500 md:gap-4" dir="rtl">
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
      <div className="message-list flex min-h-full w-full flex-1 flex-col items-center justify-center gap-2.5 text-[0.95rem] text-slate-500 md:gap-4" dir="rtl">
        {starterMessageEnabled && onSendStarterMessage ? (
          <EmptyChatStarter
            displayName={currentUserDisplayName}
            onSend={onSendStarterMessage}
            sending={starterSending}
            error={starterError}
          />
        ) : (
          <p>{starterError || "هنوز پیامی در این گفت‌وگو نیست."}</p>
        )}
      </div>
    );
  }

  return (
    <div className="message-list flex min-h-min w-full flex-col" dir="rtl" ref={messageListRootRef}>
      <FloatingDateChip listRef={messageListRootRef} />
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
        const supportFeedbackHere = supportFeedbackTargetId != null && msg.id === supportFeedbackTargetId;
        const supportFeedbackBadge =
          isSupportMode() && !supportFeedbackHere && ticket?.view_reason === "owner" && msg.satisfaction != null && !msg.owner && !msg.system;
        const previous = index > 0 ? sortedMessages[index - 1] : null;
        const isGrouped = shouldGroupMessages(msg, previous, callCallers);
        const next = sortedMessages[index + 1] ?? null;
        const hasNextInGroup = !!next && shouldGroupMessages(next, msg, callCallers) && !shouldShowDateSeparator(next, msg);
        const showDateSeparator = shouldShowDateSeparator(msg, previous);
        // کانال: مثل تلگرام نام کانال روی پست‌ها نمی‌آید (عکس از لبه‌ی بالای حباب شروع می‌شود)
        const showSenderInfo = channel ? false : shouldShowSenderInfo(msg, previous);
        const isMine = isMessageFromCurrentUser(msg, effectiveCurrentUserId);
        const msgId = msg.id != null ? Number(msg.id) : null;
        const isSelected =
          selectionMode && msgId != null && !Number.isNaN(msgId) && selectedIdSet.has(msgId);
        return (
          <Fragment key={msg._clientSendId || msg._messageKey || msg.id || `msg-${index}`}>
            {showDateSeparator && <DateSeparator date={msg.created_at} />}
            {unreadAnchor && (msg.id ?? msg._messageKey) === unreadAnchor.key ? (
              <div
                className="tg-bar-in-up mb-0 mt-2 bg-white/80 py-1 text-center text-[13px] font-medium leading-[18px] text-slate-600"
                role="separator"
                data-unread-divider=""
              >
                <span>{unreadAnchor.count.toLocaleString("fa-IR")} پیام خوانده‌نشده</span>
              </div>
            ) : null}
            <MessageItem
              message={msg}
              viewerRemoteId={effectiveCurrentUserId}
              formerOwnerIds={formerOwnerIds}
              isMine={!!isMine}
              isGrouped={isGrouped}
              hasNextInGroup={hasNextInGroup}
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
              onReconnectSync={onReconnectSync}
              isHighlighted={highlightedMessageId != null && (msg.id == highlightedMessageId || msg._messageKey === highlightedMessageId)}
              isFresh={performance.now() - (arrivalRef.current.fresh.get(msg.id ?? msg._messageKey) ?? -1e9) < 3000}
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
              channel={channel}
            />
            {supportFeedbackHere && <SupportMessageFeedback message={msg} />}
            {supportFeedbackBadge && <SupportFeedbackBadge score={msg.satisfaction} />}
          </Fragment>
        );
      })}
      <div className="pointer-events-none h-px" aria-hidden="true" />
      {actionsMenuMsg && actionsMenuRect && (() => {
        const actionsMenuIsMine = isMessageFromCurrentUser(
          actionsMenuMsg,
          effectiveCurrentUserId
        );
        let menuItemCount = 1; // رونوشت (کپی متن)
        if (onQuoteMessage) menuItemCount += 1;
        if (onEnterSelectionMode && isMessageForwardable(actionsMenuMsg)) menuItemCount += 1;
        if (onForwardMessage && isMessageForwardable(actionsMenuMsg)) menuItemCount += 1;
        if (!actionsMenuIsMine && !channel) menuItemCount += 1;
        const channelMenuItems = channel?.menuItems?.(actionsMenuMsg) || [];
        menuItemCount += channelMenuItems.length;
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
        if (canDownloadAudio) menuItemCount += 2;
        const menuEstHeight = menuItemCount * ACTIONS_MENU_ITEM_HEIGHT + 8;
        const menuEstWidth = 220;
        const hasReactionBar = Boolean(canReactToActionsMenuMsg && actionsMenuMsg.id);
        const { menuStyle: menuPosition, barStyle: reactionBarStyle } = computeActionsStackLayout({
          anchorX: actionsMenu.anchorX,
          anchorY: actionsMenu.anchorY,
          bubbleRect: actionsMenuRect,
          menuW: actionsStackSize?.menuW || menuEstWidth,
          menuH: actionsStackSize?.menuH || menuEstHeight,
          barW: actionsStackSize?.barW || 248,
          barH: actionsStackSize?.barH || 52,
          hasBar: hasReactionBar,
        });

        return createPortal(
          <>
            <div data-hide-bottom-nav="" className={ACTIONS_MENU_SCRIM_CLASS} aria-hidden />
            <MessageSpotlight bubbleEl={actionsMenuBtnRef.current} />
            <div
              ref={actionsMenuPortalRef}
              className={classNames(
                "fixed z-[10001] flex min-w-[200px] flex-col animate-doctor-pop", POPUP_MENU,
                actionsMenuInputBlocked && "pointer-events-none"
              )}
              role="menu"
              onClickCapture={shieldGhostMenuActivation}
              onTouchEndCapture={shieldGhostMenuActivation}
              onPointerUpCapture={shieldGhostMenuActivation}
              style={{
                ...menuPosition,
                minWidth: "200px",
                zIndex: 10004,
              }}
            >
            {onQuoteMessage && (
              <button
                type="button"
                data-action="reply"
                className={classNames(MENU_ITEM, "order-1")}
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
                <SiteReplyIcon className="h-4 w-4" aria-hidden />
                <span>پاسخ</span>
              </button>
            )}
            {onEnterSelectionMode && isMessageForwardable(actionsMenuMsg) && (
              <button
                type="button"
                data-action="select"
                className={classNames(MENU_ITEM, "order-5")}
                role="menuitem"
                onClick={() => {
                  onEnterSelectionMode(actionsMenuMsg);
                  finishActionsMenuSelection();
                }}
              >
                <CheckCircleIcon className="h-4 w-4" aria-hidden />
                <span>انتخاب</span>
              </button>
            )}
            {onForwardMessage && isMessageForwardable(actionsMenuMsg) && (
              <button
                type="button"
                data-action="forward"
                className={classNames(MENU_ITEM, "order-4")}
                role="menuitem"
                onClick={() => {
                  onForwardMessage(actionsMenuMsg);
                  finishActionsMenuSelection();
                }}
              >
                <ForwardIcon className="h-4 w-4" aria-hidden />
                <span>هدایت</span>
              </button>
            )}
            <button
              type="button"
              data-action="copy"
                className={classNames(MENU_ITEM, "order-2")}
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
              <CopyIcon className="h-4 w-4" aria-hidden />
              <span>کپی</span>
            </button>
            {canDownloadAudio && (
              <button
                type="button"
                data-action="download"
                className={classNames(MENU_ITEM, "order-6")}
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
                <DownloadIcon className="h-4 w-4" aria-hidden />
                <span>
                  {downloadingAudioMessageId === (actionsMenuMsg.id ?? actionsMenuMsg._messageKey)
                    ? "در حال دانلود..."
                    : "دانلود"}
                </span>
              </button>
            )}
            {canDownloadAudio && (
              <button
                type="button"
                data-action="share"
                className={classNames(MENU_ITEM, "order-6")}
                role="menuitem"
                onClick={() => {
                  const audios = getDownloadableAudioAttachments(actionsMenuMsg);
                  finishActionsMenuSelection();
                  if (!audios.length) return;
                  // ضبط تماس صدای طرف مقابل را هم دارد: اول تأیید
                  const hasCallRecording = audios.some(
                    (att) => audioKindFromName(att.name || att.filename || att.url) === "safeCall"
                  );
                  if (hasCallRecording) setRecordingShareAudios(audios);
                  else shareMessageAudios(audios);
                }}
              >
                <ShareIcon className="h-4 w-4" aria-hidden />
                <span>اشتراک‌گذاری</span>
              </button>
            )}
            {channelMenuItems.map((item) => (
              <button
                key={item.key}
                type="button"
                data-action={item.key}
                className={classNames(
                  MENU_ITEM,
                  "order-6",
                  item.danger && "order-8 !text-red-600 hover:enabled:bg-red-50 [&_svg]:!text-red-600"
                )}
                role="menuitem"
                onClick={() => {
                  finishActionsMenuSelection();
                  item.onClick();
                }}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
            {canUse("messageReport") && !channel && !isMessageFromCurrentUser(actionsMenuMsg, effectiveCurrentUserId) && (
              <button
                type="button"
                data-action="report"
                className={classNames(MENU_ITEM, "order-7")}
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
                  className={MENU_ITEM}
                  role="menuitem"
                  onClick={() => {
                    setHealthRecordMoveItem(actionsMenuRecordItem);
                    finishActionsMenuSelection();
                  }}
                >
                  <FolderMoveIcon className="h-4 w-4" aria-hidden />
                  <span>جابه‌جا در پرونده</span>
                </button>
                <button
                  type="button"
                  data-action="health-record-remove"
                  className={MENU_ITEM}
                  role="menuitem"
                  onClick={() => {
                    handleHealthRecordRemove(actionsMenuRecordItem);
                    finishActionsMenuSelection();
                  }}
                >
                  <FolderRemoveIcon className="h-4 w-4" aria-hidden />
                  <span>در پرونده نباشد</span>
                </button>
              </>
            )}
            {onSetPinnedMessage && actionsMenuMsg.id && !actionsMenuMsg.system && !actionsMenuMsg.private ? (
              <button
                type="button"
                data-action="pin"
                className={classNames(MENU_ITEM, "order-3")}
                role="menuitem"
                onClick={() => {
                  const isPinned = Number(pinnedMessageId) === Number(actionsMenuMsg.id);
                  onSetPinnedMessage(isPinned ? null : actionsMenuMsg.id);
                  finishActionsMenuSelection();
                }}
              >
                <PinIcon className="h-4 w-4" aria-hidden />
                <span>
                  {Number(pinnedMessageId) === Number(actionsMenuMsg.id) ? "برداشتن سنجاق" : "سنجاق در گفت‌وگو"}
                </span>
              </button>
            ) : null}
            {betaQuickReplyEnabled &&
              canUse("quickReplies") &&
              ticket?.to_department?.id &&
              isMessageFromCurrentUser(actionsMenuMsg, effectiveCurrentUserId) &&
              String(actionsMenuMsg?.body ?? actionsMenuMsg?.content ?? "").trim() && (
              <button
                type="button"
                data-action="save-quick-reply"
                className={classNames(MENU_ITEM, "order-6")}
                role="menuitem"
                onClick={() => {
                  const content = String(actionsMenuMsg?.body ?? actionsMenuMsg?.content ?? "").trim();
                  finishActionsMenuSelection();
                  window.dispatchEvent(new CustomEvent("openAddQuickReplyModal", { detail: { content } }));
                }}
              >
                <BookmarkIcon className="h-4 w-4" aria-hidden />
                <span>ذخیره به‌عنوان پاسخ سریع</span>
              </button>
            )}
            {onEditMessage && isMessageEditable(actionsMenuMsg, isMessageFromCurrentUser(actionsMenuMsg, effectiveCurrentUserId), ticket) && (
              <button
                type="button"
                data-action="edit"
                className={classNames(MENU_ITEM, "order-3")}
                role="menuitem"
                onClick={() => {
                  onEditMessage(actionsMenuMsg);
                  finishActionsMenuSelection();
                }}
              >
                <EditIcon className="h-4 w-4" aria-hidden />
                <span>ویرایش</span>
              </button>
            )}
            {onDeleteMessage && isMessageDeletable(actionsMenuMsg, isMessageFromCurrentUser(actionsMenuMsg, effectiveCurrentUserId), ticket) && (
              <button
                type="button"
                data-action="delete"
                className={classNames(MENU_ITEM, "order-8 !text-red-600 hover:enabled:bg-red-50 [&_svg]:!text-red-600")}
                role="menuitem"
                onClick={() => {
                  onDeleteMessage(actionsMenuMsg);
                  finishActionsMenuSelection();
                }}
                disabled={deletingMessageId === actionsMenuMsg.id}
              >
                {deletingMessageId === actionsMenuMsg.id ? (
                  <Loading width={20} height={20} />
                ) : (
                  <TrashIcon className="h-4 w-4" aria-hidden />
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
                fixedStyle={reactionBarStyle}
                messageId={actionsMenuMsg.id}
                currentFeedback={channel ? actionsMenuMsg.reactions?.viewer_reaction ?? null : actionsMenuMsg.feedback_emoji}
                onSuccess={onFeedbackSuccess}
                onSelect={channel ? (key) => channel.onReact?.(actionsMenuMsg, key) : undefined}
                onClose={() => setActionsMenu({ message: null, rect: null })}
              />
            )}
          </>,
          document.body
        );
      })()}
      <Modal name="external-link"
        isOpen={externalLinkModalState.open}
        onClose={closeExternalLinkModal}
        title={(
          <div className="flex items-center gap-2.5" dir="rtl">
            <span
              className="inline-flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-600"
              aria-hidden
            >
              <WarningIcon className="h-[18px] w-[18px]" />
            </span>
            <span className="m-0 text-base font-bold text-slate-900">
              شما در حال خروج از پذیرش ۲۴ هستید.
            </span>
          </div>
        )}
      >
        <div className="flex flex-col gap-3 text-start" dir="rtl">
          <p className="m-0 text-sm leading-[1.75] text-slate-600">
            لطفا مطمئن شوید که این دامنه را می شناسید.
          </p>
          <p
            className="m-0 break-all rounded-xl bg-slate-100 px-2.5 py-2 text-[13px] font-bold text-slate-700"
            dir="ltr"
          >
            {externalLinkModalState.domain}
          </p>
          <div className="mt-1 flex justify-end gap-2">
            <Button type="button" variant="primary" className="min-w-[120px]" onClick={handleConfirmExternalLink}>
              مطمئنم
            </Button>
            <Button type="button" variant="secondary" className="min-w-[120px]" onClick={closeExternalLinkModal}>
              منصرف شدم
            </Button>
          </div>
        </div>
      </Modal>
      <RecordingShareConfirm
        opened={!!recordingShareAudios}
        onCancel={() => setRecordingShareAudios(null)}
        onConfirm={() => {
          const audios = recordingShareAudios;
          setRecordingShareAudios(null);
          shareMessageAudios(audios);
        }}
      />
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
        grouped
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
            subtitle="محرمانه برای تیم پشتیبانی"
            onClose={closeReportModal}
          />
        }
        footer={
          <ViolationModalActions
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
        <div className="flex flex-col gap-3">
          {reportModalState.message && (
            <SettingsSection title="متن پیام">
              <p className="mx-[18px] mb-2.5 mt-1 line-clamp-2 text-[14px] leading-6 text-[#222]">
                {(reportModalState.message.body || reportModalState.message.content || "")
                  .toString()
                  .slice(0, 220) || "بدون متن"}
                {((reportModalState.message.body || reportModalState.message.content || "")
                  .length || 0) > 220 && "…"}
              </p>
            </SettingsSection>
          )}
          <ViolationReasonList
            value={reportModalState.reason}
            onChange={handleChangeReportReason}
            disabled={reportModalState.submitting}
            label="دلیل"
          />
          {canAlsoBlockInReportModal && (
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
          )}
        </div>
      </AppSheetModal>
    </div>
  );
});

export default MessageList;
