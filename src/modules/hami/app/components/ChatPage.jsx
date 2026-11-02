import { useParams, useNavigate, useSearchParams } from "../router";
import "./ChatSettingsPage.css";
import ChatTipBanner from "./ChatTipBanner";
import ExternalReferralReportModal from "./ExternalReferralReportModal";
import { getExternalReferralStatus } from "../api/externalReferral";
import { betaCompactTopEnabled } from "../utils/betaCompactTop";
import ChatInfoCoachMarks from "./ChatInfoCoachMarks";
import WhatsNewTips from "./WhatsNewTips";
import { LEGACY_CHAT_INFO_KEY } from "../onboarding/tips";
import { betaWhatsNewEnabled } from "../utils/betaWhatsNew";
import { useChatInfo, openChatInfoSheet } from "../utils/chatInfoStore";
import { useRef, useCallback, useEffect, useLayoutEffect, useState, useMemo } from "react";
import { CACHE_KEYS, getCacheSync, setCache } from "../utils/appDataCache";
import { getApiUrl } from "../api/client";
import { uploadFilesToS3, buildFilesForUpload } from "../api/attachments";
import { playNewMessageBeep } from "../utils/playNewMessageBeep";
import { publishLocalTicketListPatch } from "../utils/ticketListUpdate";
import toast from "react-hot-toast";
import classNames from "@/common/utils/classNames";
import Modal from "@/common/components/atom/modal";
import Button from "@/common/components/atom/button";
import { copyMessageTextsToClipboard } from "../utils/copyMessageText";
import { ExternalPushPreviewAnchor } from "./GlobalExternalAlerts";
import ForwardDestinationSheet from "./ForwardDestinationSheet";
import { releaseOutboundSend } from "../utils/pendingOutboundImageCache";
import { loadTicketsSidebarCacheFromStorage } from "../utils/ticketsSidebarLocalCache";
import {
  cancelPendingSend,
  getPendingVoiceJobsForTicket,
  retryPendingSend,
  subscribePendingSends,
} from "../utils/pendingSendQueue";
import { toUserMessage } from "../utils/userMessage";

function hasSeenLegacyChatInfoTip() {
  try {
    return !!localStorage.getItem(LEGACY_CHAT_INFO_KEY);
  } catch {
    return false;
  }
}

function simpleHash(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash = hash & hash;
  }
  return Math.abs(hash).toString(36);
}

function resolveAttachmentHttpUrl(attachment) {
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

function getMessageKey(message) {
  if (message.id && !message.isOptimistic) {
    return `real-${message.id}`;
  }
  const contentHash = message.contentHash || simpleHash(message.body || "");
  const timestamp = message.created_at || message.createdAt;
  const userId = message.user?.remote_id || message.user?.id || "unknown";
  return `optimistic-${contentHash}-${timestamp}-${userId}`;
}

function isSameSender(a, b) {
  const idA = a?.user?.remote_id ?? a?.sender_remote_id ?? a?.user?.id;
  const idB = b?.user?.remote_id ?? b?.sender_remote_id ?? b?.user?.id;
  if (idA == null || idB == null) return false;
  return Number(idA) === Number(idB);
}

function isMessageFromCurrentUser(msg, currentUserRemoteId) {
  if (!msg || msg.system) return false;
  if (msg.is_current_user_owner === true) return true;
  if (currentUserRemoteId == null) return false;
  const senderId = msg.sender_remote_id ?? msg.user?.remote_id ?? msg.user?.id;
  if (senderId == null) return false;
  return Number(senderId) === Number(currentUserRemoteId);
}

function isMessageEditableForShortcut(message, currentUserRemoteId, ticket) {
  if (!message || message.system) return false;
  if (ticket?.is_current_user_admin) return true;
  if (!isMessageFromCurrentUser(message, currentUserRemoteId)) return false;
  const isOptimistic = message.isOptimistic === true || (message._messageKey && !message.id);
  if (isOptimistic) return true;
  if (!message.editable_until) return false;
  const editableUntil = new Date(message.editable_until);
  return new Date() < editableUntil;
}

/** نرمال‌سازی متن برای مقایسه (backend ممکن است trim/sanitize کند) */
function normalizeBody(s) {
  return (s ?? "").trim().replace(/\s+/g, " ");
}

function normalizeAttachmentName(raw) {
  if (!raw) return "";
  const parts = String(raw).split("/");
  let name = parts[parts.length - 1].toLowerCase();
  // الگوی backend: attachments/<timestamp>-sanitizedFilename.ext
  const dashIndex = name.indexOf("-");
  if (dashIndex > 0) {
    const prefix = name.slice(0, dashIndex);
    if (/^\d{6,}$/.test(prefix)) {
      name = name.slice(dashIndex + 1);
    }
  }
  // الگوی frontend/backend برای فایل‌های صوتی و برخی فایل‌ها:
  // voice-message-<timestamp>.webm → voice-message.webm
  const suffixMatch = name.match(/^(.*?)-\d+(\.[a-z0-9]+)$/i);
  if (suffixMatch) {
    name = `${suffixMatch[1]}${suffixMatch[2]}`;
  }
  // نرمال‌سازی بیشتر: حذف تفاوت فاصله/زیرخط/خط تیره و کاراکترهای اضافی
  const dotIndex = name.lastIndexOf(".");
  if (dotIndex > 0) {
    const base = name.slice(0, dotIndex).replace(/[^a-z0-9]+/g, "");
    const ext = name.slice(dotIndex);
    name = `${base}${ext}`;
  } else {
    name = name.replace(/[^a-z0-9]+/g, "");
  }
  return name;
}

function getAttachmentPairs(msg) {
  return (msg?.attachments || []).map((att) => ({
    name: normalizeAttachmentName(att.name || att.filename || ""),
    size: att.size || 0,
  }));
}

function attachmentNamesMatch(nameA, nameB) {
  if (!nameA || !nameB) return true;
  return nameA === nameB || nameB.endsWith(nameA) || nameA.endsWith(nameB);
}

function attachmentSizesCompatible(sizeA, sizeB) {
  if (!sizeA || !sizeB) return true;
  const ratio = sizeA / sizeB;
  // فشرده‌سازی تصویر قبل از آپلود می‌تواند اندازه را زیاد عوض کند؛
  // اما دو عکس متفاوت با نام نرمال‌شده یکسان (مثلاً image.jpg) معمولاً اختلاف بیشتری دارند.
  return ratio >= 0.15 && ratio <= 6;
}

function attachmentsRoughlyMatch(a, b) {
  const attsA = a?.attachments || [];
  const attsB = b?.attachments || [];
  if (!attsA.length && !attsB.length) return true;
  if (attsA.length !== attsB.length) return false;

  const pairsA = getAttachmentPairs(a);
  const pairsB = getAttachmentPairs(b);
  const usedB = new Set();

  return pairsA.every((pairA) => {
    const idx = pairsB.findIndex((pairB, i) => {
      if (usedB.has(i)) return false;
      if (!attachmentNamesMatch(pairA.name, pairB.name)) return false;
      return attachmentSizesCompatible(pairA.size, pairB.size);
    });
    if (idx < 0) return false;
    usedB.add(idx);
    return true;
  });
}

function bodyMatches(a, b) {
  const bodyA = normalizeBody(a?.body ?? a?.content);
  const bodyB = normalizeBody(b?.body ?? b?.content);
  if (bodyA && bodyB) return bodyA === bodyB;
  if (!bodyA && !bodyB) {
    const tA = new Date(a?.created_at ?? a?.createdAt ?? 0).getTime();
    const tB = new Date(b?.created_at ?? b?.createdAt ?? 0).getTime();
    if (!Number.isFinite(tA) || !Number.isFinite(tB)) return false;
    const closeInTime = Math.abs(tA - tB) < 120000;
    if (!closeInTime) return false;
    return attachmentsRoughlyMatch(a, b);
  }
  return false;
}

function stagedIdentity(message) {
  return message?._clientSendId || message?._pendingSendId || message?._messageKey || null;
}

function revokeStagedBlobUrls(message) {
  if (!Array.isArray(message?.attachments)) return;
  message.attachments.forEach((att) => {
    if (typeof att?.url === "string" && att.url.startsWith("blob:")) {
      try {
        URL.revokeObjectURL(att.url);
      } catch {
        // ignore
      }
    }
  });
}

function isSameStagedMessage(a, b) {
  if (!a || !b) return false;
  const idA = stagedIdentity(a);
  const idB = stagedIdentity(b);
  if (idA && idB) return idA === idB;
  return a._messageKey && b._messageKey && a._messageKey === b._messageKey;
}

function findStagedIndex(list, keyOrId) {
  if (!Array.isArray(list) || !list.length) return -1;
  if (keyOrId) {
    const byId = list.findIndex(
      (m) =>
        m._messageKey === keyOrId ||
        m._clientSendId === keyOrId ||
        m._pendingSendId === keyOrId
    );
    if (byId >= 0) return byId;
  }
  for (let i = list.length - 1; i >= 0; i -= 1) {
    if (list[i]?.status === "sending") return i;
  }
  return list.length - 1;
}

function buildStagedFromPendingVoiceJob(job, currentUserRemoteId) {
  if (!job?.id) return null;
  const voiceBlob = job.voiceBlob;
  const blobUrl = voiceBlob ? URL.createObjectURL(voiceBlob) : null;
  const attName = voiceFileName(job.voiceMimeType || voiceBlob?.type, job.createdAt || Date.now());
  const attSize = voiceBlob?.size || job.voiceSize || 0;
  const attachmentSig = `${attName}:${attSize}`;
  const contentHash = simpleHash(`${job.content || ""}\0${attachmentSig}`);
  const created_at = new Date(job.createdAt || Date.now()).toISOString();
  return {
    isOptimistic: true,
    status: job.status === "failed" ? "failed" : "sending",
    body: job.content || "",
    created_at,
    contentHash,
    user: {
      remote_id: job.senderRemoteId ?? currentUserRemoteId ?? null,
      full_name: "کاربر",
    },
    is_current_user_owner: true,
    attachments: blobUrl
      ? [
          {
            id: `temp-${job.id}`,
            name: attName,
            url: blobUrl,
            size: attSize,
          },
        ]
      : [],
    system: null,
    quoted_message: job.quoted_content
      ? { id: job.quoted_message_id || null, body: job.quoted_content }
      : null,
    _retryData: { _pendingSendId: job.id, _clientSendId: job.id },
    _uploadProgress: typeof job.progress === "number" ? job.progress : 0,
    _clientSendId: job.id,
    _pendingSendId: job.id,
    _errorMessage: job.errorMessage || null,
  };
}

function isStagedMatch(realMsg, stagedMsg) {
  if (!isSameSender(realMsg, stagedMsg)) return false;

  const tReal = new Date(realMsg?.created_at ?? realMsg?.createdAt ?? 0).getTime();
  const tStaged = new Date(stagedMsg?.created_at ?? stagedMsg?.createdAt ?? 0).getTime();
  // پیام real نباید قدیمی‌تر از ارسال خوش‌بینانه باشد؛
  // در غیر این صورت پیام تصویری قبلی (بدون متن) با ارسال جدید اشتباه گرفته می‌شود.
  if (!Number.isFinite(tReal) || !Number.isFinite(tStaged) || tReal < tStaged - 10000) {
    return false;
  }

  return bodyMatches(realMsg, stagedMsg);
}

import { useDoctorProfile } from "../context/DoctorProfileContext";
import { useCurrentUser } from "../context/CurrentUserContext";
import { buildStarterMessageContent } from "../utils/starterMessage";
import { useTicket, isPartialTicketCache } from "../hooks/useTicket";
import { useOnlineStatus } from "../hooks/useOnlineStatus";
import { useBrowserBackToClose } from "../hooks/useBrowserBackToClose";
import { useDrmLiveLayer } from "../hooks/useDrmLiveLayer";
import MessagesSkeleton from "./MessagesSkeleton";
import ChatHeader from "./ChatHeader";
import GlobalAudioPlayerBar from "./GlobalAudioPlayerBar";
import ChatBlockBanner from "./ChatBlockBanner";
import OwnerTrustReviewBanner from "./OwnerTrustReviewBanner";
import OwnerRestrictionBanner, { OwnerTrustRestrictedNotice } from "./OwnerRestrictionBanner";
import GlassLoadIndicator from "./GlassLoadIndicator";
import MessageList, { isMessageDeletable, isMessageForwardable } from "./MessageList";
import SmartIntakeTypingIndicator from "./SmartIntakeTypingIndicator";
import { getTicketIntakeSession } from "../api/smartIntake";
import { getAutoReplySettings, updateClinicalCopilotEnabled } from "../api/autoReply";
import ErrorState from "./ErrorState";
import TicketDataTags from "./TicketDataTags";
import { clearChatScroll, findTopVisibleMessage, readChatScroll, saveChatScroll } from "../utils/chatScrollMemory";
import { getAttachmentFileType } from "../utils/attachmentDownload";
import ReplyForm from "./ReplyForm";
import { scrollWhenKeyboardSettles, scheduleComposeFocus, isIOSDevice } from "../utils/keyboardViewport";
import { NativeChatsSkeleton } from "../../components/nativeChatsSkeleton";
import ImageGallery from "./ImageGallery";
import VideoModal from "./VideoModal";
import { isNotificationSupported, enablePushNotifications, showBrowserNotification } from "../notifications/browserNotifications";
import {
  buildSenderTitleFromMessage,
  getMessagePreviewFromMessage,
} from "../utils/pushNotificationContent";
import { clearTicketPushNotifications } from "../utils/showMergedBrowserNotification";
import { updateNotificationSettings } from "../api/notificationSettings";
import {
  invalidateSmsOffBannerEligibility,
  resolveSmsOffBannerEligibility,
} from "../utils/smsOffBannerEligibility";
import { getPazireshAvatarUrl, withPazireshAvatarThumbParam } from "../utils/pazireshAvatarUrl";
import { APP_BASE_TITLE, formatChatPageTitle, setDocumentTitle } from "../utils/pageTitle";
import { getEasybookPaymentStatus } from "../utils/easybookPayment";
import { EasybookPaidInfoModal } from "./EasybookPaidIndicator";
import ChatPageComposeIndicators from "./ChatPageComposeIndicators";
import QuickChatInfoModal, { isQuickChatAssigneeViewer, QuickChatGuestInfoModal } from "./QuickChatInfoModal";
import { MarhamGuestInfoModal, MarhamInfoModal } from "./MarhamInfoModal";
import NotificationPermissionGuideModal from "./NotificationPermissionGuideModal";
import { isMarhamTicket, isQuickChatTicket, isTicketAssigneeViewer } from "../utils/ticketType";
import { voiceFileName } from "../utils/voiceFileName";
import { setTicketPinnedMessage } from "../api/pinnedMessage";
import OvWelcomeCard from "./OvWelcomeCard";
import OvPayCard, { OV_AWAITING_PAYMENT_STATUS } from "./OvPayCard";
import TransferSuggestionCard from "./TransferSuggestionCard";
import "./ChatPageIndicators.css";
import "./ChatPage.css";
import CloseIcon from "@/common/components/icons/close";
import CopyIcon from "@/common/components/icons/copy";
import SiteReplyIcon from "@/common/components/icons/reply";
import TrashIcon from "@/common/components/icons/trash";
import BellIcon from "@/common/components/icons/bell";
import CommentIcon from "@/common/components/icons/comment";
import ClockIcon from "../icons/ClockIcon";
import LockIcon from "../icons/LockIcon";
import ForwardIcon from "../icons/ForwardIcon";
import { EmojiText } from "./AppleEmoji";

// react-hot-toast replacements for the old Mantine notification helpers
function showErrorToast(message) {
  if (!message) return;
  toast.error(typeof message === "string" ? toUserMessage(message) : message, { duration: 3500 });
}
function showSuccessToast(message) {
  if (!message) return;
  toast.success(typeof message === "string" ? toUserMessage(message, "انجام شد.") : message, { duration: 2500 });
}
function showWarningToast(message) {
  if (!message) return;
  toast(typeof message === "string" ? toUserMessage(message) : message, { duration: 3500 });
}

const REOPEN_BTN =
  "mt-1 inline-flex h-10 cursor-pointer items-center justify-center rounded-xl border-0 bg-primary px-4 text-sm font-medium text-white transition [font-family:inherit] enabled:active:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-70";
const REOPEN_BTN_SECONDARY =
  "!border !border-solid border-slate-200 !bg-white !text-slate-600";
const APPROVE_BTN =
  "inline-flex h-10 cursor-pointer items-center justify-center rounded-xl border-0 bg-green-600 px-4 text-sm font-medium text-white transition enabled:active:bg-green-700 disabled:cursor-not-allowed disabled:opacity-70";
const APPROVE_BTN_SECONDARY =
  "!border !border-solid !border-slate-200 !bg-white !text-slate-600 enabled:active:!bg-slate-100";
const BANNER_SLOT = "mx-2 mt-1 box-border w-[calc(100%_-_16px)] rounded-2xl shadow-[0_1px_4px_rgba(0,0,0,0.14)]";
const ICON_BTN =
  "inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent transition active:bg-black/[0.06]";
const NOTIF_BANNER = classNames(
  "chat-page__notifications-banner flex min-h-12 shrink-0 items-center gap-2 border-0 bg-white py-1.5 pe-1.5 ps-4",
  BANNER_SLOT
);
const NOTIF_ICON =
  "hidden";
const NOTIF_TEXT =
  "m-0 min-w-0 flex-1 text-[13px] leading-[18px] text-slate-700";
const NOTIF_BTN =
  "chat-page__notifications-banner-btn inline-flex h-8 shrink-0 cursor-pointer items-center justify-center whitespace-nowrap rounded-lg border-0 bg-transparent px-2 text-[14px] font-semibold text-primary transition enabled:active:bg-primary/10 disabled:cursor-wait disabled:opacity-70";
const NOTIF_CLOSE = classNames(ICON_BTN, "text-slate-500 hover:text-slate-900 [&_svg]:pointer-events-none [&_svg]:block");
const CARD_BAR =
  "rounded-2xl border border-slate-200 bg-white";
function SelectAllIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2.5 12.5l4 4 8-9M10.5 15.5l1 1 10-11" />
    </svg>
  );
}

// Telegram selection mode: white floating pills like the chat header
const SEL_PILL_ROUND =
  "relative flex size-[46px] shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-white text-slate-900 shadow-[0_1px_3px_rgba(0,0,0,0.12)] active:bg-slate-100";
const SEL_PILL_ICON_BTN =
  "flex size-[42px] cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-slate-900 active:bg-black/[0.06] disabled:cursor-not-allowed disabled:opacity-40 [&_svg]:h-[22px] [&_svg]:w-[22px]";
const SEL_BAR_PILL =
  "flex h-[46px] min-w-0 flex-1 cursor-pointer items-center justify-center gap-2.5 rounded-full border-0 bg-white text-[15px] font-medium text-slate-600 shadow-[0_1px_3px_rgba(0,0,0,0.12)] active:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45 [&_svg]:h-[22px] [&_svg]:w-[22px] [&_svg]:text-slate-500";
const PINNED_BAR =
  "chat-page__pinned-bar mx-2 mt-1 flex min-h-12 items-center gap-1 rounded-2xl bg-white py-1 pe-1.5 ps-2.5 shadow-[0_1px_4px_rgba(0,0,0,0.14)] [direction:rtl]";
const PINNED_MAIN =
  "flex min-w-0 flex-1 cursor-pointer items-stretch gap-2 border-0 bg-transparent px-1.5 py-0.5 text-start [font:inherit]";
const PINNED_CLOSE =
  "flex size-9 flex-none cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-slate-400 active:bg-black/[0.06] [&_svg]:!size-5";

function CannotReopenSection({ ticket, ticketId, onReopenSuccess }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [reason, setReason] = useState("");
  const [showReasonInput, setShowReasonInput] = useState(false);
  const hasAssignee = ticket?.assignee?.remote_id != null;
  const reopenRequested = ticket?.reopen_request_pending === true;
  const access = ticket?.closed_chat_access;
  const allowReopen =
    access?.allow_reopen_request === true &&
    ticket?.reopen_permanently_denied !== true &&
    access?.mode !== "EXPIRED" &&
    access?.mode !== "LOCKED" &&
    access?.mode !== "READ_ONLY";
  const requireReason = access?.require_reopen_reason === true;

  const submitReopen = async (reasonText) => {
    if (!ticketId || !hasAssignee) return;
    setLoading(true);
    setError(null);
    try {
      const body =
        reasonText != null && String(reasonText).trim()
          ? JSON.stringify({ reason: String(reasonText).trim() })
          : undefined;
      const res = await fetch(getApiUrl(`/tickets/${ticketId}/reopen-request`), {
        method: "POST",
        credentials: "include",
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body,
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && (data.status === "SUCCESS" || data.status === "OK")) {
        setShowReasonInput(false);
        setReason("");
        onReopenSuccess?.();
      } else {
        setError(toUserMessage(data?.message, "خطا در ارسال درخواست."));
      }
    } catch {
      setError("خطا در ارتباط با سرور.");
    } finally {
      setLoading(false);
    }
  };

  const handleRequestReopen = async () => {
    if (requireReason) {
      setShowReasonInput(true);
      return;
    }
    await submitReopen(null);
  };

  const handleSubmitReason = async () => {
    if (reason.trim().length < 10) {
      setError("لطفا دلیل را حداقل با ۱۰ کاراکتر وارد کنید.");
      return;
    }
    await submitReopen(reason);
  };

  const blockedTitle =
    access?.mode === "EXPIRED"
      ? "مهلت بازگشایی به پایان رسیده"
      : access?.mode === "LOCKED"
        ? "درخواست بازگشایی رد شده است"
        : access?.mode === "READ_ONLY"
          ? "این گفت‌وگو بسته شده است"
          : hasAssignee
            ? "این گفت‌وگو بسته شده است"
            : "گفت‌وگوی قدیمی";

  const blockedText =
    access?.mode === "EXPIRED"
      ? "این گفت‌وگو قدیمی است و امکان بازگشایی ندارد. لطفا درخواست جدیدی ثبت کنید."
      : access?.mode === "LOCKED"
        ? "درخواست بازگشایی قبلاً رد شده و امکان ارسال مجدد وجود ندارد."
        : access?.mode === "READ_ONLY"
          ? "امکان ارسال پیام یا درخواست بازگشایی برای این گفت‌وگو وجود ندارد."
          : reopenRequested
            ? "پس از تایید ایشان، می‌توانید پیام جدید ارسال کنید."
            : hasAssignee
              ? "امکان ارسال پیام جدید برای شما وجود ندارد. می‌توانید درخواست باز کردن گفت‌وگو را ارسال کنید تا در صورت تایید، گفت‌وگو باز شود."
              : "این گفت‌وگو قدیمی است و امکان بازگشایی ندارد.";

  const stateKind = reopenRequested ? "pending" : hasAssignee && allowReopen ? "closed" : "legacy";
  const stateClass = `chat-page__cannot-reopen--${stateKind}`;

  return (
    <div
      className={classNames(
        "chat-page__cannot-reopen flex w-full items-start gap-3 rounded-2xl border border-slate-200 bg-white px-3.5 py-3 text-start",
        stateClass
      )}
    >
      <div
        className={classNames(
          "inline-flex size-10 shrink-0 items-center justify-center rounded-xl [&_svg]:h-6 [&_svg]:w-6",
          stateKind === "pending" ? "bg-primary/10 text-primary" : stateKind === "legacy" ? "bg-slate-100 text-slate-500" : "bg-amber-50 text-amber-600"
        )}
        aria-hidden="true"
      >
        {reopenRequested ? (
          <ClockIcon />
        ) : (
          <LockIcon />
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col items-start gap-1.5">
        <p className="m-0 text-sm font-semibold leading-[1.4] text-slate-800">
          {reopenRequested ? "درخواست بازگشایی ارسال شد" : blockedTitle}
        </p>
        <p className="m-0 text-[13px] leading-[1.65] text-slate-500">
          {reopenRequested
            ? "پس از تایید ایشان، می‌توانید پیام جدید ارسال کنید."
            : blockedText}
        </p>
        {hasAssignee && !reopenRequested && allowReopen && !showReasonInput && (
          <button
            type="button"
            className={classNames("chat-page__request-reopen-btn", REOPEN_BTN)}
            onClick={handleRequestReopen}
            disabled={loading}
          >
            {loading ? "در حال ارسال..." : "درخواست باز کردن گفت‌وگو"}
          </button>
        )}
        {showReasonInput && (
          <div className="mt-1 flex w-full flex-col gap-2">
            <textarea
              className="min-h-[72px] w-full resize-y rounded-xl border border-slate-200 px-3 py-2.5 text-sm [font-family:inherit] focus:border-primary focus:outline-none"
              rows={3}
              placeholder="دلیل درخواست بازگشایی را بنویسید..."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={classNames("chat-page__request-reopen-btn", REOPEN_BTN)}
                onClick={handleSubmitReason}
                disabled={loading}
              >
                {loading ? "در حال ارسال..." : "ارسال درخواست"}
              </button>
              <button
                type="button"
                className={classNames("chat-page__request-reopen-btn", REOPEN_BTN, REOPEN_BTN_SECONDARY)}
                onClick={() => {
                  setShowReasonInput(false);
                  setError(null);
                }}
                disabled={loading}
              >
                انصراف
              </button>
            </div>
          </div>
        )}
        {error && <p className="m-0 text-xs text-red-600">{error}</p>}
      </div>
    </div>
  );
}

function ApproveReopenSection({ ticket, ticketId, onApproveSuccess }) {
  const [loading, setLoading] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [error, setError] = useState(null);
  const reason = ticket?.reopen_request_reason;

  const handleApprove = async () => {
    if (!ticketId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(getApiUrl(`/tickets/${ticketId}/approve-reopen`), {
        method: "POST",
        credentials: "include",
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && (data.status === "SUCCESS" || data.status === "OK")) {
        onApproveSuccess?.();
      } else {
        setError(toUserMessage(data?.message, "خطا در تایید بازگشایی."));
      }
    } catch {
      setError("خطا در ارتباط با سرور.");
    } finally {
      setLoading(false);
    }
  };

  const handleReject = async () => {
    if (!ticketId) return;
    setRejecting(true);
    setError(null);
    try {
      const res = await fetch(getApiUrl(`/tickets/${ticketId}/reject-reopen`), {
        method: "POST",
        credentials: "include",
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && (data.status === "SUCCESS" || data.status === "OK")) {
        onApproveSuccess?.();
      } else {
        setError(toUserMessage(data?.message, "خطا در رد درخواست."));
      }
    } catch {
      setError("خطا در ارتباط با سرور.");
    } finally {
      setRejecting(false);
    }
  };

  return (
    <div className="chat-page__approve-reopen flex w-full flex-col items-center gap-2.5 rounded-2xl border border-slate-200 bg-white px-3.5 py-3 text-center">
      <p className="m-0 text-[13px] text-slate-800">آغاز کننده گفت‌وگو می‌خواهد برای شما پیامی بفرستد.</p>
      {reason && (
        <p className="m-0 mb-2 rounded-xl bg-slate-50 px-3 py-2.5 text-[13px] leading-normal text-slate-800">
          <strong>دلیل:</strong> {reason}
        </p>
      )}
      <div className="flex flex-wrap justify-center gap-2.5">
        <button
          type="button"
          className={classNames("chat-page__approve-reopen-btn", APPROVE_BTN)}
          onClick={handleApprove}
          disabled={loading || rejecting}
        >
          {loading ? "در حال تایید..." : "اجازه می‌دهم"}
        </button>
        <button
          type="button"
          className={classNames("chat-page__approve-reopen-btn chat-page__approve-reopen-btn--secondary", APPROVE_BTN, APPROVE_BTN_SECONDARY)}
          onClick={handleReject}
          disabled={loading || rejecting}
        >
          {rejecting ? "در حال رد..." : "نه نیازی نیست"}
        </button>
      </div>
      {error && <p className="m-0 text-xs text-red-600">{error}</p>}
    </div>
  );
}

const IMAGE_EXTENSIONS = ["jpg", "jpeg", "png", "gif", "bmp", "webp"];
const VIDEO_EXTENSIONS = ["mp4", "webm", "mov", "m4v", "ogv", "avi", "mkv"];

function isImageAttachment(att) {
  if (!att?.name) return false;
  let filename = att.name;
  if (att.name.startsWith("http")) {
    try {
      const url = new URL(att.name);
      filename = url.pathname.split("/").pop() || "";
    } catch (e) {}
  }
  const ext = (filename.split(".").pop() || "").toLowerCase();
  return IMAGE_EXTENSIONS.includes(ext);
}

function isVideoAttachment(att) {
  if (!att) return false;
  const mime = (att.mimetype || "").toLowerCase();
  if (mime.startsWith("audio/")) return false;
  if (mime.startsWith("video/")) return true;
  let filename = att.name || att.filename || "";
  if (filename.startsWith("http")) {
    try {
      const url = new URL(filename);
      filename = url.pathname.split("/").pop() || "";
    } catch (e) {}
  }
  const ext = (filename.split(".").pop() || "").toLowerCase();
  if (ext === "webm") return false;
  return VIDEO_EXTENSIONS.includes(ext);
}

/** تعداد پیام‌هایی که در باز شدن چت رندر می‌شوند؛ بقیه با اسکرول به بالا اضافه می‌شوند */
const MESSAGES_RENDER_CHUNK = 60;
/** How long a chat whose copy on the device is behind waits for the server before showing that copy. */
const OPEN_HOLD_MS = 1200;

const extRefKey = (assigneeId) => CACHE_KEYS.ticketData(`ext-ref:${assigneeId}`);
const intakeKey = (ticketId) => CACHE_KEYS.ticketData(`intake:${ticketId}`);
const SMS_BANNER_ELIGIBLE_KEY = "hami_sms_banner_eligible";

function rememberSmsBannerEligible(eligible) {
  try {
    localStorage.setItem(SMS_BANNER_ELIGIBLE_KEY, eligible ? "1" : "0");
  } catch {
    // ignore
  }
}

/** Last answers kept on the device: what they decide is in the first frame, the server corrects it after. */
function readDeviceAnswer(key) {
  return getCacheSync(key, { allowStale: true })?.data;
}

/** The chat's row in the saved list, read before this chat is marked read. */
function readListRow(ticketId) {
  if (ticketId == null) return null;
  const rows = loadTicketsSidebarCacheFromStorage({ allowStale: true })?.tickets;
  return rows?.find((t) => Number(t.id) === Number(ticketId)) ?? null;
}

function newestMessageTime(list) {
  for (let i = (list?.length ?? 0) - 1; i >= 0; i -= 1) {
    const t = new Date(list[i]?.created_at ?? list[i]?.createdAt ?? 0).getTime();
    if (t) return t;
  }
  return 0;
}

/** The row agrees with what is on the device: nothing newer is waiting on the server. */
function listRowMatches(row, ticket, list) {
  if (!row) return false;
  const rowLast = new Date(row.last_message_created_at ?? 0).getTime();
  if (rowLast) return newestMessageTime(list) >= rowLast;
  return !isPartialTicketCache(ticket) && !(Number(row.unread_count) > 0);
}

/** Where «unread» starts: the server's count when there is one (read_at on the device can be old). */
function findFirstUnreadIndex(all, currentUserRemoteId, serverUnread) {
  let firstIdx = -1;
  let counted = 0;
  for (let i = all.length - 1; i >= 0; i -= 1) {
    const m = all[i];
    if (isMessageFromCurrentUser(m, currentUserRemoteId)) break;
    if (serverUnread == null) {
      if (!m.system && !m.read_at) firstIdx = i;
    } else if (!m.system) {
      if (counted >= serverUnread) break;
      counted += 1;
      firstIdx = i;
    }
  }
  return firstIdx;
}

export default function ChatPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const online = useOnlineStatus();
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    ticket,
    loading,
    ticketSettled,
    error,
    messages,
    hasOlder,
    loadingOlder,
    loadOlderMessages,
    refetchTicket,
    setPinnedMessageLocal,
    blockStatus,
    refreshBlockStatus,
  } = useTicket(id);

  // کادر تازه (beta): سنجاق یک پیام بالای گفت‌وگو — هر دو طرف
  const viewerIsParticipant =
    ticket?.viewer_remote_id != null &&
    (Number(ticket?.owner?.remote_id) === Number(ticket.viewer_remote_id) ||
      Number(ticket?.assignee?.remote_id) === Number(ticket.viewer_remote_id));
  const handleSetPinnedMessage = async (messageId) => {
    try {
      const pinned = await setTicketPinnedMessage(ticket?.id ?? id, messageId);
      setPinnedMessageLocal(pinned);
      showSuccessToast(messageId == null ? "سنجاق برداشته شد." : "پیام بالای گفت‌وگو سنجاق شد.");
    } catch (err) {
      showErrorToast(toUserMessage(err?.message, "سنجاق پیام انجام نشد."));
    }
  };
  const tipText = useMemo(() => {
    if (ticket?.tip && typeof ticket.tip === "string" && ticket.tip.trim()) {
      return ticket.tip.trim();
    }
    return "";
  }, [ticket?.tip]);

  // کارت خوش‌آمد پایلوت (tip_card، طرح v3) — جایگزین متن ساده‌ی بالا، فقط وقتی پاکتش معتبر است.
  // اعتبارسنجی عمیق‌تر (طول فیلدها، الگوها) سمت سرور انجام شده؛ اینجا فقط پاکت را چک می‌کنیم.
  const tipCard = useMemo(() => {
    const raw = ticket?.tip_card;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    if (raw.version !== 1 || raw.type !== "ov_welcome") return null;
    return raw;
  }, [ticket?.tip_card]);

  const tipStorageKey = useMemo(() => {
    const basis = tipCard ? JSON.stringify(tipCard) : tipText;
    if (!basis) return null;
    const hash = simpleHash(basis);
    return id ? `hami_tip_dismissed_${id}_${hash}` : `hami_tip_dismissed_${hash}`;
  }, [id, tipCard, tipText]);

  const [dismissedTipKeys, setDismissedTipKeys] = useState(() => new Set());

  const shouldShowTipBanner = useMemo(() => {
    if ((!tipText && !tipCard) || !tipStorageKey) return false;
    if (dismissedTipKeys.has(tipStorageKey)) return false;
    try {
      if (localStorage.getItem(tipStorageKey) === "true") return false;
    } catch {
      // ignore
    }
    return true;
  }, [tipText, tipCard, tipStorageKey, dismissedTipKeys]);

  const handleDismissTipBanner = useCallback(() => {
    if (!tipStorageKey) return;
    setDismissedTipKeys((prev) => new Set(prev).add(tipStorageKey));
    try {
      localStorage.setItem(tipStorageKey, "true");
    } catch {
      // ignore
    }
  }, [tipStorageKey]);

  const refetchTicketAndList = useCallback(() => {
    refetchTicket();
    window.dispatchEvent(new CustomEvent("ticketsListRefresh"));
  }, [refetchTicket]);

  const syncOpenTicketToList = useCallback(
    (patch = {}) => {
      if (!id) return;
      publishLocalTicketListPatch(id, patch);
    },
    [id]
  );

  const handleTicketUpdated = useCallback(() => {
    refetchTicket();
    syncOpenTicketToList({ ticket_status: 5, event: "ticket_status_changed" });
  }, [refetchTicket, syncOpenTicketToList]);

  const showEasybookPaidInHeader = useMemo(
    () => Boolean(ticket && getEasybookPaymentStatus(messages, ticket, true) === "paid"),
    [messages, ticket]
  );

  const showQuickChatInChat = useMemo(
    () => Boolean(ticket && isQuickChatTicket(ticket)),
    [ticket]
  );

  const showMarhamInChat = useMemo(
    () => Boolean(ticket && isMarhamTicket(ticket)),
    [ticket]
  );

  const currentUserRemoteId = ticket?.viewer_remote_id ?? null;

  /** Assignee/admin team members see intake summary; ticket owners (end users) never do. */
  const showIntakeSummary = useMemo(() => {
    if (!ticket || currentUserRemoteId == null) return false;
    const isOwner =
      ticket.owner?.remote_id != null &&
      Number(ticket.owner.remote_id) === Number(currentUserRemoteId);
    const isAssignee = isTicketAssigneeViewer(ticket, currentUserRemoteId);
    if (isOwner && !isAssignee) return false;
    return isAssignee || Boolean(ticket.is_current_user_admin);
  }, [ticket, currentUserRemoteId]);

  // When this ticket has/had a smart-intake session, untagged bot messages should
  // render as «دستیار هوشمند» (DB may omit auto_reply_kind while WS includes it).
  // null prefer = session not resolved yet (avoids auto→smart flash).
  const [intakeSession, setIntakeSession] = useState(() => (id != null ? readDeviceAnswer(intakeKey(id)) ?? null : null));
  const [intakeSessionReady, setIntakeSessionReady] = useState(() => id != null && readDeviceAnswer(intakeKey(id)) !== undefined);
  const intakeSessionTicketIdRef = useRef(id ?? null);
  const preferSmartIntakeForUntaggedBot = intakeSessionReady
    ? !!intakeSession
    : null;
  const intakeSessionCreatedAt = intakeSession?.created_at ?? null;

  const isTicketOwnerViewer = useMemo(() => {
    if (!ticket || currentUserRemoteId == null) return false;
    return (
      ticket.owner?.remote_id != null &&
      Number(ticket.owner.remote_id) === Number(currentUserRemoteId)
    );
  }, [ticket, currentUserRemoteId]);

  const otherPersonRemoteId = useMemo(() => {
    if (!ticket || currentUserRemoteId == null) return null;
    const ownerId = ticket.owner?.remote_id != null ? Number(ticket.owner.remote_id) : null;
    const assigneeId = ticket.assignee?.remote_id != null ? Number(ticket.assignee.remote_id) : null;
    const viewerId = Number(currentUserRemoteId);
    if (ownerId != null && ownerId === viewerId) return assigneeId;
    if (assigneeId != null && assigneeId === viewerId) return ownerId;
    return null;
  }, [ticket, currentUserRemoteId]);

  const otherPersonName = useMemo(() => {
    if (!ticket || otherPersonRemoteId == null) return "";
    const rid = Number(otherPersonRemoteId);
    if (ticket.assignee?.remote_id != null && Number(ticket.assignee.remote_id) === rid) {
      return ticket.assignee.full_name || ticket.assignee.name || "";
    }
    if (ticket.owner?.remote_id != null && Number(ticket.owner.remote_id) === rid) {
      return ticket.owner.full_name || ticket.owner.name || "";
    }
    return "";
  }, [ticket, otherPersonRemoteId]);

  const isSupportConversation = useMemo(() => {
    const restriction = ticket?.owner_restriction;
    if (!restriction?.is_restricted) return false;
    const supportUserId = restriction.support_user_id;
    const assigneeId = ticket?.assignee?.remote_id;
    return supportUserId != null && assigneeId != null && Number(assigneeId) === Number(supportUserId);
  }, [ticket?.owner_restriction, ticket?.assignee?.remote_id]);

  const showOwnerTrustRestrictedMessage = useMemo(() => {
    return Boolean(
      ticket?.owner_restriction?.is_restricted && isTicketOwnerViewer && !isSupportConversation
    );
  }, [ticket?.owner_restriction?.is_restricted, isTicketOwnerViewer, isSupportConversation]);

  const [paidInfoOpen, setPaidInfoOpen] = useState(false);
  const [quickChatInfoOpen, setQuickChatInfoOpen] = useState(false);
  const [quickChatGuestOpen, setQuickChatGuestOpen] = useState(false);
  const [marhamInfoOpen, setMarhamInfoOpen] = useState(false);
  const [marhamGuestOpen, setMarhamGuestOpen] = useState(false);
  const openPaidInfo = useCallback(() => setPaidInfoOpen(true), []);

  const handleQuickChatBadgeClick = useCallback(() => {
    if (isQuickChatAssigneeViewer(ticket, currentUserRemoteId)) {
      setQuickChatInfoOpen(true);
    } else {
      setQuickChatGuestOpen(true);
    }
  }, [ticket, currentUserRemoteId]);

  const handleMarhamBadgeClick = useCallback(() => {
    if (isTicketAssigneeViewer(ticket, currentUserRemoteId)) {
      setMarhamInfoOpen(true);
    } else {
      setMarhamGuestOpen(true);
    }
  }, [ticket, currentUserRemoteId]);

  const NOTIFICATIONS_BANNER_STORAGE_KEY = "hami_notifications_banner_dismissed_at";
  const SMS_BANNER_STORAGE_KEY = "hami_sms_notifications_banner_dismissed_at";
  // نوار برچسب‌ها (کد پیگیری، ارسال با Enter و ...) همیشه بسته شروع می‌شود — بعد از
  // تازه کردن صفحه و در هر گفت‌وگوی تازه — و فقط با دکمه‌ی سه‌نقطه باز می‌شود.
  const [tagsIslandOpen, setTagsIslandOpen] = useState(false);
  const setTagsIslandCollapsed = useCallback((collapsed) => setTagsIslandOpen(!collapsed), []);

  const [editorText, setEditorText] = useState("");
  const [notificationsBannerDismissed, setNotificationsBannerDismissed] = useState(() => {
    try {
      const raw = localStorage.getItem(NOTIFICATIONS_BANNER_STORAGE_KEY);
      if (!raw) return false;
      const ts = Number(raw);
      if (!ts || Number.isNaN(ts)) return false;
      const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
      return Date.now() - ts < sevenDaysMs;
    } catch {
      return false;
    }
  });
  const [notificationsGuideOpen, setNotificationsGuideOpen] = useState(false);
  const [notificationsGuideVariant, setNotificationsGuideVariant] = useState("before-prompt");
  const [notificationsEnabling, setNotificationsEnabling] = useState(false);
  const [smsBannerDismissed, setSmsBannerDismissed] = useState(() => {
    try {
      const raw = localStorage.getItem(SMS_BANNER_STORAGE_KEY);
      if (!raw) return false;
      const ts = Number(raw);
      if (!ts || Number.isNaN(ts)) return false;
      const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
      return Date.now() - ts < sevenDaysMs;
    } catch {
      return false;
    }
  });
  const [showSmsNotificationsBanner, setShowSmsNotificationsBanner] = useState(() => {
    if (smsBannerDismissed) return false;
    try {
      return localStorage.getItem(SMS_BANNER_ELIGIBLE_KEY) === "1";
    } catch {
      return false;
    }
  });
  const [smsDisabling, setSmsDisabling] = useState(false);
  const [smsBannerCheckToken, setSmsBannerCheckToken] = useState(0);

  const listRef = useRef(null);
  const messageListRef = useRef(null);
  const composeRef = useRef(null);
  // کادر تازه: روی موبایل، تا وقتی کادر پیام فوکوس دارد ردیف دکمه‌ها جمع می‌ماند
  const [composeTyping, setComposeTyping] = useState(false);
  useEffect(() => {
    const el = composeRef.current;
    if (!el) return undefined;
    const isMobile = () => window.matchMedia("(max-width: 768px)").matches;
    const onIn = (e) => {
      if (e.target.tagName === "TEXTAREA" && isMobile()) setComposeTyping(true);
    };
    const onOut = (e) => {
      if (e.target.tagName === "TEXTAREA") setComposeTyping(false);
    };
    el.addEventListener("focusin", onIn);
    el.addEventListener("focusout", onOut);
    return () => {
      el.removeEventListener("focusin", onIn);
      el.removeEventListener("focusout", onOut);
    };
  });
  const tagsIslandCollapsed = true;
  void tagsIslandOpen;
  void composeTyping;
  const chatInfo = useChatInfo();
  const [apptDismissed, setApptDismissed] = useState(0);
  const insertDraftRef = useRef(null);
  const topOverlayRef = useRef(null);
  const chatPageRef = useRef(null);
  useDrmLiveLayer(chatPageRef);
  const [composeHeight, setComposeHeight] = useState(120);
  const prevComposeHeightRef = useRef(composeHeight);
  const [topOverlayHeight, setTopOverlayHeight] = useState(72);
  const replyFormRetryRef = useRef(null);
  const replyFormCancelUploadRef = useRef(null);
  const [quotedMessage, setQuotedMessage] = useState(null);
  /** پیام در حال ویرایش – برای پر کردن فرم و تعیین نوع submit (ویرایش vs ارسال جدید) */
  const [editingMessage, setEditingMessage] = useState(null);
  /** پیام‌های خوش‌بینانه در حال ارسال / ناموفق — چندتایی تا ویس failed با پیام بعدی پاک نشود */
  const [stagedMessages, setStagedMessages] = useState([]);
  const [starterSending, setStarterSending] = useState(false);
  const [starterError, setStarterError] = useState(null);
  const prevScrollHeightRef = useRef(0);
  const prevScrollTopRef = useRef(0);
  const loadingOlderFromScrollRef = useRef(false);
  const hasScrolledToEndRef = useRef(false);
  const preserveScrollUntilRef = useRef(0);
  const pinBottomUntilRef = useRef(0);
  /** The finger or wheel moved the list since this chat opened: nothing moves it back any more. */
  const userMovedListRef = useRef(false);
  /** Re-places the list on the unread divider while what is above it still grows. */
  const placeAtDividerRef = useRef(null);
  /** The first placement used the device's copy: the last message it knew, to compare with the server's. */
  const placedBeforeServerRef = useRef(null);
  const listContentRef = useRef(null);
  const [openHoldExpired, setOpenHoldExpired] = useState(false);
  const [messagesRevealed, setMessagesRevealed] = useState(false);
  const [extRefReportOpen, setExtRefReportOpen] = useState(false);
  const [extRefPatientReport, setExtRefPatientReport] = useState(null);
  const extRefAssigneeId = ticket?.assignee?.remote_id ?? null;
  const extRefIsOwner = Number(ticket?.owner?.remote_id) === Number(ticket?.viewer_remote_id);
  useEffect(() => {
    if (extRefAssigneeId == null || !extRefIsOwner) return undefined;
    let alive = true;
    getExternalReferralStatus({ assigneeId: extRefAssigneeId })
      .then((d) => {
        const enabled = !!d?.patient_report_enabled;
        setCache(extRefKey(extRefAssigneeId), enabled).catch(() => {});
        if (alive) setExtRefPatientReport({ assigneeId: extRefAssigneeId, enabled });
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [extRefAssigneeId, extRefIsOwner]);
  const extRefPatientEnabled =
    extRefIsOwner &&
    extRefAssigneeId != null &&
    !!(extRefPatientReport?.assigneeId === extRefAssigneeId
      ? extRefPatientReport.enabled
      : readDeviceAnswer(extRefKey(extRefAssigneeId)));

  const handleAudioToTextSuccess = useCallback(() => {
    preserveScrollUntilRef.current = Date.now() + 2000;
    refetchTicket();
  }, [refetchTicket]);

  const [deleteError, setDeleteError] = useState(null);
  const [deletingMessageId, setDeletingMessageId] = useState(null);
  const [showScrollToBottom, setShowScrollToBottom] = useState(false);
  // کادر تازه (beta): خط «پیام‌های خوانده‌نشده» هنگام باز شدن، و تعداد پیام‌های تازه‌ی پایین صفحه
  const [betaUnreadAnchor, setBetaUnreadAnchor] = useState(null); // { ticketId, key, count }
  const [betaNewBelow, setBetaNewBelow] = useState({ count: 0, firstKey: null });
  const [isListScrolling, setIsListScrolling] = useState(false);
  const scrollTimeoutRef = useRef(null);
  const showScrollToBottomRef = useRef(false);
  const isListScrollingRef = useRef(false);
  const handleDeleteMessage = useCallback(async (messageOrId) => {
    setDeleteError(null);
    const message = typeof messageOrId === "object" ? messageOrId : { id: messageOrId };
    /** پیام خوش‌بینانه: فقط از staged حذف می‌شود */
    const isOptimistic = message?.isOptimistic === true || (message?._messageKey && !message?.id);
    if (isOptimistic) {
      const pendingId = message?._pendingSendId || message?._clientSendId;
      if (pendingId) {
        void cancelPendingSend(pendingId);
      }
      setStagedMessages((prev) => {
        const next = prev.filter((m) => !isSameStagedMessage(m, message));
        const removed = prev.find((m) => isSameStagedMessage(m, message));
        if (removed) {
          if (removed._clientSendId) releaseOutboundSend(removed._clientSendId);
          revokeStagedBlobUrls(removed);
        }
        return next;
      });
      return;
    }
    const messageId = message.id;
    if (!messageId) return;
    setDeletingMessageId(messageId);
    try {
      const res = await fetch(getApiUrl(`/messages/${messageId}`), {
        method: "DELETE",
        credentials: "include",
      });
      if (res.ok) {
        await refetchTicket();
      } else {
        const data = await res.json().catch(() => ({}));
        setDeleteError(toUserMessage(data?.message, "خطا در حذف پیام."));
      }
    } catch (err) {
      console.error("Error deleting message:", err);
      setDeleteError("خطا در اتصال به سرور.");
    } finally {
      setDeletingMessageId(null);
    }
  }, [refetchTicket]);

  const [editingMessageError, setEditingMessageError] = useState(null);
  const [editingMessageId, setEditingMessageId] = useState(null);
  const [selectionMode, setSelectionMode] = useState(false);
  const selectionModeRef = useRef(false);
  selectionModeRef.current = selectionMode;
  const [selectedMessageIds, setSelectedMessageIds] = useState(() => new Set());

  const exitSelectionModeInternal = useCallback(() => {
    setSelectionMode(false);
    setSelectedMessageIds(new Set());
  }, []);
  // Telegram: the phone's back button leaves selection, not the chat
  const handleExitSelectionMode = useBrowserBackToClose(selectionMode, exitSelectionModeInternal);

  const selectionEnteredAtRef = useRef(0);
  const handleEnterSelectionMode = useCallback((message) => {
    if (!isMessageForwardable(message)) return;
    selectionEnteredAtRef.current = Date.now();
    setSelectionMode(true);
    setSelectedMessageIds(new Set([Number(message.id)]));
  }, []);

  const handleToggleMessageSelection = useCallback((message) => {
    if (!isMessageForwardable(message)) return;
    // the finger lifting off the long-press is not a tap: it used to unselect the message at once
    // (or select the bubble that had slid under it)
    if (Date.now() - selectionEnteredAtRef.current < 600) return;
    const msgId = Number(message.id);
    if (!msgId || Number.isNaN(msgId)) return;
    setSelectedMessageIds((prev) => {
      const next = new Set(prev);
      if (next.has(msgId)) next.delete(msgId);
      else next.add(msgId);
      if (next.size === 0) {
        setSelectionMode(false);
      }
      return next;
    });
  }, []);

  useEffect(() => {
    handleExitSelectionMode();
  }, [id, handleExitSelectionMode]);

  useEffect(() => {
    if (!selectionMode) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") handleExitSelectionMode();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectionMode, handleExitSelectionMode]);
  const handleEditMessage = useCallback((message) => {
    setEditingMessageError(null);
    const isOptimistic = message?.isOptimistic === true || (message?._messageKey && !message?.id);
    if (isOptimistic) {
      setStagedMessages((prev) => {
        const removed = prev.find((m) => isSameStagedMessage(m, message));
        if (removed) {
          const pendingId = removed._pendingSendId || removed._clientSendId;
          if (pendingId) void cancelPendingSend(pendingId);
          if (removed._clientSendId) releaseOutboundSend(removed._clientSendId);
          revokeStagedBlobUrls(removed);
        }
        return prev.filter((m) => !isSameStagedMessage(m, message));
      });
    }
    const body = message?.body || message?.content || "";
    const qMsg = message?.quoted_message;
    const quotePayload = qMsg
      ? {
          id: qMsg.id ?? qMsg.message_id,
          content: qMsg.body ?? qMsg.content ?? "",
          body: qMsg.body ?? qMsg.content ?? "",
          sender_name: qMsg.sender_name ?? "کاربر",
        }
      : null;
    setQuotedMessage(quotePayload);
    setEditingMessage({ id: message?.id, body, quoted_message: qMsg });
  }, []);

  const [forwardSheet, setForwardSheet] = useState(null);
  const [deleteConfirm, setDeleteConfirm] = useState(null);

  const handleForwardMessage = useCallback(
    (messageOrMessages) => {
      const list = Array.isArray(messageOrMessages) ? messageOrMessages : [messageOrMessages];
      const valid = list.filter(isMessageForwardable);
      if (!valid.length) return;
      const cached = loadTicketsSidebarCacheFromStorage({ allowStale: true });
      const initialRecentTickets = Array.isArray(cached?.tickets) ? cached.tickets : [];
      setForwardSheet({ messages: valid, initialRecentTickets });
    },
    [id, currentUserRemoteId, navigate]
  );

  const handleEditSubmit = useCallback(async (messageId, payload) => {
    setEditingMessageError(null);
    setEditingMessageId(messageId);
    try {
      const content = typeof payload === "string" ? payload : (payload?.content ?? "");
      const files = payload?.files ?? [];
      const blobToSend = payload?.blobToSend;
      const hasAttachments = files?.length > 0;
      const hasVoice = blobToSend && blobToSend.size > 0;

      let uploadedAttachments = [];
      if (hasVoice || hasAttachments) {
        const filesToUpload = buildFilesForUpload(blobToSend, files);
        if (filesToUpload.length > 0) {
          uploadedAttachments = await uploadFilesToS3(filesToUpload);
        }
      }

      const body = { content: content || "" };
      if (uploadedAttachments.length > 0) {
        body.uploaded_attachments = uploadedAttachments;
      }

      const res = await fetch(getApiUrl(`/messages/${messageId}`), {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (res.ok) {
        setEditingMessage(null);
        setQuotedMessage(null);
        setEditingMessageError(null);
        await refetchTicket();
      } else {
        const data = await res.json().catch(() => ({}));
        const errMsg = toUserMessage(data?.message, "خطا در ویرایش پیام.");
        setEditingMessageError(errMsg);
        showErrorToast(errMsg);
      }
    } catch (err) {
      console.error("Error editing message:", err);
      const errMsg = "خطا در اتصال به سرور.";
      setEditingMessageError(errMsg);
      showErrorToast(errMsg);
    } finally {
      setEditingMessageId(null);
    }
  }, [refetchTicket]);

  const handleClearEditing = useCallback(() => {
    setEditingMessage(null);
    setEditingMessageError(null);
  }, []);

  const [galleryImages, setGalleryImages] = useState([]);
  const [galleryIndex, setGalleryIndex] = useState(0);
  const [isGalleryOpen, setIsGalleryOpen] = useState(false);

  const [galleryVideos, setGalleryVideos] = useState([]);
  const [videoIndex, setVideoIndex] = useState(0);
  const [isVideoModalOpen, setIsVideoModalOpen] = useState(false);
  const SEND_ON_ENTER_KEY = "hami_send_on_enter";
  const [sendOnEnter, setSendOnEnter] = useState(() => {
    try {
      const stored = localStorage.getItem(SEND_ON_ENTER_KEY);
      if (stored === null) return true;
      return stored === "true";
    } catch {
      return true;
    }
  });

  const handleToggleSendOnEnter = useCallback(() => {
    setSendOnEnter((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SEND_ON_ENTER_KEY, String(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const handleTicketDataImagesOpen = useCallback((images, startIndex = 0) => {
    if (!Array.isArray(images) || images.length === 0) return;
    setGalleryImages(
      images.map((image, index) => ({
        id: image.id ?? `ticket-data-image-${index}`,
        ...image,
        sourceUrl: resolveAttachmentHttpUrl(image),
        url: image.url || image.name,
      }))
    );
    setGalleryIndex(
      Math.max(0, Math.min(startIndex, images.length - 1))
    );
    setIsGalleryOpen(true);
  }, []);

  const closeGalleryInternal = useCallback(() => {
    messageListRef.current?.closeActionsMenu?.();
    setIsGalleryOpen(false);
    setGalleryImages([]);
    setGalleryIndex(0);
  }, []);

  const closeGallery = useBrowserBackToClose(isGalleryOpen, closeGalleryInternal);

  const closeVideoModalInternal = useCallback(() => {
    messageListRef.current?.closeActionsMenu?.();
    setIsVideoModalOpen(false);
    setGalleryVideos([]);
    setVideoIndex(0);
  }, []);

  const closeVideoModal = useBrowserBackToClose(isVideoModalOpen, closeVideoModalInternal);

  const nextVideo = useCallback(() => {
    setVideoIndex((prev) => Math.min(prev + 1, galleryVideos.length - 1));
  }, [galleryVideos.length]);

  const prevVideo = useCallback(() => {
    setVideoIndex((prev) => Math.max(prev - 1, 0));
  }, []);

  const nextImage = useCallback(() => {
    setGalleryIndex((prev) => Math.min(prev + 1, galleryImages.length - 1));
  }, [galleryImages.length]);

  const prevImage = useCallback(() => {
    setGalleryIndex((prev) => Math.max(prev - 1, 0));
  }, []);

  // ذخیره quoted_message از staged هنگام match، چون بعد از حذف staged به آن نیاز داریم
  const pendingQuoteByMatchKeyRef = useRef(new Map());
  const pendingSendIdByRealIdRef = useRef(new Map());

  // نمایش: messages + stagedهایی که معادل real هنوز نیامده
  // وقتی پیام real می‌رسد و match می‌شود، quoted_message را از staged حفظ می‌کنیم چون WebSocket آن را برنمی‌گرداند
  const mergedMessages = useMemo(() => {
    const real = messages || [];
    const enhance = (list) =>
      list.map((m) => {
        let next = m;
        const key = getMessageKey(m);
        const pendingQuote = pendingQuoteByMatchKeyRef.current.get(key);
        if (pendingQuote && !m.quoted_message) {
          next = { ...next, quoted_message: pendingQuote };
        }
        if (m.quoted_message) pendingQuoteByMatchKeyRef.current.delete(key);

        const sendId = m.id != null ? pendingSendIdByRealIdRef.current.get(m.id) : null;
        if (sendId && !m._clientSendId) {
          next = { ...next, _clientSendId: sendId };
        }
        return next;
      });

    if (!stagedMessages.length) {
      return enhance(real);
    }

    const unmatched = [];
    for (const staged of stagedMessages) {
      const matchingReal = real.find((r) => isStagedMatch(r, staged));
      if (matchingReal) {
        const hasQuoteFromStaged = staged?.quoted_message;
        const missingQuoteOnReal = !matchingReal.quoted_message;
        if (hasQuoteFromStaged && missingQuoteOnReal) {
          const matchKey = getMessageKey(matchingReal);
          pendingQuoteByMatchKeyRef.current.set(matchKey, staged.quoted_message);
        }
        if (staged._clientSendId && matchingReal.id != null) {
          pendingSendIdByRealIdRef.current.set(matchingReal.id, staged._clientSendId);
        }
        continue;
      }
      unmatched.push({ ...staged, _messageKey: getMessageKey(staged) });
    }

    // پیام‌های خوش‌بینانه همیشه بعد از real — ترتیب زمانی staged حفظ می‌شود
    return [...enhance(real), ...unmatched];
  }, [messages, stagedMessages]);

  // فایل‌های اخیر این گفت‌وگو برای برگه‌ی پیوست (بدون عکس، ویدیو و ویس)
  const recentFiles = useMemo(() => {
    const out = [];
    const list = messages || [];
    for (let i = list.length - 1; i >= 0 && out.length < 8; i--) {
      const m = list[i];
      const atts = m?.attachments || [];
      for (let j = atts.length - 1; j >= 0 && out.length < 8; j--) {
        const att = atts[j];
        const name = att?.name || att?.filename || "";
        if (!name || /voice-message-|video-note/i.test(name)) continue;
        const kind = getAttachmentFileType(name, att?.mimetype);
        if (kind === "image" || kind === "video") continue;
        if (kind === "audio" && String(att?.mimetype || "").includes("webm")) continue;
        out.push({
          key: `${m.id ?? i}-${att?.id ?? j}`,
          name,
          size: att?.size || 0,
          mimetype: att?.mimetype || "",
          createdAt: m?.created_at || m?.createdAt,
          attachment: att,
        });
      }
    }
    return out;
  }, [messages]);

  // رندر پنجره‌ای: هنگام باز شدن چت فقط N پیام آخر رندر می‌شود تا چت‌های طولانی سریع باز شوند؛
  // با اسکرول به بالا پنجره گسترش پیدا می‌کند (قبل از رفتن سراغ pagination سرور).
  const [visibleCount, setVisibleCount] = useState(MESSAGES_RENDER_CHUNK);
  const visibleMessages = useMemo(
    () =>
      mergedMessages.length > visibleCount
        ? mergedMessages.slice(-visibleCount)
        : mergedMessages,
    [mergedMessages, visibleCount]
  );

  /** بیمار: بعد از پیام خودش، تا پاسخ دستیار هوشمند (فقط جلسه active). */
  const lastMessageIsFromOwner = useMemo(() => {
    const ownerId = ticket?.owner?.remote_id;
    if (ownerId == null) return false;
    for (let i = mergedMessages.length - 1; i >= 0; i -= 1) {
      const m = mergedMessages[i];
      if (!m || m.system) continue;
      const senderId =
        m.sender_remote_id != null
          ? Number(m.sender_remote_id)
          : m.user?.remote_id != null
            ? Number(m.user.remote_id)
            : null;
      return senderId != null && senderId === Number(ownerId);
    }
    return false;
  }, [ticket?.owner?.remote_id, mergedMessages]);

  const showSmartIntakeTyping =
    isTicketOwnerViewer &&
    String(intakeSession?.status || "").toLowerCase() === "active" &&
    lastMessageIsFromOwner;

  const lastConversationMessageKey = useMemo(() => {
    for (let i = mergedMessages.length - 1; i >= 0; i -= 1) {
      const m = mergedMessages[i];
      if (!m || m.system) continue;
      return String(m.id ?? m._messageKey ?? m._clientSendId ?? "x");
    }
    return "none";
  }, [mergedMessages]);

  /** Last public patient/doctor message — triggers Copilot quiet refetch backup */
  const lastCopilotConversationKey = useMemo(() => {
    const ownerId = ticket?.owner?.remote_id;
    const assigneeId = ticket?.assignee?.remote_id;
    if (ownerId == null && assigneeId == null) return null;
    for (let i = mergedMessages.length - 1; i >= 0; i -= 1) {
      const m = mergedMessages[i];
      if (!m || m.system || m.private) continue;
      const senderId = Number(m.sender_remote_id ?? m.user?.remote_id ?? m.user?.id ?? NaN);
      if (Number.isNaN(senderId)) continue;
      const isOwner = ownerId != null && senderId === Number(ownerId);
      const isAssignee = assigneeId != null && senderId === Number(assigneeId);
      if (isOwner || isAssignee) {
        return String(m.id ?? m._messageKey ?? "msg");
      }
    }
    return null;
  }, [mergedMessages, ticket?.owner?.remote_id, ticket?.assignee?.remote_id]);

  /** متن آخرین پیام طرف مقابل، برای جلو آوردن پاسخ‌های سریع مربوط */
  const lastPeerText = useMemo(() => {
    for (let i = mergedMessages.length - 1; i >= 0; i -= 1) {
      const m = mergedMessages[i];
      if (!m || m.system || m.private) continue;
      const senderId = Number(m.sender_remote_id ?? m.user?.remote_id ?? m.user?.id ?? NaN);
      if (Number.isNaN(senderId) || senderId === 20144525) continue;
      if (currentUserRemoteId != null && senderId === Number(currentUserRemoteId)) continue;
      return String(m.body ?? m.content ?? "").slice(0, 400);
    }
    return "";
  }, [mergedMessages, currentUserRemoteId]);

  /** Copilot only when the patient spoke last (skip bot/auto-reply messages). */
  const copilotAwaitingDoctorReply = useMemo(() => {
    const ownerId = ticket?.owner?.remote_id;
    const assigneeId = ticket?.assignee?.remote_id;
    if (ownerId == null || assigneeId == null) return false;
    const botId = 20144525;
    for (let i = mergedMessages.length - 1; i >= 0; i -= 1) {
      const m = mergedMessages[i];
      if (!m || m.system || m.private) continue;
      const senderId = Number(m.sender_remote_id ?? m.user?.remote_id ?? m.user?.id ?? NaN);
      if (Number.isNaN(senderId)) continue;
      if (senderId === botId) continue;
      if (senderId === Number(assigneeId)) return false;
      if (senderId === Number(ownerId)) return true;
    }
    return false;
  }, [mergedMessages, ticket?.owner?.remote_id, ticket?.assignee?.remote_id]);

  const showClinicalCopilot = useMemo(() => {
    if (!ticket || currentUserRemoteId == null) return false;
    if (selectionMode) return false;
    const isOwner =
      ticket.owner?.remote_id != null &&
      Number(ticket.owner.remote_id) === Number(currentUserRemoteId);
    const isAssignee = isTicketAssigneeViewer(ticket, currentUserRemoteId);
    if (isOwner && !isAssignee) return false;
    return isAssignee || Boolean(ticket.is_current_user_admin);
  }, [ticket, currentUserRemoteId, selectionMode]);

  const isAssigneeOnTicket = useMemo(
    () => !!(ticket && currentUserRemoteId != null && isTicketAssigneeViewer(ticket, currentUserRemoteId)),
    [ticket, currentUserRemoteId]
  );

  const [clinicalCopilotEnabled, setClinicalCopilotEnabled] = useState(true);
  const [clinicalCopilotAutoDisabled, setClinicalCopilotAutoDisabled] = useState(false);
  const [smartIntakeEnabledForUser, setSmartIntakeEnabledForUser] = useState(false);
  const [copilotToggleSaving, setCopilotToggleSaving] = useState(false);

  useEffect(() => {
    if (!isAssigneeOnTicket) {
      setSmartIntakeEnabledForUser(false);
      setClinicalCopilotAutoDisabled(false);
      return undefined;
    }
    let cancelled = false;
    getAutoReplySettings()
      .then((data) => {
        if (cancelled) return;
        setSmartIntakeEnabledForUser(!!data?.smart_intake_enabled);
        setClinicalCopilotEnabled(data?.clinical_copilot_enabled !== false);
        setClinicalCopilotAutoDisabled(!!data?.clinical_copilot_auto_disabled);
      })
      .catch(() => {
        if (!cancelled) setSmartIntakeEnabledForUser(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isAssigneeOnTicket, ticket?.id]);

  const handleClinicalCopilotToggle = useCallback(async () => {
    if (copilotToggleSaving) return;
    const next = !clinicalCopilotEnabled;
    setClinicalCopilotEnabled(next);
    setCopilotToggleSaving(true);
    try {
      const saved = await updateClinicalCopilotEnabled(next);
      setClinicalCopilotEnabled(saved?.clinical_copilot_enabled !== false);
      setClinicalCopilotAutoDisabled(!!saved?.clinical_copilot_auto_disabled);
      setSmartIntakeEnabledForUser(!!saved?.smart_intake_enabled);
    } catch (err) {
      setClinicalCopilotEnabled(!next);
      showErrorToast(toUserMessage(err?.message, "خطا در ذخیره تنظیم پیشنهاد پاسخ"));
    } finally {
      setCopilotToggleSaving(false);
    }
  }, [clinicalCopilotEnabled, copilotToggleSaving]);

  // Keep intake session in sync (status + first-message kickoff race).
  useEffect(() => {
    let cancelled = false;
    if (id == null) {
      intakeSessionTicketIdRef.current = null;
      setIntakeSession(null);
      setIntakeSessionReady(false);
      return undefined;
    }

    // Drop previous ticket's session immediately so untagged bot msgs don't
    // inherit the wrong style while the new fetch is in flight.
    if (intakeSessionTicketIdRef.current !== id) {
      intakeSessionTicketIdRef.current = id;
      const saved = readDeviceAnswer(intakeKey(id));
      setIntakeSession(saved ?? null);
      setIntakeSessionReady(saved !== undefined);
    }

    const lastIsOwnerWaiting = isTicketOwnerViewer && lastMessageIsFromOwner;

    const fetchSession = async () => {
      try {
        const data = await getTicketIntakeSession(id);
        const session = data?.session || null;
        setCache(intakeKey(id), session && { status: session.status, created_at: session.created_at }).catch(() => {});
        if (!cancelled) {
          setIntakeSession(session);
          setIntakeSessionReady(true);
        }
        return session;
      } catch {
        if (!cancelled) {
          setIntakeSession(null);
          setIntakeSessionReady(true);
        }
        return null;
      }
    };

    fetchSession();

    // First owner message may create the session slightly after the message lands.
    if (!ticket || !lastIsOwnerWaiting) {
      return () => {
        cancelled = true;
      };
    }

    let attempts = 0;
    const timerId = window.setInterval(async () => {
      attempts += 1;
      const session = await fetchSession();
      const status = String(session?.status || "").toLowerCase();
      if (status === "active" || (session && status !== "active") || attempts >= 10) {
        window.clearInterval(timerId);
      }
    }, 1200);

    return () => {
      cancelled = true;
      window.clearInterval(timerId);
    };
  }, [
    id,
    ticket?.id,
    isTicketOwnerViewer,
    lastMessageIsFromOwner,
    lastConversationMessageKey,
  ]);

  const findMessageForGalleryAttachment = useCallback(
    (attachment) => {
      if (!attachment) return null;
      if (attachment._messageId != null) {
        const byId = mergedMessages.find(
          (m) => m.id != null && String(m.id) === String(attachment._messageId)
        );
        if (byId) return byId;
      }
      if (attachment._messageKey != null) {
        const byKey = mergedMessages.find((m) => m._messageKey === attachment._messageKey);
        if (byKey) return byKey;
      }
      return null;
    },
    [mergedMessages]
  );

  const handleGalleryOpenMessageActions = useCallback(
    (attachment, event) => {
      const message = findMessageForGalleryAttachment(attachment);
      if (!message) return;
      messageListRef.current?.openActionsMenuForMessage?.(message, event);
    },
    [findMessageForGalleryAttachment]
  );

  const handleActionsMenuItemSelect = useCallback(() => {
    closeGallery();
    closeVideoModal();
  }, [closeGallery, closeVideoModal]);

  const handleImageClick = useCallback((attachment) => {
    const allImages = [];
    (mergedMessages || []).forEach((msg) => {
      if (msg.attachments) {
        const images = msg.attachments.filter(isImageAttachment).map((img) => ({
          ...img,
          _messageId: msg.id ?? null,
          _messageKey: msg._messageKey ?? null,
          sourceUrl: resolveAttachmentHttpUrl(img),
          url: img.url || img.name,
        }));
        allImages.push(...images);
      }
    });
    const index = allImages.findIndex((img) => {
      if (attachment.id != null && img.id != null) {
        return String(img.id) === String(attachment.id);
      }
      return img.url === attachment.url || img.name === attachment.name;
    });
    if (index >= 0) {
      allImages[index] = {
        ...allImages[index],
        ...attachment,
        _messageId: allImages[index]._messageId ?? attachment._messageId ?? null,
        _messageKey: allImages[index]._messageKey ?? attachment._messageKey ?? null,
        sourceUrl:
          resolveAttachmentHttpUrl(attachment) || allImages[index].sourceUrl,
        url: attachment.url || allImages[index].url || allImages[index].name,
      };
    }
    setGalleryImages(allImages);
    setGalleryIndex(index >= 0 ? index : 0);
    setIsGalleryOpen(true);
  }, [mergedMessages]);

  const handleVideoClick = useCallback((attachment) => {
    const allVideos = [];
    (mergedMessages || []).forEach((msg) => {
      if (msg.attachments) {
        const videos = msg.attachments.filter(isVideoAttachment).map((v) => ({
          ...v,
          _messageId: msg.id ?? null,
          _messageKey: msg._messageKey ?? null,
          url: v.url || v.name,
        }));
        allVideos.push(...videos);
      }
    });
    const index = allVideos.findIndex((v) => {
      if (attachment.id != null && v.id != null) {
        return String(v.id) === String(attachment.id);
      }
      return v.url === attachment.url || v.name === attachment.name;
    });
    if (index >= 0) {
      allVideos[index] = {
        ...allVideos[index],
        ...attachment,
        _messageId: allVideos[index]._messageId ?? attachment._messageId ?? null,
        _messageKey: allVideos[index]._messageKey ?? attachment._messageKey ?? null,
        url: attachment.url || allVideos[index].url || allVideos[index].name,
      };
    }
    setGalleryVideos(allVideos);
    setVideoIndex(index >= 0 ? index : 0);
    setIsVideoModalOpen(true);
  }, [mergedMessages]);

  useEffect(() => {
    if (!isGalleryOpen) return;
    messageListRef.current?.closeActionsMenu?.();
  }, [galleryIndex, isGalleryOpen]);

  useEffect(() => {
    if (!isVideoModalOpen) return;
    messageListRef.current?.closeActionsMenu?.();
  }, [videoIndex, isVideoModalOpen]);

  const selectedCount = selectedMessageIds.size;

  const handleSelectAllForwardable = useCallback(() => {
    const ids = mergedMessages
      .filter(isMessageForwardable)
      .map((m) => Number(m.id))
      .filter((id) => id && !Number.isNaN(id));
    if (!ids.length) {
      handleExitSelectionMode();
      return;
    }
    setSelectionMode(true);
    setSelectedMessageIds(new Set(ids));
  }, [mergedMessages, handleExitSelectionMode]);

  const handleForwardSelectedMessages = useCallback(() => {
    const selected = mergedMessages.filter(
      (m) => m.id != null && selectedMessageIds.has(Number(m.id)) && isMessageForwardable(m)
    );
    if (!selected.length) return;
    handleForwardMessage(selected);
    handleExitSelectionMode();
  }, [mergedMessages, selectedMessageIds, handleExitSelectionMode, handleForwardMessage]);

  // Telegram: «پاسخ» در حالت انتخاب، وقتی فقط یک پیام انتخاب شده
  const handleReplyToSelectedMessage = useCallback(() => {
    const m = mergedMessages.find((x) => x.id != null && selectedMessageIds.has(Number(x.id)));
    if (!m) return;
    setQuotedMessage({
      id: m.id ?? m._messageKey,
      content: m.body || m.content || "",
      body: m.body || m.content || "",
      sender_name: m.user?.full_name || m.user?.name || "کاربر",
      user: m.user,
    });
    handleExitSelectionMode();
  }, [mergedMessages, selectedMessageIds, handleExitSelectionMode]);

  // حذف چند پیامِ انتخاب‌شده با هم، فقط وقتی همه‌شان قابل حذف‌اند (همان قاعده‌ی منوی پیام)
  const selectedDeletable = useMemo(() => {
    const selected = mergedMessages.filter(
      (m) => m.id != null && selectedMessageIds.has(Number(m.id))
    );
    if (!selected.length) return [];
    const ok = selected.every((m) =>
      isMessageDeletable(m, isMessageFromCurrentUser(m, currentUserRemoteId), ticket)
    );
    return ok ? selected : [];
  }, [mergedMessages, selectedMessageIds, currentUserRemoteId, ticket]);

  const handleDeleteSelectedMessages = useCallback(() => {
    const targets = selectedDeletable;
    if (!targets.length) return;
    setDeleteConfirm({ targets });
  }, [selectedDeletable]);

  const confirmDeleteSelectedMessages = useCallback(async () => {
    const targets = deleteConfirm?.targets || [];
    setDeleteConfirm(null);
    if (!targets.length) return;
    let failed = 0;
    for (const m of targets) {
      try {
        const res = await fetch(getApiUrl(`/messages/${m.id}`), {
          method: "DELETE",
          credentials: "include",
        });
        if (!res.ok) failed += 1;
      } catch {
        failed += 1;
      }
    }
    await refetchTicket();
    handleExitSelectionMode();
    if (failed) showErrorToast(`${failed} پیام حذف نشد.`);
  }, [deleteConfirm, refetchTicket, handleExitSelectionMode]);

  const handleCopySelectedMessages = useCallback(async () => {
    const selected = mergedMessages.filter(
      (m) => m.id != null && selectedMessageIds.has(Number(m.id))
    );
    if (!selected.length) return;
    try {
      const copied = await copyMessageTextsToClipboard(selected);
      if (copied) {
        const toast =
          selected.length === 1
            ? "متن پیام در کلیپ‌بورد کپی شد."
            : "متن پیام‌های انتخاب‌شده در کلیپ‌بورد کپی شد.";
        showSuccessToast(toast);
        handleExitSelectionMode();
      } else {
        showErrorToast("متن قابل کپی برای پیام‌های انتخاب‌شده وجود ندارد.");
      }
    } catch (err) {
      console.error("Copy selected messages failed:", err);
      showErrorToast("خطا در کپی کردن متن پیام.");
    }
  }, [mergedMessages, selectedMessageIds, handleExitSelectionMode]);

  const prevMessageCountRef = useRef(0);
  const prevStagedMessageKeyRef = useRef(null);
  const prevSeenMessageIdsRef = useRef(new Set());
  const prevNewestTimestampRef = useRef(0);
  const wasAtBottomRef = useRef(true);

  // پیام سنجاق‌شده ممکن است بیرون از پنجرهٔ رندر باشد (فقط آخرین پیام‌ها رندر می‌شوند) یا با بارگذاری عکس‌ها جابه‌جا شود؛
  // پس اول پنجره را بزرگ می‌کنیم و بعد از ایستادن اسکرول، جای واقعی پیام را دوباره می‌سنجیم و اصلاح می‌کنیم.
  const [pinJumpKey, setPinJumpKey] = useState(null);
  const centerOnMessage = (key, smooth) => {
    const el = listRef.current;
    const target = el?.querySelector(`[data-message-id="${CSS.escape(String(key))}"]`);
    if (!el || !target) return null;
    const box = target.getBoundingClientRect();
    const overlay = parseFloat(getComputedStyle(el).paddingTop) || 72;
    const usable = el.clientHeight - overlay - parseFloat(getComputedStyle(el).paddingBottom || "0");
    const top = box.top - el.getBoundingClientRect().top + el.scrollTop - overlay - Math.max(0, (usable - box.height) / 2);
    const to = Math.max(0, top);
    if (smooth) el.scrollTo({ top: to, behavior: "smooth" });
    else el.scrollTop = to;
    return { target, off: Math.abs(el.scrollTop - to) };
  };
  const jumpToPinnedMessage = () => {
    const key = ticket?.pinned_message?.id;
    if (key == null) return;
    const idx = mergedMessages.findIndex((m) => String(m.id) === String(key));
    if (idx < 0) {
      showWarningToast("این پیام قدیمی است. برای دیدنش در گفت‌وگو بالا بروید.");
      return;
    }
    if (mergedMessages.length - idx > visibleCount) setVisibleCount(mergedMessages.length - idx + 10);
    setPinJumpKey(key);
  };
  useEffect(() => {
    if (pinJumpKey == null) return undefined;
    const el = listRef.current;
    if (!el || !el.querySelector(`[data-message-id="${CSS.escape(String(pinJumpKey))}"]`)) return undefined;
    const key = pinJumpKey;
    setPinJumpKey(null);
    wasAtBottomRef.current = false;
    pinBottomUntilRef.current = 0;
    const found = centerOnMessage(key, true);
    if (!found) return undefined;
    found.target.classList.add("message-flash");
    const fix = setTimeout(() => centerOnMessage(key, false), 600);
    const off = setTimeout(() => found.target.classList.remove("message-flash"), 1600);
    return () => {
      clearTimeout(fix);
      clearTimeout(off);
    };
  }, [pinJumpKey, visibleCount, mergedMessages]);
  const lastBeepTimeRef = useRef(0);
  const BEEP_THROTTLE_MS = 1200;
  const { displayName: currentUserDisplayName } = useCurrentUser();
  const { setHasAssigneeTicket } = useDoctorProfile();

  const routeTicketId = useMemo(() => {
    if (!id) return null;
    const parsed = parseInt(id, 10);
    return Number.isNaN(parsed) ? null : parsed;
  }, [id]);
  useEffect(() => {
    setTagsIslandOpen(false);
  }, [routeTicketId]);

  const deepLinkMessageId = searchParams.get("m");
  const scrollMemoryTimerRef = useRef(null);
  const routeTicketIdRef = useRef(routeTicketId);
  routeTicketIdRef.current = routeTicketId;
  useEffect(() => () => {
    if (scrollMemoryTimerRef.current) clearTimeout(scrollMemoryTimerRef.current);
  }, []);

  const scrollListToEnd = useCallback((maybeEl) => {
    const el =
      maybeEl && typeof maybeEl.querySelector === "function"
        ? maybeEl
        : listRef.current;
    if (!el) return;
    placeAtDividerRef.current = null;
    const applyScroll = () => {
      el.scrollTop = Math.max(0, el.scrollHeight - el.clientHeight);
    };
    applyScroll();
    requestAnimationFrame(() => {
      applyScroll();
      requestAnimationFrame(applyScroll);
    });
    wasAtBottomRef.current = true;
    showScrollToBottomRef.current = false;
    setShowScrollToBottom(false);
  }, []);

  const scrollToBottom = scrollListToEnd;

  // While waiting for the assistant, refresh session status (pause/complete without a new msg).
  useEffect(() => {
    if (!showSmartIntakeTyping || id == null) return undefined;
    let cancelled = false;
    const tick = async () => {
      try {
        const data = await getTicketIntakeSession(id);
        if (!cancelled) setIntakeSession(data?.session || null);
      } catch {
        // keep last known session
      }
    };
    const timerId = window.setInterval(tick, 4000);
    return () => {
      cancelled = true;
      window.clearInterval(timerId);
    };
  }, [showSmartIntakeTyping, id]);

  useLayoutEffect(() => {
    if (!showSmartIntakeTyping) return;
    if (!listRef.current) return;
    if (!wasAtBottomRef.current && hasScrolledToEndRef.current) return;
    scrollListToEnd();
  }, [showSmartIntakeTyping, scrollListToEnd]);

  // Handoff: smart-intake complete/paused must NOT lock the owner's compose box.
  // Blocking is only for closed tickets (status 5) without reopen access — never intake status.
  const composeBlockedForOwner = useMemo(
    () =>
      Boolean(
        ticket?.ticket_status === 5 &&
          ticket?.viewer_remote_id != null &&
          Number(ticket.viewer_remote_id) === Number(ticket?.owner?.remote_id) &&
          !ticket?.is_current_user_admin &&
          (ticket?.assignee?.remote_id == null ||
            Number(ticket.viewer_remote_id) !== Number(ticket.assignee.remote_id)) &&
          (ticket?.closed_chat_access
            ? ticket.closed_chat_access.can_open !== true
            : ticket?.can_open === false)
      ),
    [ticket]
  );

  const starterMessageEnabled = online && !composeBlockedForOwner;

  const handleEditLastEditableMessage = useCallback(() => {
    const editableMessage = [...(mergedMessages || [])]
      .reverse()
      .find((message) => isMessageEditableForShortcut(message, currentUserRemoteId, ticket));

    if (!editableMessage) return false;
    handleEditMessage(editableMessage);
    return true;
  }, [mergedMessages, currentUserRemoteId, ticket, handleEditMessage]);

  const dismissNotificationsBanner = useCallback(() => {
    setNotificationsBannerDismissed(true);
    try {
      localStorage.setItem(NOTIFICATIONS_BANNER_STORAGE_KEY, String(Date.now()));
    } catch {
      // ignore
    }
  }, []);

  const dismissSmsNotificationsBanner = useCallback(() => {
    setSmsBannerDismissed(true);
    setShowSmsNotificationsBanner(false);
    try {
      localStorage.setItem(SMS_BANNER_STORAGE_KEY, String(Date.now()));
    } catch {
      // ignore
    }
  }, []);

  const handleDisableSmsNotifications = useCallback(async () => {
    if (smsDisabling) return;
    setSmsDisabling(true);
    try {
      await updateNotificationSettings({ smsNotificationsEnabled: false });
      invalidateSmsOffBannerEligibility();
      rememberSmsBannerEligible(false);
      setShowSmsNotificationsBanner(false);
      dismissSmsNotificationsBanner();
      showSuccessToast("اطلاع‌رسانی پیامکی خاموش شد.");
    } catch {
      showWarningToast("خطا در ذخیره تنظیمات پیامک.");
    } finally {
      setSmsDisabling(false);
    }
  }, [dismissSmsNotificationsBanner, smsDisabling]);

  useEffect(() => {
    if (smsBannerDismissed) {
      setShowSmsNotificationsBanner(false);
      return undefined;
    }

    let cancelled = false;
    resolveSmsOffBannerEligibility()
      .then((eligible) => {
        rememberSmsBannerEligible(eligible);
        if (!cancelled) setShowSmsNotificationsBanner(eligible);
      })
      .catch(() => {
        if (!cancelled) setShowSmsNotificationsBanner(false);
      });

    return () => {
      cancelled = true;
    };
  }, [smsBannerDismissed, smsBannerCheckToken]);

  const handleEnableNotifications = useCallback(() => {
    if (!isNotificationSupported()) {
      showWarningToast("مرورگر شما از نوتیفیکیشن پشتیبانی نمی‌کند.");
      return;
    }
    if (typeof Notification !== "undefined" && Notification.permission === "denied") {
      setNotificationsGuideVariant("blocked");
      setNotificationsGuideOpen(true);
      return;
    }
    setNotificationsGuideVariant("before-prompt");
    setNotificationsGuideOpen(true);
  }, []);

  const handleConfirmEnableNotifications = useCallback(async () => {
    if (notificationsEnabling) return;
    setNotificationsEnabling(true);
    try {
      const result = await enablePushNotifications();
      if (result === "denied") {
        setNotificationsGuideVariant("blocked");
        showWarningToast("اجازه اعلان رد شد. راهنمای فعال‌سازی در مرورگر را بخوانید.");
      } else if (result === "unavailable") {
        setNotificationsGuideOpen(false);
        showWarningToast("پوش نوتیفیکیشن روی سرور فعال نیست.");
      } else if (result === "granted") {
        setNotificationsGuideOpen(false);
        showSuccessToast("اعلان‌ها فعال شد.");
        dismissNotificationsBanner();
        invalidateSmsOffBannerEligibility();
        setSmsBannerCheckToken((token) => token + 1);
      } else if (result === "unsupported") {
        setNotificationsGuideOpen(false);
        showWarningToast("مرورگر شما از نوتیفیکیشن پشتیبانی نمی‌کند.");
      } else {
        setNotificationsGuideOpen(false);
        showWarningToast("فعال‌سازی اعلان انجام نشد. دوباره تلاش کنید.");
      }
    } finally {
      setNotificationsEnabling(false);
    }
  }, [dismissNotificationsBanner, notificationsEnabling]);

  // کاربر assignee است → پرچم برای نمایش دکمه فراخوانی در صفحه پروفایل
  useEffect(() => {
    if (!ticket?.assignee?.remote_id || ticket?.viewer_remote_id == null) return;
    if (Number(ticket.assignee.remote_id) !== Number(ticket.viewer_remote_id)) return;
    setHasAssigneeTicket(true);
  }, [ticket?.assignee?.remote_id, ticket?.viewer_remote_id, setHasAssigneeTicket]);


  // بیپ ریز + نوتیفیکیشن مرورگر هنگام رسیدن پیام جدید از سایر کاربران (فقط پیام‌های واقعاً جدید real-time، نه پیام‌های قدیمی بارگذاری‌شده)
  useEffect(() => {
    if (!messages?.length || currentUserRemoteId == null) return;
    const prevIds = prevSeenMessageIdsRef.current;
    const ids = new Set((messages || []).map((m) => m.id).filter(Boolean));
    const getTimestamp = (m) => new Date(m?.created_at ?? m?.createdAt ?? 0).getTime();
    if (prevIds.size === 0) {
      prevSeenMessageIdsRef.current = ids;
      prevNewestTimestampRef.current = Math.max(...(messages || []).map(getTimestamp), 0);
      return;
    }
    const newFromOthers = (messages || []).filter(
      (m) => m.id && !prevIds.has(m.id) && !isMessageFromCurrentUser(m, currentUserRemoteId)
    );
    if (newFromOthers.length > 0) {
      const maxNewTs = Math.max(...newFromOthers.map(getTimestamp));
      const prevNewest = prevNewestTimestampRef.current;
      // فقط وقتی بیپ بزن که پیام‌های جدید واقعاً از قبل جدیدتر باشند (real-time)، نه بارگذاری پیام‌های قدیمی
      if (maxNewTs > prevNewest) {
        const now = Date.now();
        if (now - lastBeepTimeRef.current >= BEEP_THROTTLE_MS) {
          lastBeepTimeRef.current = now;
          playNewMessageBeep();
        }
      }

      const isTabHidden =
        typeof document !== "undefined" && document.visibilityState !== "visible";
      if (isTabHidden && isNotificationSupported()) {
        const latestMsg = newFromOthers[newFromOthers.length - 1];
        const senderName = buildSenderTitleFromMessage(latestMsg);
        const body = getMessagePreviewFromMessage(latestMsg) || "پیام جدید";
        const title =
          ticket?.title?.trim() || ticket?.subject?.trim() || "پیام جدید";
        const iconRaw =
          latestMsg?.user?.remote_id != null
            ? getPazireshAvatarUrl(latestMsg.user.remote_id)
            : latestMsg?.user?.avatar || undefined;
        const icon =
          iconRaw != null ? withPazireshAvatarThumbParam(iconRaw) : undefined;

        showBrowserNotification({
          title,
          body,
          senderName,
          ticketId: id,
          icon,
          onClick: () => {
            navigate(`/chats/${id}`);
          },
        });
      }
    }
    prevSeenMessageIdsRef.current = ids;
    prevNewestTimestampRef.current = Math.max(
      ...(messages || []).map(getTimestamp),
      prevNewestTimestampRef.current
    );
  }, [messages, currentUserRemoteId, id, ticket, navigate]);

  // ریست وضعیت اسکرول/نمایش هنگام تغییر گفت‌وگو — باید layout effect باشد و «قبل از»
  // افکت اسکرول/reveal تعریف شود؛ وگرنه وقتی پیام‌ها از کش در همان رندر اول موجودند،
  // این ریست بعد از reveal اجرا می‌شود و messagesRevealed را false می‌کند و چون
  // mergedMessages دیگر تغییر نمی‌کند، لیست برای همیشه با opacity:0 مخفی می‌ماند.
  useLayoutEffect(() => {
    if (id) {
      clearTicketPushNotifications(id);
      hasScrolledToEndRef.current = false;
      prevMessageCountRef.current = 0;
      prevStagedMessageKeyRef.current = null;
      prevSeenMessageIdsRef.current = new Set();
      prevNewestTimestampRef.current = 0;
      wasAtBottomRef.current = true;
      preserveScrollUntilRef.current = 0;
      pinBottomUntilRef.current = Date.now() + 1000;
      userMovedListRef.current = false;
      placeAtDividerRef.current = null;
      placedBeforeServerRef.current = null;
      setOpenHoldExpired(false);
      setMessagesRevealed(false);
      setVisibleCount(MESSAGES_RENDER_CHUNK);
      setBetaUnreadAnchor(null);
      setBetaNewBelow({ count: 0, firstKey: null });
    }
  }, [id]);

  // the chat's row as the list last saw it, read in the render that opens the chat: marking it read
  // zeroes the count, and the divider still needs it
  const openListRow = useMemo(() => readListRow(routeTicketId), [routeTicketId]);

  useEffect(() => {
    if (!id) return undefined;
    const timer = setTimeout(() => setOpenHoldExpired(true), OPEN_HOLD_MS);
    return () => clearTimeout(timer);
  }, [id]);

  const clearDeepLinkParam = useCallback(() => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete("m");
        return next;
      },
      { replace: true }
    );
  }, [setSearchParams]);

  // اسکرول فوری با useLayoutEffect (قبل از paint)
  // وقتی: اولین بار لود، یا پیام از کاربر فعلی، یا (پیام از دیگران + کاربر در انتها بود)
  useLayoutEffect(() => {
    if (!routeTicketId) return;
    if (ticket?.id != null && Number(ticket.id) !== routeTicketId) return;

    const len = mergedMessages?.length ?? 0;
    const prevLen = prevMessageCountRef.current;

    if (loadingOlderFromScrollRef.current) return;
    if (Date.now() < preserveScrollUntilRef.current) return;

    const lastKnown = messages?.[messages.length - 1]?.id ?? null;
    // the first placement could not wait for the server, and the server brought new messages:
    // while nobody has touched the list, place it again with the real data
    if (ticketSettled && placedBeforeServerRef.current) {
      const placedOn = placedBeforeServerRef.current.lastKnown;
      placedBeforeServerRef.current = null;
      if (lastKnown !== placedOn && !userMovedListRef.current) hasScrolledToEndRef.current = false;
    }

    const isFirstLoad = !hasScrolledToEndRef.current;

    // ?m=: the message itself is the first placement, not the end of the list or the divider
    if (isFirstLoad && deepLinkMessageId) {
      const all = mergedMessages || [];
      const deepIdx = all.findIndex((m) => String(m.id) === String(deepLinkMessageId));
      if (deepIdx >= 0 && len - deepIdx > visibleCount) {
        setVisibleCount(len - deepIdx + 10);
        return;
      }
      const el = listRef.current;
      const target = deepIdx >= 0 && el ? el.querySelector(`[data-message-id="${deepLinkMessageId}"]`) : null;
      if (target) {
        hasScrolledToEndRef.current = true;
        pinBottomUntilRef.current = 0;
        wasAtBottomRef.current = false;
        prevMessageCountRef.current = len;
        const box = target.getBoundingClientRect();
        const top = box.top - el.getBoundingClientRect().top + el.scrollTop;
        el.scrollTop = Math.max(0, top - (el.clientHeight - box.height) / 2);
        setMessagesRevealed(true);
        return;
      }
      if (!ticketSettled) return;
      // not in this chat's latest messages: open it the normal way instead of waiting on nothing
      clearDeepLinkParam();
      return;
    }

    // the copy on the device may be behind the list row: wait for the server (or the short limit)
    // and decide on real data, so the chat never opens on old messages and jumps
    if (
      isFirstLoad &&
      len > 0 &&
      !ticketSettled &&
      !openHoldExpired &&
      (currentUserRemoteId == null || !listRowMatches(openListRow, ticket, mergedMessages))
    ) {
      return;
    }
    if (isFirstLoad && len > 0 && !ticketSettled) placedBeforeServerRef.current = { lastKnown };

    const hasNewMessages = len > prevLen;
    const newMessages = hasNewMessages ? (mergedMessages || []).slice(prevLen) : [];
    const newFromCurrentUser = newMessages.some((m) => isMessageFromCurrentUser(m, currentUserRemoteId));
    const newFromOthers = newMessages.some((m) => !isMessageFromCurrentUser(m, currentUserRemoteId));

    const stagedKeys = stagedMessages.map((m) => getMessageKey(m)).join("|");
    const newestStaged = stagedMessages.length ? stagedMessages[stagedMessages.length - 1] : null;
    const hasNewStagedFromMe =
      stagedKeys !== prevStagedMessageKeyRef.current &&
      newestStaged != null &&
      isMessageFromCurrentUser(newestStaged, currentUserRemoteId);
    prevStagedMessageKeyRef.current = stagedKeys;

    const shouldScrollToEnd =
      !deepLinkMessageId &&
      (isFirstLoad ||
        newFromCurrentUser ||
        hasNewStagedFromMe ||
        (newFromOthers && wasAtBottomRef.current));

    prevMessageCountRef.current = len;

    // کادر تازه (beta): پیام تازه از دیگران وقتی کاربر پایین صفحه نیست — شمرده می‌شود
    if (!isFirstLoad && newFromOthers && !shouldScrollToEnd) {
      const fromOthers = newMessages.filter((m) => !isMessageFromCurrentUser(m, currentUserRemoteId));
      setBetaNewBelow((prev) => ({
        count: prev.count + fromOthers.length,
        firstKey: prev.firstKey ?? (fromOthers[0]?.id ?? fromOthers[0]?._messageKey ?? null),
      }));
    }

    // کادر تازه (beta): بار اول، اگر پیام خوانده‌نشده هست، صفحه از اولینش باز می‌شود
    // (on a copy that is behind the server there is no telling; it is placed again when the server answers)
    if (
      isFirstLoad &&
      len > 0 &&
      !deepLinkMessageId &&
      listRef.current &&
      (ticketSettled || listRowMatches(openListRow, ticket, mergedMessages))
    ) {
      const all = mergedMessages || [];
      // the row is out of date when a newer message is already here: its count says nothing then
      const rowLast = new Date(openListRow?.last_message_created_at ?? 0).getTime();
      const rowOutdated = !!rowLast && newestMessageTime(all) > rowLast;
      const unreadSource = !openListRow ? ticket : rowOutdated ? null : openListRow;
      const rawUnread = unreadSource?.unread_count;
      const serverUnread = rawUnread != null && Number.isFinite(Number(rawUnread)) ? Math.max(0, Number(rawUnread)) : null;
      const firstIdx = findFirstUnreadIndex(all, currentUserRemoteId, serverUnread);
      // read_at پیام‌های قدیمی خالی مانده و گاهی کل گفت‌وگو «خوانده‌نشده» دیده می‌شود.
      // آن‌وقت لنگر بالای پیام‌های نمایش‌داده می‌افتد، بارگذاری پیام‌های قدیمی‌تر را
      // پشت‌سرهم راه می‌اندازد و صفحه هنگ می‌کند. فقط وقتی لنگر می‌گیریم که چند پیام
      // تازه‌ی آخر باشد، وگرنه مثل قبل به پایین می‌رویم.
      const unreadTail = firstIdx >= 0 ? all.length - firstIdx : 0;
      const anchorUsable = unreadTail > 0 && unreadTail <= (serverUnread != null ? 50 : 20) && unreadTail < all.length;
      const anchorMsg = anchorUsable ? all[firstIdx] : null;
      const anchorKey = anchorMsg ? (anchorMsg.id ?? anchorMsg._messageKey) : null;
      const anchorEl = anchorKey != null
        ? listRef.current.querySelector(`[data-message-id="${anchorKey}"]`)
        : null;
      if (anchorEl) {
        // the divider goes in with this state; the list is placed right after that commit, still hidden
        const count = all.slice(firstIdx).filter((m) => !m.system && !isMessageFromCurrentUser(m, currentUserRemoteId)).length;
        hasScrolledToEndRef.current = true;
        setBetaUnreadAnchor({ ticketId: routeTicketId, key: anchorKey, count });
        return;
      }
    }

    // جای خواندنِ دفعه‌ی قبل (اگر پیام تازه‌ی خوانده‌نشده نبود)
    if (isFirstLoad && len > 0 && !deepLinkMessageId && listRef.current) {
      const saved = readChatScroll(routeTicketId);
      const el = listRef.current;
      const target = saved ? el.querySelector(`[data-message-id="${CSS.escape(saved.key)}"]`) : null;
      if (target) {
        hasScrolledToEndRef.current = true;
        pinBottomUntilRef.current = 0;
        const place = () => {
          const t = el.querySelector(`[data-message-id="${CSS.escape(saved.key)}"]`);
          if (!t) return;
          const listTop = el.getBoundingClientRect().top + 72;
          el.scrollTop += t.getBoundingClientRect().top - listTop - saved.offset;
        };
        place();
        requestAnimationFrame(() => {
          place();
          requestAnimationFrame(place);
        });
        wasAtBottomRef.current = false;
        setMessagesRevealed(true);
        return;
      }
    }

    if (len > 0 && shouldScrollToEnd && listRef.current) {
      const composeInput = composeRef.current?.querySelector(".reply-form__input");
      const hadComposeFocus =
        composeInput && document.activeElement === composeInput;
      hasScrolledToEndRef.current = true;
      scrollListToEnd();
      if (hadComposeFocus) {
        scheduleComposeFocus({ current: composeInput });
      }
      setMessagesRevealed(true);
    } else if (len > 0) {
      setMessagesRevealed(true);
    }
  }, [
    mergedMessages,
    stagedMessages,
    currentUserRemoteId,
    routeTicketId,
    ticket?.id,
    deepLinkMessageId,
    visibleMessages.length,
    visibleCount,
    loading,
    scrollListToEnd,
    ticketSettled,
    openHoldExpired,
    openListRow,
    ticket,
    clearDeepLinkParam,
  ]);

  // the divider is in the page now: place it under the top bar, measured, then show the list. Telegram
  // opens right here, so anything growing above it (a photo, a call row) puts it back until the user scrolls
  useLayoutEffect(() => {
    const el = listRef.current;
    if (!el || !betaUnreadAnchor || betaUnreadAnchor.ticketId !== routeTicketId) return undefined;
    const overlayHeight = () => (topOverlayRef.current?.getBoundingClientRect().height ?? 72) + 4;
    const place = () => {
      if (placeAtDividerRef.current !== place || userMovedListRef.current) return;
      if (loadingOlderFromScrollRef.current) return;
      const target = el.querySelector("[data-unread-divider]");
      if (!target) return;
      const top = target.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop;
      const wanted = top - overlayHeight();
      const end = el.scrollHeight - el.clientHeight;
      // مثل تلگرام: اگر اولین پیام خوانده‌نشده در پایینِ گفت‌وگو هم دیده می‌شود، همان پایین باز کن
      el.scrollTop = Math.max(0, Math.min(wanted, end));
      wasAtBottomRef.current = wanted >= end;
    };
    placeAtDividerRef.current = place;
    pinBottomUntilRef.current = 0;
    place();
    setMessagesRevealed(true);
    const ro = new ResizeObserver(place);
    ro.observe(el);
    if (listContentRef.current) ro.observe(listContentRef.current);
    if (topOverlayRef.current) ro.observe(topOverlayRef.current);
    return () => ro.disconnect();
  }, [betaUnreadAnchor, routeTicketId]);

  // scrolling by hand ends everything that keeps the list in place by itself
  useEffect(() => {
    const el = listRef.current;
    if (!el) return undefined;
    const onUserMove = () => {
      userMovedListRef.current = true;
      pinBottomUntilRef.current = 0;
      placeAtDividerRef.current = null;
    };
    el.addEventListener("touchmove", onUserMove, { passive: true });
    el.addEventListener("wheel", onUserMove, { passive: true });
    return () => {
      el.removeEventListener("touchmove", onUserMove);
      el.removeEventListener("wheel", onUserMove);
    };
  }, [id, !ticket]);

  // هنگام باز شدن گفت‌وگو، تا چند ثانیه با تغییر ارتفاع (تصویر، compose) پایین لیست ثابت بماند
  useLayoutEffect(() => {
    if (!routeTicketId || deepLinkMessageId) return;
    const el = listRef.current;
    if (!el) return;

    const pinIfNeeded = () => {
      if (placeAtDividerRef.current) return;
      // مثل تلگرام: تا وقتی کاربر خودش بالا نرفته، با دیر رسیدنِ عکس و پیش‌نمایش لینک و ردیف
      // پاسخ‌های سریع هم پایین بمان — نه فقط یک ثانیه‌ی اولِ باز شدن.
      const stillPinned = Date.now() <= pinBottomUntilRef.current;
      if (!stillPinned && !wasAtBottomRef.current) return;
      if (loadingOlderFromScrollRef.current || Date.now() < preserveScrollUntilRef.current) return;
      el.scrollTop = Math.max(0, el.scrollHeight - el.clientHeight);
      wasAtBottomRef.current = true;
      showScrollToBottomRef.current = false;
      setShowScrollToBottom(false);
    };

    pinIfNeeded();

    // the whole content, not only .message-list: the tip, the referral link and the typing row grow it too
    const ro = new ResizeObserver(() => pinIfNeeded());
    if (listContentRef.current) ro.observe(listContentRef.current);
    ro.observe(el);

    return () => ro.disconnect();
  }, [routeTicketId, deepLinkMessageId, id, visibleMessages.length, mergedMessages.length, !ticket]);

  useEffect(() => {
    setQuotedMessage(null);
    setStagedMessages([]);
    setStarterError(null);
    setEditingMessage(null);
    setEditingMessageId(null);
    setEditingMessageError(null);
    setEditorText("");
    pendingQuoteByMatchKeyRef.current.clear();
    pendingSendIdByRealIdRef.current.clear();
  }, [id]);

  // Restore in-flight / failed voice sends from the global queue (IndexedDB + memory).
  useEffect(() => {
    if (!id) return undefined;
    let cancelled = false;

    (async () => {
      const jobs = await getPendingVoiceJobsForTicket(id);
      if (cancelled || !jobs.length) return;
      const restored = jobs
        .map((job) => buildStagedFromPendingVoiceJob(job, currentUserRemoteId))
        .filter(Boolean)
        .map((staged) => ({ ...staged, _messageKey: getMessageKey(staged) }));
      if (cancelled || !restored.length) return;

      setStagedMessages((prev) => {
        const next = [...prev];
        for (const staged of restored) {
          const idx = next.findIndex((m) => isSameStagedMessage(m, staged));
          if (idx >= 0) {
            next[idx] = {
              ...next[idx],
              status: staged.status,
              _uploadProgress: staged._uploadProgress,
              _errorMessage: staged._errorMessage,
            };
          } else {
            next.push(staged);
          }
        }
        next.sort(
          (a, b) =>
            new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime()
        );
        return next;
      });
    })();

    return () => {
      cancelled = true;
    };
  }, [id, currentUserRemoteId]);

  useEffect(() => {
    if (!id) return undefined;
    return subscribePendingSends((event) => {
      if (event?.ticketId != null && String(event.ticketId) !== String(id)) return;

      const patchById = (updater) => {
        setStagedMessages((prev) => {
          const idx = prev.findIndex(
            (m) => m._clientSendId === event.id || m._pendingSendId === event.id
          );
          if (idx < 0) return prev;
          const next = [...prev];
          next[idx] = updater(next[idx]);
          return next;
        });
      };

      if (event.type === "progress" || event.type === "status") {
        patchById((prev) => ({
          ...prev,
          status: event.status === "failed" ? "failed" : "sending",
          _uploadProgress:
            typeof event.progress === "number" ? event.progress : prev._uploadProgress,
          _errorMessage: event.errorMessage || prev._errorMessage || null,
        }));
        return;
      }

      if (event.type === "failed") {
        patchById((prev) => ({
          ...prev,
          status: "failed",
          _errorMessage: event.errorMessage || prev._errorMessage || null,
        }));
        return;
      }

      if (event.type === "sent") {
        patchById((prev) => ({
          ...prev,
          status: "sent",
          _uploadProgress: 100,
        }));
        return;
      }

      if (event.type === "cancelled") {
        setStagedMessages((prev) => {
          const removed = prev.find(
            (m) => m._clientSendId === event.id || m._pendingSendId === event.id
          );
          if (removed) revokeStagedBlobUrls(removed);
          return prev.filter(
            (m) => m._clientSendId !== event.id && m._pendingSendId !== event.id
          );
        });
      }
    });
  }, [id]);


  const addStagedMessage = useCallback((message) => {
    const lastRealTs = (messages || []).reduce((max, m) => {
      const t = new Date(m?.created_at ?? m?.createdAt ?? 0).getTime();
      return Number.isFinite(t) ? Math.max(max, t) : max;
    }, 0);
    let returnedKey = null;
    setStagedMessages((prev) => {
      const prevLastTs = prev.reduce((max, m) => {
        const t = new Date(m?.created_at ?? m?.createdAt ?? 0).getTime();
        return Number.isFinite(t) ? Math.max(max, t) : max;
      }, lastRealTs);
      const created_at = new Date(Math.max(Date.now(), prevLastTs + 1)).toISOString();
      const staged = {
        ...message,
        created_at,
        _messageKey: getMessageKey({ ...message, created_at }),
      };
      returnedKey = staged._messageKey;
      const existingIdx = prev.findIndex((m) => isSameStagedMessage(m, staged));
      if (existingIdx >= 0) {
        const next = [...prev];
        next[existingIdx] = { ...next[existingIdx], ...staged };
        returnedKey = next[existingIdx]._messageKey;
        return next;
      }
      return [...prev, staged];
    });
    setVisibleCount((c) => Math.max(c, (messages?.length || 0) + 1));
    return returnedKey;
  }, [messages]);

  const updateStagedMessage = useCallback((keyOrId, updates) => {
    setStagedMessages((prev) => {
      const idx = findStagedIndex(prev, keyOrId);
      if (idx < 0) return prev;
      const next = [...prev];
      next[idx] = { ...next[idx], ...updates };
      return next;
    });
  }, []);

  const clearStagedMessage = useCallback((keyOrId) => {
    setStagedMessages((prev) => {
      if (!prev.length) return prev;
      const idx = findStagedIndex(prev, keyOrId ?? null);
      if (idx < 0) return prev;
      const removed = prev[idx];
      if (removed._clientSendId) releaseOutboundSend(removed._clientSendId);
      revokeStagedBlobUrls(removed);
      return prev.filter((_, i) => i !== idx);
    });
  }, []);

  // وقتی پیام واقعی رسید، staged متناظر را پاک کن
  useEffect(() => {
    setStagedMessages((prev) => {
      if (!prev.length) return prev;
      const real = messages || [];
      let changed = false;
      const next = [];
      for (const staged of prev) {
        const match = real.find((r) => isStagedMatch(r, staged));
        if (match) {
          if (staged._clientSendId && match.id != null) {
            pendingSendIdByRealIdRef.current.set(match.id, staged._clientSendId);
          }
          changed = true;
          continue;
        }
        next.push(staged);
      }
      return changed ? next : prev;
    });
  }, [messages]);

  // بعد از اینکه پیام‌های قدیمی‌تر اضافه شدند (گسترش پنجره‌ی محلی یا prepend از سرور)،
  // اسکرول را قبل از paint طوری جبران کن که همان پیام قبلی در دید کاربر باقی بماند.
  useLayoutEffect(() => {
    if (!loadingOlderFromScrollRef.current) return;
    const el = listRef.current;
    if (!el) return;

    const prevHeight = prevScrollHeightRef.current || 0;
    const prevTop = prevScrollTopRef.current || 0;
    const newHeight = el.scrollHeight;
    const diff = newHeight - prevHeight;

    el.scrollTop = prevTop + diff;
    loadingOlderFromScrollRef.current = false;
  }, [visibleMessages]);

  const handleScroll = useCallback(
    (e) => {
      const el = e.currentTarget;
      if (!el) return;

      if (!isListScrollingRef.current) {
        isListScrollingRef.current = true;
        setIsListScrolling(true);
      }
      if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current);
      scrollTimeoutRef.current = setTimeout(() => {
        isListScrollingRef.current = false;
        setIsListScrolling(false);
        scrollTimeoutRef.current = null;
      }, 1200);

      // نمایش دکمه «برو به پایین» وقتی کاربر در ۱۰٪ پایین نیست
      const { scrollTop, scrollHeight, clientHeight } = el;
      const atBottom = scrollTop + clientHeight >= scrollHeight * 0.9;
      wasAtBottomRef.current = scrollTop + clientHeight >= scrollHeight - 2;
      // جای خواندن را برای دفعه‌ی بعد نگه دار (کمی بعد از ایستادنِ اسکرول)
      if (scrollMemoryTimerRef.current) clearTimeout(scrollMemoryTimerRef.current);
      const memTicketId = routeTicketIdRef.current;
      scrollMemoryTimerRef.current = setTimeout(() => {
        scrollMemoryTimerRef.current = null;
        if (memTicketId == null || memTicketId !== routeTicketIdRef.current || !hasScrolledToEndRef.current) return;
        if (el.scrollTop + el.clientHeight >= el.scrollHeight - 24) {
          clearChatScroll(memTicketId);
          return;
        }
        const top = findTopVisibleMessage(el, 72);
        if (top) saveChatScroll(memTicketId, top.key, top.offset);
      }, 400);
      if (wasAtBottomRef.current) {
        setBetaNewBelow((prev) => (prev.count ? { count: 0, firstKey: null } : prev));
      }
      const nextShowScrollToBottom = !atBottom;
      if (showScrollToBottomRef.current !== nextShowScrollToBottom) {
        showScrollToBottomRef.current = nextShowScrollToBottom;
        setShowScrollToBottom(nextShowScrollToBottom);
      }

      // اگر نزدیک بالای لیست رسیدیم: اول پیام‌های لودشده ولی رندرنشده را نشان بده،
      // بعد سراغ pagination سرور برو.
      if (el.scrollTop <= 40 && !loadingOlderFromScrollRef.current) {
        const hasHiddenLocal = mergedMessages.length > visibleCount;
        if (hasHiddenLocal) {
          loadingOlderFromScrollRef.current = true;
          prevScrollHeightRef.current = el.scrollHeight;
          prevScrollTopRef.current = el.scrollTop;
          setVisibleCount((c) => c + MESSAGES_RENDER_CHUNK);
        } else if (hasOlder && !loadingOlder) {
          loadingOlderFromScrollRef.current = true;
          prevScrollHeightRef.current = el.scrollHeight;
          prevScrollTopRef.current = el.scrollTop;
          // nothing came (failed or the end): no new messages will release this, and it blocks the
          // reveal, the pin and the next load. When messages came, the layout effect above releases it.
          Promise.resolve(loadOlderMessages()).then((added) => {
            if (!added) loadingOlderFromScrollRef.current = false;
          });
        }
      }
    },
    [hasOlder, loadingOlder, loadOlderMessages, mergedMessages.length, visibleCount]
  );

  const handleRetryMessage = useCallback((retryData) => {
    const pendingId = retryData?._pendingSendId || retryData?._clientSendId;
    if (pendingId) {
      setStagedMessages((prev) => {
        const idx = findStagedIndex(prev, pendingId);
        if (idx < 0) return prev;
        const next = [...prev];
        next[idx] = {
          ...next[idx],
          status: "sending",
          _errorMessage: null,
          _uploadProgress: 0,
        };
        return next;
      });
      void retryPendingSend(pendingId);
      return;
    }
    replyFormRetryRef.current?.(retryData);
  }, []);

  const handleCancelUpload = useCallback((sendId, fileIndex) => {
    // لغو یک فایل: پیام می‌ماند و ReplyForm تصمیم می‌گیرد (اگر فایلی نماند، کل ارسال لغو می‌شود)
    if (sendId && typeof fileIndex === "number") {
      replyFormCancelUploadRef.current?.(sendId, fileIndex);
      return;
    }
    if (sendId) {
      void cancelPendingSend(sendId);
      setStagedMessages((prev) => {
        const removed = prev.find(
          (m) => m._clientSendId === sendId || m._pendingSendId === sendId
        );
        if (removed) {
          if (removed._clientSendId) releaseOutboundSend(removed._clientSendId);
          revokeStagedBlobUrls(removed);
        }
        return prev.filter(
          (m) => m._clientSendId !== sendId && m._pendingSendId !== sendId
        );
      });
    }
    replyFormCancelUploadRef.current?.(sendId);
  }, []);

  const handleSendStarterMessage = useCallback(async () => {
    if (!id || starterSending || !starterMessageEnabled) return;

    const content = buildStarterMessageContent(currentUserDisplayName);
    const retryData = {
      content,
      files: [],
      blobToSend: null,
      quotedMessage: null,
    };

    setStarterSending(true);
    setStarterError(null);

    addStagedMessage({
      isOptimistic: true,
      status: "sending",
      body: content,
      created_at: new Date().toISOString(),
      contentHash: simpleHash(content),
      user: {
        remote_id: currentUserRemoteId,
        full_name: currentUserDisplayName,
      },
      is_current_user_owner: true,
      attachments: [],
      system: null,
      quoted_message: null,
      _retryData: retryData,
      _uploadProgress: 0,
    });

    scrollToBottom();

    try {
      const res = await fetch(getApiUrl(`/tickets/${id}`), {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        const errMsg = toUserMessage(data?.message, "ارسال پیام ناموفق بود.");
        clearStagedMessage();
        setStarterError(errMsg);
        showErrorToast(errMsg);
        return;
      }
      setStarterError(null);
      updateStagedMessage(null, { status: "sent" });
      await refetchTicket();
      scrollToBottom();
    } catch {
      const errMsg = "ارتباط با سرور برقرار نشد.";
      clearStagedMessage();
      setStarterError(errMsg);
      showErrorToast(errMsg);
    } finally {
      setStarterSending(false);
    }
  }, [
    id,
    starterSending,
    starterMessageEnabled,
    currentUserDisplayName,
    currentUserRemoteId,
    addStagedMessage,
    updateStagedMessage,
    clearStagedMessage,
    refetchTicket,
    scrollToBottom,
  ]);

  useLayoutEffect(() => {
    if (!hasScrolledToEndRef.current) return;
    const el = listRef.current;
    if (!el || !messages?.length) return;
    const { scrollTop, scrollHeight, clientHeight } = el;
    const atBottom = scrollTop + clientHeight >= scrollHeight * 0.9;
    showScrollToBottomRef.current = !atBottom;
    setShowScrollToBottom(!atBottom);
  }, [messages]);

  useEffect(() => () => {
    if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current);
  }, []);

  // در ته فهرست محو پایین برداشته می‌شود (کلاس روی خود عنصر، بدون رندر دوباره)
  useEffect(() => {
    if (!betaCompactTopEnabled) return undefined;
    const el = listRef.current;
    if (!el) return undefined;
    const update = () => {
      const atEnd = el.scrollHeight - el.scrollTop - el.clientHeight <= 2;
      el.classList.toggle("chat-page__list--at-end", atEnd);
    };
    update();
    el.addEventListener("scroll", update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => {
      el.removeEventListener("scroll", update);
      ro.disconnect();
    };
  }, [id, messages?.length]);

  // measured before the first paint: the list's padding is right in the first frame (it used to
  // paint with the 120px default and then move the messages)
  useLayoutEffect(() => {
    const el = composeRef.current;
    if (!el) return;
    const updateHeight = () => {
      // Telegram: selecting messages swaps the composer for the selection bar without moving the
      // chat — the list keeps the composer's space while selecting
      if (selectionModeRef.current) return;
      const h = el.getBoundingClientRect().height;
      setComposeHeight((prev) => {
        const next = Math.max(80, Math.ceil(h) + 4);
        return next === prev ? prev : next;
      });
    };
    const ro = new ResizeObserver(updateHeight);
    ro.observe(el);
    updateHeight();
    return () => ro.disconnect();
  }, [
    id,
    // the first frame of a chat not on the device is the skeleton: the composer only exists after it,
    // and without this it was never measured and the list kept the default 120px under a taller composer
    !ticket,
    ticket?.can_open,
    ticket?.reopen_request_pending,
    online,
    tagsIslandCollapsed,
    showEasybookPaidInHeader,
    showQuickChatInChat,
    showMarhamInChat,
  ]);

  // وقتی نوار اتچمنت/quote فرم compose بلندتر می‌شود، padding لیست عوض می‌شود؛
  // بدون اسکرول مجدد، متن آخرین پیام زیر فرم پاسخ می‌رود.
  useLayoutEffect(() => {
    const prev = prevComposeHeightRef.current;
    prevComposeHeightRef.current = composeHeight;
    if (composeHeight <= prev + 4) return;
    // اگر کاربر بالاتر مشغول خواندن است، صفحه را زیر پایش جابه‌جا نکن
    if (!wasAtBottomRef.current && hasScrolledToEndRef.current) return;

    const el = listRef.current;
    if (!el) return;

    const scrollToEnd = () => {
      el.scrollTop = el.scrollHeight - el.clientHeight;
    };

    scrollToEnd();
    requestAnimationFrame(() => {
      scrollToEnd();
      requestAnimationFrame(scrollToEnd);
    });
    wasAtBottomRef.current = true;
    setShowScrollToBottom(false);
  }, [composeHeight]);

  useEffect(() => {
    const handleKeyboardViewport = (event) => {
      if (!event.detail?.open) return;
      const active = document.activeElement;
      if (!active || active.tagName !== "TEXTAREA") return;
      if (!composeRef.current?.contains(active)) return;
      scrollWhenKeyboardSettles(scrollToBottom);
    };
    window.addEventListener("hami:keyboard-viewport", handleKeyboardViewport);
    return () => window.removeEventListener("hami:keyboard-viewport", handleKeyboardViewport);
  }, [scrollToBottom]);

  useEffect(() => {
    if (!isIOSDevice()) return undefined;

    let cleanupKeyboardScroll = null;

    const handleFocusIn = (event) => {
      if (event.target.tagName !== "TEXTAREA") return;
      if (!composeRef.current?.contains(event.target)) return;

      if (cleanupKeyboardScroll) {
        cleanupKeyboardScroll();
        cleanupKeyboardScroll = null;
      }
      cleanupKeyboardScroll = scrollWhenKeyboardSettles(scrollToBottom);
    };

    document.addEventListener("focusin", handleFocusIn, true);
    return () => {
      document.removeEventListener("focusin", handleFocusIn, true);
      cleanupKeyboardScroll?.();
    };
  }, [scrollToBottom]);

  useEffect(() => {
    // Android: useViewportHeight already sets --viewport-height from innerHeight.
    // Writing visualViewport.height/offsetTop onto the fixed chat shell collapses it
    // into a thin mid-screen band on Samsung Internet / Chrome Android (esp. zoom).
    if (!isIOSDevice()) {
      chatPageRef.current?.style.removeProperty("--viewport-height");
      chatPageRef.current?.style.removeProperty("--viewport-offset-top");
      return undefined;
    }

    const vv = window.visualViewport;
    if (!vv) return undefined;

    let rafId = null;
    let pollingId = null;
    let lastH = 0;
    let lastOffsetTop = 0;

    const applyViewport = () => {
      // iOS Safari: visualViewport.height shrinks when the keyboard opens,
      // while window.innerHeight stays at the full layout-viewport height.
      // Using innerHeight here makes the fixed chat shell extend behind the
      // keyboard, hiding the compose and leaving a scrollable "empty space"
      // below it. vv.height is the authoritative visible area — polling
      // below compensates for the brief lag during keyboard animation.
      const h = Math.round(vv.height);
      // iOS Safari pans the visual viewport when the keyboard opens — keep offsetTop.
      const offsetTop = Math.round(vv.offsetTop ?? 0);
      const changed = h !== lastH || offsetTop !== lastOffsetTop;
      if (chatPageRef.current && changed) {
        lastH = h;
        lastOffsetTop = offsetTop;
        chatPageRef.current.style.setProperty("--viewport-height", `${h}px`);
        chatPageRef.current.style.setProperty("--viewport-offset-top", `${offsetTop}px`);
      }
      return changed;
    };

    const onViewportChange = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(applyViewport);
    };

    // Poll until vv.height/offsetTop actually stop changing, instead of a fixed
    // timeout. The iOS keyboard-open/close animation duration is highly variable
    // (well under a second to several seconds, worse on the first keyboard open
    // in a session) — a fixed cutoff can stop polling on a stale mid-animation
    // value, leaving the chat shell mispositioned until the next focus/blur.
    const startPolling = () => {
      let attempts = 0;
      let stableTicks = 0;
      clearInterval(pollingId);
      pollingId = setInterval(() => {
        const changed = applyViewport();
        attempts++;
        stableTicks = changed ? 0 : stableTicks + 1;
        // Require at least 500ms (10 ticks) before allowing an early stop —
        // the keyboard animation can start a beat after focus fires, and a
        // few no-op ticks before it starts must not look like "settled".
        // Otherwise: settled once stable for 300ms (6 ticks), or a 6s safety cap.
        const settled = attempts >= 10 && stableTicks >= 6;
        if (settled || attempts >= 120) clearInterval(pollingId);
      }, 50);
    };

    const onFocusIn = (e) => {
      if (e.target.tagName !== "TEXTAREA") return;
      startPolling();
    };

    const onFocusOut = (e) => {
      if (e.target.tagName !== "TEXTAREA") return;
      clearInterval(pollingId);
      // poll after keyboard closes too
      startPolling();
    };

    // iOS: lock body scroll while the chat page is mounted. Without this,
    // Safari pans the visual viewport inside the taller layout viewport and
    // the user sees an "empty space" below the fixed chat shell when
    // scrolling down with the keyboard open.
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";

    vv.addEventListener("resize", onViewportChange, { passive: true });
    vv.addEventListener("scroll", onViewportChange, { passive: true });
    window.addEventListener("resize", onViewportChange, { passive: true });
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", onFocusOut);
    applyViewport();

    return () => {
      vv.removeEventListener("resize", onViewportChange);
      vv.removeEventListener("scroll", onViewportChange);
      window.removeEventListener("resize", onViewportChange);
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusout", onFocusOut);
      clearInterval(pollingId);
      if (rafId) cancelAnimationFrame(rafId);
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
      chatPageRef.current?.style.removeProperty("--viewport-height");
      chatPageRef.current?.style.removeProperty("--viewport-offset-top");
    };
  }, []);

  useLayoutEffect(() => {
    const el = topOverlayRef.current;
    if (!el) return;
    const updateHeight = () => {
      const h = el.getBoundingClientRect().height;
      setTopOverlayHeight((prev) => {
        const next = Math.max(56, Math.ceil(h) + 2);
        return next === prev ? prev : next;
      });
    };
    const ro = new ResizeObserver(updateHeight);
    ro.observe(el);
    updateHeight();
    return () => ro.disconnect();
  }, [id, deleteError, notificationsBannerDismissed, ticket?.id, loading]);

  // تنظیم عنوان صفحه براساس عنوان گفت‌وگو
  useEffect(() => {
    const title = ticket
      ? formatChatPageTitle(ticket.title || `گفت‌وگو #${id}`)
      : APP_BASE_TITLE;
    setDocumentTitle(title);
    return () => setDocumentTitle(APP_BASE_TITLE);
  }, [ticket?.id, ticket?.title, id]);

  if (!id) {
    return (
      <div
        className="chat-page chat-page--empty flex h-[var(--viewport-height,100dvh)] min-h-0 items-center justify-center p-4 text-center [@media(max-width:319px)]:h-full [@media(max-width:319px)]:min-h-full"
        dir="rtl"
      >
        <ErrorState
          status={400}
          message="شناسه چت را در آدرس وارد کنید. مثال: /chats/123"
          showRetry={false}
        />
      </div>
    );
  }

  const showFullSkeleton = loading && !ticket;
  const showMessagesSkeleton = Boolean(ticket) && loading && mergedMessages.length === 0;
  const ticketAwaitingHydration = Boolean(ticket && isPartialTicketCache(ticket));
  const composerOnHold = ticketAwaitingHydration && loading;
  const inlineLoadError =
    error ||
    (ticketAwaitingHydration && !loading
      ? { message: "خطا در بارگذاری گفت‌وگو." }
      : null);
  const showInlineLoadError =
    Boolean(inlineLoadError) &&
    mergedMessages.length === 0 &&
    !loading &&
    !showMessagesSkeleton &&
    Boolean(ticket);
  const showNotificationsBanner =
    isNotificationSupported() &&
    typeof Notification !== "undefined" &&
    Notification.permission === "default" &&
    !notificationsBannerDismissed;

  if (error && !ticket) {
    return (
      <div className="chat-page" dir="rtl">
        <ErrorState
          status={error.status}
          message={error.message}
          onRetry={refetchTicket}
          retrying={loading}
          showRetry={true}
        />
      </div>
    );
  }

  if (!ticket && !loading) {
    return (
      <div className="chat-page" dir="rtl">
        <ErrorState
          status={404}
          message="گفت‌وگو یافت نشد."
          showRetry={false}
        />
      </div>
    );
  }

  return (
      <div
        ref={chatPageRef}
        className={classNames("chat-page", {
          "chat-page--fade-bottom": betaCompactTopEnabled && !showFullSkeleton,
        })}
        dir="rtl"
        aria-busy={showFullSkeleton || showMessagesSkeleton || undefined}
        data-selecting={selectionMode ? "" : undefined}
        style={{
          "--top-overlay-height": `${topOverlayHeight}px`,
          "--compose-height": `${composeHeight}px`,
        }}
      >
        {showFullSkeleton ? (
          // the very skeleton the page showed before this chunk arrived: nothing changes until the chat is there
          <NativeChatsSkeleton chatDetail />
        ) : (
          <>
        <div
          className="chat-page__top-overlay pointer-events-none absolute inset-x-0 top-0 z-20 before:pointer-events-none before:absolute before:inset-x-0 before:-bottom-6 before:top-0 before:z-0 before:bg-[linear-gradient(to_bottom,rgba(239,239,244,0.85),rgba(239,239,244,0))] before:content-[''] [&>*]:pointer-events-auto [&>*]:relative [&>*]:z-[1] [&>.external-push-preview-anchor]:mx-2.5 [&>.external-push-preview-anchor]:mb-2 [&>.external-push-preview-anchor]:box-border [&>.external-push-preview-anchor]:w-[calc(100%_-_20px)] [&>.external-push-preview-anchor]:max-w-[calc(100%_-_20px)]"
          ref={topOverlayRef}
        >
        {selectionMode ? (
          // Telegram: the header turns into floating pills — close, the count, and the actions
          <div className="chat-page__selection-header pointer-events-none flex items-center gap-1.5 px-1.5 pb-1 pt-[calc(5px+env(safe-area-inset-top,0px))] [&>*]:pointer-events-auto" dir="rtl">
            <button
              type="button"
              className={SEL_PILL_ROUND}
              onClick={handleExitSelectionMode}
              aria-label="لغو انتخاب"
            >
              <CloseIcon className="h-6 w-6" />
            </button>
            <span className="flex h-[46px] items-center rounded-full bg-white px-5 text-[16px] font-semibold text-slate-900 shadow-[0_1px_3px_rgba(0,0,0,0.12)]">
              {selectedCount.toLocaleString("fa-IR")} انتخاب شده
            </span>
            <div className="ms-auto flex h-[46px] items-center rounded-full bg-white px-0.5 shadow-[0_1px_3px_rgba(0,0,0,0.12)]">
              <button type="button" className={SEL_PILL_ICON_BTN} onClick={handleSelectAllForwardable} aria-label="انتخاب همه" title="انتخاب همه">
                <SelectAllIcon />
              </button>
              <button type="button" className={SEL_PILL_ICON_BTN} disabled={selectedCount === 0} onClick={handleCopySelectedMessages} aria-label="کپی" title="کپی">
                <CopyIcon aria-hidden />
              </button>
              {selectedDeletable.length > 0 && (
                <button type="button" className={SEL_PILL_ICON_BTN} onClick={handleDeleteSelectedMessages} aria-label="حذف" title="حذف">
                  <TrashIcon aria-hidden />
                </button>
              )}
            </div>
          </div>
        ) : (
        <ChatHeader
          ticket={ticket}
          ticketId={id}
          messages={messages}
          showEasybookPaidIndicator={false}
          showQuickChatIndicator={false}
          showMarhamIndicator={false}
          onTicketUpdated={handleTicketUpdated}
          blockStatus={blockStatus}
          onBlockStatusChange={refreshBlockStatus}
        />
        )}
        <GlobalAudioPlayerBar />
        <TransferSuggestionCard ticket={ticket} ticketId={id} />
        {(() => {
          const appt =
            chatInfo.ticketId != null && String(chatInfo.ticketId) === String(ticket?.id) ? chatInfo.todayAppointment : null;
          if (!appt) return null;
          // نوبت امروز زیر اسم در سرصفحه می‌آید، نه کارت جدا
          if (betaCompactTopEnabled) return null;
          const key = `hami_appt_dismissed_${ticket?.id}_${appt.date}`;
          let dismissed = false;
          try {
            dismissed = localStorage.getItem(key) === "1";
          } catch {
            // ignore
          }
          void apptDismissed;
          if (dismissed) return null;
          return (
            <div className={PINNED_BAR} role="region" aria-label="نوبت امروز">
              <button type="button" className={PINNED_MAIN} onClick={() => openChatInfoSheet()}>
                <span className="w-[3px] flex-none rounded-sm bg-primary" aria-hidden />
                <span className="flex min-w-0 flex-col">
                  <b className="text-[13px] font-semibold leading-[18px] text-primary">نوبت امروز</b>
                  <span className="truncate text-[14px] leading-5 text-slate-700">ساعت {appt.time}</span>
                </span>
              </button>
              <button
                type="button"
                className={PINNED_CLOSE}
                aria-label="بستن تا آخر امروز"
                onClick={() => {
                  try {
                    localStorage.setItem(key, "1");
                  } catch {
                    // ignore
                  }
                  setApptDismissed((n) => n + 1);
                }}
              >
                <CloseIcon className="h-4 w-4" aria-hidden />
              </button>
            </div>
          );
        })()}
        {betaWhatsNewEnabled ? (
          <WhatsNewTips
            ready={!!ticket}
            page="chat"
            ctx={{
              otherName: String(otherPersonName || "").trim(),
              // همان شرط سرور برای کد ملی: گیرنده‌ی نوبت ویزیت آنلاین (بخش ۶)
              isBookingReceiver:
                Number(ticket?.to_department?.id) === 6 &&
                ticket?.assignee?.remote_id != null &&
                Number(ticket?.viewer_remote_id) === Number(ticket.assignee.remote_id),
            }}
          />
        ) : (
          <>
            <ChatInfoCoachMarks ready={!!ticket} otherName={otherPersonName} />
            {/* فقط راهنماهای منتشرشده‌ی «تازه‌ها»؛ بعد از راهنمای قدیمی تا دو پوشش روی هم نیفتد */}
            <WhatsNewTips
              onlyReleased
              ready={!!ticket && hasSeenLegacyChatInfoTip()}
              page="chat"
              ctx={{
                otherName: String(otherPersonName || "").trim(),
                isBookingReceiver:
                  Number(ticket?.to_department?.id) === 6 &&
                  ticket?.assignee?.remote_id != null &&
                  Number(ticket?.viewer_remote_id) === Number(ticket.assignee.remote_id),
              }}
            />
          </>
        )}
        {ticket?.pinned_message ? (
          <div className={PINNED_BAR} role="region" aria-label="پیام سنجاق‌شده">
            <button type="button" className={PINNED_MAIN} onClick={jumpToPinnedMessage}>
              <span className="w-[3px] flex-none rounded-sm bg-primary" aria-hidden />
              <span className="flex min-w-0 flex-col">
                <b className="text-[13px] font-semibold leading-[18px] text-primary">پیام سنجاق‌شده</b>
                <span className="truncate text-[14px] leading-5 text-slate-700">
                  <EmojiText
                    text={ticket.pinned_message.body || (ticket.pinned_message.has_attachments ? "پیوست" : "پیام")}
                  />
                </span>
              </span>
            </button>
            {viewerIsParticipant ? (
              <button
                type="button"
                className={PINNED_CLOSE}
                onClick={() => handleSetPinnedMessage(null)}
                aria-label="برداشتن سنجاق"
                title="برداشتن سنجاق"
              >
                <CloseIcon className="h-4 w-4" aria-hidden />
              </button>
            ) : null}
          </div>
        ) : null}
        {deleteError && (
          <div
            className={classNames(
              "chat-page__delete-error flex min-h-12 shrink-0 items-center justify-between gap-2 bg-red-50 py-1.5 pe-1.5 ps-4 text-[13px] font-medium leading-[18px] text-red-700",
              BANNER_SLOT
            )}
            role="alert"
          >
            {deleteError}
            <button type="button" className={classNames(ICON_BTN, "text-[1.1rem] leading-none text-inherit")} onClick={() => setDeleteError(null)} aria-label="بستن">
              ×
            </button>
          </div>
        )}
        {showNotificationsBanner && (
          <div
            className={NOTIF_BANNER}
            role="region"
            aria-label="از دریافت پیام‌های جدید با خبر شوید"
          >
            <div className={NOTIF_ICON} aria-hidden="true">
              <BellIcon className="h-5 w-5" />
            </div>
            <p className={NOTIF_TEXT}>
              از دریافت پیام‌های جدید با خبر شوید
            </p>
            <button
              type="button"
              className={NOTIF_BTN}
              onClick={handleEnableNotifications}
            >
              فعال‌سازی
            </button>
            <button
              type="button"
              className={NOTIF_CLOSE}
              onClick={dismissNotificationsBanner}
              aria-label="بستن"
              title="بستن"
            >
              <CloseIcon className="h-4 w-4" aria-hidden />
            </button>
          </div>
        )}
        {showSmsNotificationsBanner && (
          <div
            className={NOTIF_BANNER}
            role="region"
            aria-label="خاموش کردن اطلاع‌رسانی پیامکی"
          >
            <div className={NOTIF_ICON} aria-hidden="true">
              <CommentIcon className="h-5 w-5" />
            </div>
            <p className={NOTIF_TEXT}>
              اعلان‌ها روشن است؛ پیامک اطلاع‌رسانی دیگر لازم نیست.
            </p>
            <button
              type="button"
              className={NOTIF_BTN}
              onClick={handleDisableSmsNotifications}
              disabled={smsDisabling}
            >
              {smsDisabling ? "..." : "خاموش کردن پیامک"}
            </button>
            <button
              type="button"
              className={NOTIF_CLOSE}
              onClick={dismissSmsNotificationsBanner}
              aria-label="بستن"
              title="بستن"
            >
              <CloseIcon className="h-4 w-4" aria-hidden />
            </button>
          </div>
        )}
        <ExternalPushPreviewAnchor variant="chat" />
        </div>
        <div className="chat-page__body absolute inset-0 z-[1] overflow-hidden">
          {/* held for the server (the list is hidden until it is placed): pale bubbles, only if it takes a moment */}
          {!messagesRevealed && mergedMessages.length > 0 && <MessagesSkeleton />}
          {/* over the list, not in it: appearing must not move the messages */}
          {loadingOlder && (
            <GlassLoadIndicator
              className="chat-page__older-loader pointer-events-none absolute inset-x-0 top-[calc(var(--top-overlay-height,72px)_+_8px)] z-10 mx-auto flex justify-center"
              label="در حال بارگذاری پیام‌های قبلی"
            />
          )}
          {showScrollToBottom && (
            <button
              type="button"
              className="chat-page__scroll-to-bottom motion-pop-in motion-interactive absolute bottom-[calc(var(--compose-height,150px)_+_10px)] start-2 z-10 flex size-[43px] cursor-pointer items-center justify-center overflow-visible rounded-full border-0 bg-white text-slate-500 shadow-[0_1px_3px_rgba(0,0,0,0.15)] transition active:bg-slate-100"
              onClick={() => {
                // کادر تازه (beta): اگر پیام تازه آمده، به اولینش برو
                const key = betaNewBelow.firstKey;
                const el = listRef.current;
                const target = key != null && el ? el.querySelector(`[data-message-id="${key}"]`) : null;
                if (target) {
                  const top = target.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop;
                  el.scrollTo({ top: Math.max(0, top - 56), behavior: "smooth" });
                  setBetaNewBelow({ count: 0, firstKey: null });
                } else {
                  scrollToBottom();
                }
              }}
              aria-label="برو به پایین"
              title="برو به پایین"
            >
              <svg className="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M5 9l7 7 7-7" />
              </svg>
              {betaNewBelow.count > 0 ? (
                <span key={betaNewBelow.count} className="tg-pop-s absolute -top-2.5 left-1/2 min-w-[20px] -translate-x-1/2 rounded-full bg-primary px-1.5 text-center text-[12px] font-medium leading-5 text-white">
                  {betaNewBelow.count > 99 ? "99+" : betaNewBelow.count.toLocaleString("fa-IR")}
                </span>
              ) : null}
            </button>
          )}
          <div
            className={classNames(
              "chat-page__list scrollbar-auto-hide flex h-full min-h-0 flex-col overflow-y-auto overflow-x-hidden bg-transparent px-0 pb-[calc(var(--compose-height,120px)_+_16px)] pt-[calc(var(--top-overlay-height,72px)_+_4px)] [-webkit-overflow-scrolling:touch] [scroll-behavior:auto]",
              { "scrollbar-auto-hide--active": isListScrolling },
              { "chat-page__list--pre-reveal invisible opacity-0": !messagesRevealed && mergedMessages.length > 0 }
            )}
            ref={listRef}
            onScroll={handleScroll}
          >
            <div ref={listContentRef} className="flex min-h-full w-full shrink-0 flex-col [&>.message-list]:mt-auto">
            {extRefPatientEnabled && (
              <button type="button" className="mx-3 mt-1.5 min-h-11 cursor-pointer border-0 bg-transparent px-0 py-1.5 text-start text-[13px] text-primary underline [font-family:inherit]" onClick={() => setExtRefReportOpen(true)}>
                پیام پزشک مرا به بیرون از پذیرش۲۴ می‌برد
              </button>
            )}
            {extRefReportOpen && (
              <ExternalReferralReportModal ticket={ticket} messages={messages} onClose={() => setExtRefReportOpen(false)} />
            )}
            {shouldShowTipBanner &&
              !(
                // اگر همین پیام خوش‌آمد در گفت‌وگو هست، یک بار کافی است (کارت را شامل نمی‌شود:
                // کارت پیام نیست و همیشه باید کامل دیده شود)
                !tipCard &&
                betaCompactTopEnabled &&
                visibleMessages?.some((m) => {
                  const flat = (v) => String(v ?? "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
                  const tip = flat(tipText);
                  return tip.length > 0 && flat(m?.body ?? m?.content).includes(tip.slice(0, 80));
                })
              ) && (
              <ChatTipBanner
                text={tipText}
                card={tipCard ? <OvWelcomeCard card={tipCard} /> : null}
                onDismiss={handleDismissTipBanner}
                hideClose={betaCompactTopEnabled}
              />
            )}
          {/* a chat not on the device yet: pale bubbles, only if it takes a moment */}
          {showMessagesSkeleton ? (
            <MessagesSkeleton />
          ) : (
            <MessageList
              ref={messageListRef}
              unreadAnchor={
                betaUnreadAnchor && betaUnreadAnchor.ticketId === routeTicketId ? betaUnreadAnchor : null
              }
              messages={visibleMessages}
              currentUserRemoteId={currentUserRemoteId}
              ticketId={id}
              ticket={ticket}
              isInitialLoading={loading && mergedMessages.length === 0}
              quickChatActionsEnabled={true}
              onFeedbackSuccess={refetchTicket}
              onReconnectSync={refetchTicket}
              onAudioToTextSuccess={handleAudioToTextSuccess}
              onImageClick={handleImageClick}
              onVideoClick={handleVideoClick}
              onQuoteMessage={editingMessage || selectionMode ? undefined : setQuotedMessage}
              onForwardMessage={editingMessage || selectionMode ? undefined : handleForwardMessage}
              pinnedMessageId={ticket?.pinned_message?.id ?? null}
              onSetPinnedMessage={
                viewerIsParticipant && !selectionMode ? handleSetPinnedMessage : undefined
              }
              onDeleteMessage={handleDeleteMessage}
              onEditMessage={handleEditMessage}
              deletingMessageId={deletingMessageId}
              onRetryMessage={handleRetryMessage}
              onCancelUpload={handleCancelUpload}
              onSendStarterMessage={handleSendStarterMessage}
              starterSending={starterSending}
              starterMessageEnabled={starterMessageEnabled}
              starterError={starterError}
              currentUserDisplayName={currentUserDisplayName}
              loadError={showInlineLoadError ? inlineLoadError : null}
              onRetryLoad={refetchTicket}
              loadRetrying={loading}
              selectionMode={selectionMode}
              selectedMessageIds={selectedMessageIds}
              onToggleMessageSelection={handleToggleMessageSelection}
              onEnterSelectionMode={editingMessage ? undefined : handleEnterSelectionMode}
              blockStatus={blockStatus}
              onBlockStatusChange={refreshBlockStatus}
              onActionsMenuItemSelect={handleActionsMenuItemSelect}
              preferSmartIntakeForUntaggedBot={preferSmartIntakeForUntaggedBot}
              intakeSessionCreatedAt={intakeSessionCreatedAt}
            />
          )}
          {showSmartIntakeTyping && <SmartIntakeTypingIndicator />}
            </div>
          </div>
          <div
          className="chat-page__compose pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col gap-1.5 px-0 pb-0 before:pointer-events-none before:absolute before:inset-x-0 before:-top-6 before:bottom-0 before:z-0 before:bg-[linear-gradient(to_top,rgba(239,239,244,0.85),rgba(239,239,244,0))] before:content-[''] [&>*]:pointer-events-auto [&>*]:relative [&>*]:z-[1]"
          ref={composeRef}
        >
          {selectionMode ? (
            // Telegram: two floating pills at the bottom — reply (one message) and forward
            <div className="chat-page__selection-bar flex items-center gap-2 px-1.5 pb-[calc(14px+env(safe-area-inset-bottom,0px))] pt-1" dir="rtl">
              {selectedCount === 1 && !editingMessage && (
                <button type="button" className={SEL_BAR_PILL} onClick={handleReplyToSelectedMessage}>
                  <SiteReplyIcon aria-hidden />
                  <span>پاسخ</span>
                </button>
              )}
              <button
                type="button"
                className={SEL_BAR_PILL}
                disabled={selectedCount === 0}
                onClick={handleForwardSelectedMessages}
              >
                <ForwardIcon className="forward-icon" aria-hidden />
                <span>هدایت</span>
              </button>
            </div>
          ) : (
          <>
          <div className="flex w-full min-w-0 flex-row items-stretch gap-2 [&_.ticket-data-tags__wrapper]:min-w-0 [&_.ticket-data-tags__wrapper]:flex-1">
            {!tagsIslandCollapsed &&
              (showEasybookPaidInHeader || showQuickChatInChat || showMarhamInChat) && (
                <ChatPageComposeIndicators
                  placement="dock"
                  islandOpen={!tagsIslandCollapsed}
                  showPaid={showEasybookPaidInHeader}
                  showQuickChat={showQuickChatInChat}
                  showMarham={showMarhamInChat}
                  onPaidClick={openPaidInfo}
                  onQuickChatClick={handleQuickChatBadgeClick}
                  onMarhamClick={handleMarhamBadgeClick}
                />
              )}
            <TicketDataTags
              ticketId={ticket.id}
              ticket={ticket}
              isOpen={!tagsIslandCollapsed}
              editorText={editorText}
              onOpenImageGallery={handleTicketDataImagesOpen}
              sendOnEnter={sendOnEnter}
              onToggleSendOnEnter={handleToggleSendOnEnter}
              showIntakeSummary={showIntakeSummary && !selectionMode && !!intakeSession}
              intakeRefreshKey={messages?.length}
              showCopilotToggle={isAssigneeOnTicket && smartIntakeEnabledForUser}
              clinicalCopilotEnabled={clinicalCopilotEnabled}
              clinicalCopilotAutoDisabled={clinicalCopilotAutoDisabled}
              onToggleClinicalCopilot={handleClinicalCopilotToggle}
              copilotToggleSaving={copilotToggleSaving}
              onRequestOpen={undefined}
              onClose={() => {
                setTagsIslandCollapsed(true);
              }}
            />
          </div>
          {((ticket?.closed_chat_access
            ? ticket.closed_chat_access.can_open !== true
            : ticket?.can_open === false) ||
            ticket?.reopen_permanently_denied) &&
          ticket?.ticket_status === 5 &&
          ticket?.viewer_remote_id != null &&
          Number(ticket.viewer_remote_id) === Number(ticket?.owner?.remote_id) &&
          !ticket?.is_current_user_admin &&
          (ticket?.assignee?.remote_id == null || Number(ticket.viewer_remote_id) !== Number(ticket.assignee.remote_id)) ? (
            <CannotReopenSection ticket={ticket} ticketId={id} onReopenSuccess={refetchTicketAndList} />
          ) : (
            <>
          {ticket?.reopen_request_pending &&
          ticket?.assignee?.remote_id != null &&
          (Number(ticket.viewer_remote_id) === Number(ticket.assignee.remote_id) || ticket?.is_current_user_admin) && (
            <ApproveReopenSection ticket={ticket} ticketId={id} onApproveSuccess={refetchTicketAndList} />
          )}
            <OwnerRestrictionBanner restriction={ticket?.owner_restriction} />
            <OwnerTrustReviewBanner
              ticketId={id}
              reviewState={ticket?.owner_trust_review}
              onVoteSubmitted={refetchTicket}
            />
            {blockStatus?.is_blocked ? (
              <ChatBlockBanner
                blockStatus={blockStatus}
                ticketId={id}
                blockedRemoteId={otherPersonRemoteId}
                otherPersonName={otherPersonName}
                onUnblocked={refreshBlockStatus}
              />
            ) : showOwnerTrustRestrictedMessage ? (
              <OwnerTrustRestrictedNotice />
            ) : ticket?.ticket_status === OV_AWAITING_PAYMENT_STATUS ? (
            <OvPayCard ticketId={id} />
            ) : online ? (
            // a list stub says nothing about reopen rules, restrictions or payment yet: the composer
            // holds its place but can't be typed in, so text can't be lost when the real data replaces it
            <div className={classNames("w-full", composerOnHold && "!pointer-events-none")} {...(composerOnHold ? { inert: "" } : {})}>
            <ReplyForm
              key={id}
              ticketId={id}
              ticket={ticket}
              onSent={refetchTicket}
              quotedMessage={quotedMessage}
              onClearQuote={() => setQuotedMessage(null)}
              editingMessage={editingMessage}
              onEditSubmit={handleEditSubmit}
              onClearEditing={handleClearEditing}
              editingMessageId={editingMessageId}
              onAddOptimisticMessage={addStagedMessage}
              onUpdateOptimisticMessage={updateStagedMessage}
              onClearOptimisticMessage={clearStagedMessage}
              cancelUploadRef={replyFormCancelUploadRef}
              retryRef={replyFormRetryRef}
              insertDraftRef={insertDraftRef}
              recentFiles={recentFiles}
              showClinicalCopilot={
                showClinicalCopilot &&
                clinicalCopilotEnabled &&
                copilotAwaitingDoctorReply &&
                !selectionMode &&
                !blockStatus?.is_blocked
              }
              copilotConversationKey={lastCopilotConversationKey}
              lastPeerText={lastPeerText}
              currentUserRemoteId={currentUserRemoteId}
              tagsIslandCollapsed={tagsIslandCollapsed}
              onOpenTagsIsland={undefined}
              onTextChange={setEditorText}
              onScrollToBottom={scrollToBottom}
              sendOnEnter={sendOnEnter}
              onRequestEditLastMessage={handleEditLastEditableMessage}
              composeIndicators={{
                showPaid: showEasybookPaidInHeader,
                showQuickChat: showQuickChatInChat,
                showMarham: showMarhamInChat,
                onPaidClick: openPaidInfo,
                onQuickChatClick: handleQuickChatBadgeClick,
                onMarhamClick: handleMarhamBadgeClick,
              }}
            />
            </div>
            ) : (
            null
            )}
            </>
          )}
          </>
          )}
          </div>
        </div>
        {isGalleryOpen && galleryImages.length > 0 && (
          <ImageGallery
            images={galleryImages}
            currentIndex={galleryIndex}
            onClose={closeGallery}
            onNext={nextImage}
            onPrev={prevImage}
            onOpenMessageActions={
              editingMessage || selectionMode ? undefined : handleGalleryOpenMessageActions
            }
          />
        )}
        {isVideoModalOpen && galleryVideos.length > 0 && (
          <VideoModal
            videos={galleryVideos}
            currentIndex={videoIndex}
            onClose={closeVideoModal}
            onNext={nextVideo}
            onPrev={prevVideo}
            onOpenMessageActions={
              editingMessage || selectionMode ? undefined : handleGalleryOpenMessageActions
            }
          />
        )}
        <Modal
          isOpen={!!forwardSheet}
          onClose={() => setForwardSheet(null)}
          noHeader
          noLine
          name="forward-destination"
          className="h-[min(88vh,680px)] md:h-[min(78vh,560px)] md:w-[28rem]"
          bodyClassName="!p-0 flex min-h-0 flex-col overflow-hidden"
        >
          {forwardSheet && (
            <ForwardDestinationSheet
              messages={forwardSheet.messages}
              excludeTicketId={id}
              currentUserRemoteId={currentUserRemoteId}
              initialRecentTickets={forwardSheet.initialRecentTickets}
              onClose={() => setForwardSheet(null)}
              onForwarded={({ ticketId }) => {
                if (ticketId != null) navigate(`/chats/${ticketId}`);
              }}
            />
          )}
        </Modal>
        <Modal
          isOpen={!!deleteConfirm}
          onClose={() => setDeleteConfirm(null)}
          name="delete-messages"
          title={deleteConfirm?.targets?.length === 1 ? "حذف پیام" : `حذف ${deleteConfirm?.targets?.length || 0} پیام`}
        >
          <p className="m-0 mb-5 text-sm leading-7 text-slate-700">
            {deleteConfirm?.targets?.length === 1
              ? "این پیام برای هر دو طرف حذف می‌شود."
              : "این پیام‌ها برای هر دو طرف حذف می‌شوند."}
          </p>
          <div className="flex gap-3">
            <Button theme="error" className="flex-1" onClick={confirmDeleteSelectedMessages}>
              حذف
            </Button>
            <Button variant="secondary" className="flex-1" onClick={() => setDeleteConfirm(null)}>
              انصراف
            </Button>
          </div>
        </Modal>
        <EasybookPaidInfoModal open={paidInfoOpen} onClose={() => setPaidInfoOpen(false)} />
        <QuickChatInfoModal
          open={quickChatInfoOpen}
          onClose={() => setQuickChatInfoOpen(false)}
          ticket={ticket}
          currentUserRemoteId={currentUserRemoteId}
        />
        <QuickChatGuestInfoModal open={quickChatGuestOpen} onClose={() => setQuickChatGuestOpen(false)} />
        <MarhamInfoModal open={marhamInfoOpen} onClose={() => setMarhamInfoOpen(false)} />
        <MarhamGuestInfoModal open={marhamGuestOpen} onClose={() => setMarhamGuestOpen(false)} />
        <NotificationPermissionGuideModal
          open={notificationsGuideOpen}
          variant={notificationsGuideVariant}
          confirming={notificationsEnabling}
          onClose={() => {
            if (notificationsEnabling) return;
            setNotificationsGuideOpen(false);
          }}
          onConfirm={handleConfirmEnableNotifications}
        />
          </>
        )}
      </div>
  );
}
