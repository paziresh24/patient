/**
 * ChatsList – لیست گفتگوها (آیتم‌های تیکت) برای نمایش در سایدبار یا هر جای دیگر.
 * فقط نمایش و تعامل با لیست؛ داده از طریق props می‌آید.
 * مطابق فرانت قدیمی: کلیک کنید، mention و لینک‌ها با استایل mention-symbol نمایش داده می‌شوند.
 * اگر کاربر owner باشد: آواتار و نام assignee بعد از عنوان. اگر assignee باشد: آواتار و نام owner. اگر هیچ‌کدام نباشد: آواتار و نام هر دو.
 */

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import ChatPeek from "./ChatPeek";
import ErrorState from "./ErrorState";
import ChatsListBootContent from "./ChatsListBootContent";
import { notifyBootShellReady } from "../utils/bootShell";
import { usePresence } from "../context/PresenceContext";
import { useTyping } from "../context/TypingContext";
import { useUserProfileModal } from "../context/UserProfileModalContext";
import { useStories } from "../context/StoriesContext";
import QuickChatIcon from "./QuickChatIcon";
import QuickChatInfoModal, { isQuickChatAssigneeViewer, QuickChatGuestInfoModal } from "./QuickChatInfoModal";
import { MarhamGuestInfoModal, MarhamInfoModal } from "./MarhamInfoModal";
import { isMarhamTicket, isQuickChatTicket, isTicketAssigneeViewer } from "../utils/ticketType";
import UserAvatar from "./UserAvatar";
import { storyRingWrapClass } from "../utils/storyRingClass";
import { isBrowserOffline } from "../utils/offline";
import { prefetchTicket, seedTicketStubFromListItem } from "../utils/prefetchTicket";
import { getPazireshAvatarUrl } from "../utils/pazireshAvatarUrl";
import {
  shareTicketLink,
  openTicketInNewTab,
  confirmCloseTicket,
  confirmDeleteTicket,
  refreshTicketsList,
} from "../utils/ticketChatActions";
import { formatChatListTime } from "../utils/persianDate.js";
import { formatPreviewForList, getPreview } from "../utils/chatListPreview.js";
import { betaP24SenderEnabled, isPaziresh24SystemMessage } from "../utils/betaP24Sender";
import "../utils/betaComposer"; // ظاهر طرح تازه، همان جای قبلی تا ترتیب CSS عوض نشود
import GlassLoadIndicator from "./GlassLoadIndicator";
import { showNotification } from "@mantine/notifications";
import { bulkSetTicketsSeen } from "../utils/ticketSeenBulk";
import { showErrorToast } from "../utils/notifications";
import "./ChatsList.css";
import { toUserMessage } from "../utils/userMessage";

const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const TICKET_LIST_LONG_PRESS_MS = 500;
const TICKET_LIST_LONG_PRESS_MOVE_TOLERANCE = 8;

function isMobileChatListInteraction() {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(max-width: 768px)").matches;
}

/** آیا کلیک/لمس روی این هدف نباید منوی اکشن گفتگو را باز کند؟ */
function shouldSkipTicketActionsMenuForEventTarget(target) {
  if (!target?.closest) return false;
  if (
    target.closest(
      "a, button:not(.ticket-avatar-click-wrap), textarea, input, select, [role='link']"
    )
  ) {
    return true;
  }
  const roleButton = target.closest("[role='button']");
  return !!(roleButton && !roleButton.classList.contains("chats-list__item"));
}
const CHAT_LIST_AVATAR_SIZE = 46;

function toPersianDigits(str) {
  return String(str ?? "").replace(/\d/g, (d) => PERSIAN_DIGITS[parseInt(d, 10)]);
}

function formatTimeForList(isoString) {
  return formatChatListTime(isoString);
}

function getTicketDisplayName(ticket) {
  if (ticket.title) return ticket.title;
  const owner = ticket.owner?.full_name || ticket.owner?.name;
  const assignee = ticket.assignee?.full_name || ticket.assignee?.name;
  if (owner) return owner;
  if (assignee) return assignee;
  return `گفتگو #${ticket.id}`;
}

/** نام نمایشی برای عنوان تیکت (همیشه عنوان تیکت یا fallback) */
function getTicketTitle(ticket) {
  return ticket.title || `گفتگو #${ticket.id}`;
}

/** نام کاربر از owner/assignee */
function getUserDisplayName(user) {
  return user?.full_name || user?.name || "بدون نام";
}

/** نام اونر برای خط دوم لیست */
function getOwnerPeopleNames(ticket) {
  if (!ticket?.owner) return [];
  return [{ name: getUserDisplayName(ticket.owner), kind: "person" }];
}

/**
 * ردیف عنوان لیست: خط اول عنوان گفتگو؛ خط دوم نام افراد (متن ساده).
 */
function getTicketListRowParts(ticket, currentUserRemoteId) {
  const conversationTitle = getTicketTitle(ticket);
  const people = [];

  const isOwner =
    currentUserRemoteId != null &&
    ticket.owner?.remote_id != null &&
    Number(ticket.owner.remote_id) === Number(currentUserRemoteId);
  const isAssignee =
    currentUserRemoteId != null &&
    ticket.assignee?.remote_id != null &&
    Number(ticket.assignee.remote_id) === Number(currentUserRemoteId);
  const isNeither = !isOwner && !isAssignee;

  if (isOwner) {
    if (ticket.assignee) {
      people.push({ name: getUserDisplayName(ticket.assignee), kind: "person" });
    }
  } else if (!ticket.assignee && ticket.owner) {
    people.push(...getOwnerPeopleNames(ticket));
  } else if (isNeither && ticket.owner && ticket.assignee) {
    people.push(...getOwnerPeopleNames(ticket));
    people.push({ name: getUserDisplayName(ticket.assignee), kind: "person" });
  } else if (isAssignee && ticket.owner) {
    people.push(...getOwnerPeopleNames(ticket));
  }

  // فهرست تازه (beta): گفتگوی دونفره با اسم طرف مقابل نشان داده می‌شود و موضوع می‌رود خط دوم
  // فقط وقتی گفتگو واقعاً دونفره است (من یک طرفم و طرف دیگر مشخص است)، نه گروه
  const isOneToOne = (isOwner && !!ticket.assignee) || (isAssignee && !!ticket.owner);
  if (isOneToOne && people.length === 1) {
    // عنوان خودکار «گفتگوی فلانی با فلانی» تکرار اسم است، فقط موضوع واقعی نشان داده می‌شود
    const isAutoTitle = !ticket.title || /^گفتگوی\s/.test(ticket.title);
    return {
      conversationTitle: people[0].name,
      people: isAutoTitle ? [] : [{ name: conversationTitle, kind: "topic" }],
    };
  }
  return { conversationTitle, people };
}

function formatTicketPeopleLine(people) {
  return people.map((person) => person.name).join(" · ");
}

function getStatusClass(ticketStatus) {
  const map = {
    0: "status-open",
    1: "status-expert-reply",
    2: "status-customer-reply",
    3: "status-reviewing",
    4: "status-in-progress",
    5: "status-closed",
    6: "status-merged",
  };
  return map[ticketStatus] ?? "status-unknown";
}

function isAssigneeReopenPending(ticket, currentUserRemoteId) {
  if (currentUserRemoteId == null || ticket?.reopen_request_pending !== true) return false;
  const assigneeId = ticket.assignee?.remote_id;
  return assigneeId != null && Number(assigneeId) === Number(currentUserRemoteId);
}

function getFileTypeFromAttachment(attachment) {
  if (!attachment) return "other";
  const name = attachment.filename || attachment.name || "";
  const mime = (attachment.mimetype || "").toLowerCase();
  const ext = (name.split(".").pop() || "").toLowerCase();
  if (mime === "image/svg+xml") return "document";
  if (["jpg", "jpeg", "png", "gif", "bmp", "webp"].includes(ext) || mime.startsWith("image/"))
    return "image";
  if (["mp3", "wav", "ogg", "aac", "flac", "m4a", "webm"].includes(ext) || mime.startsWith("audio/"))
    return "audio";
  if (["mp4", "webm", "mov", "m4v", "ogv", "avi", "mkv"].includes(ext) || mime.startsWith("video/"))
    return "video";
  if (ext === "pdf" || mime.includes("pdf")) return "pdf";
  if (["zip", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "txt", "svg"].includes(ext)) return "document";
  return "other";
}

function TicketPreviewAudioIcon() {
  return (
    <span className="ticket-preview-attachment-icon ticket-preview-attachment-icon--audio" aria-hidden>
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
        <path d="M12 2a3 3 0 0 1 3 3v7a3 3 0 0 1-6 0V5a3 3 0 0 1 3-3Z" />
        <path d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v3" />
      </svg>
    </span>
  );
}

/** برچسبِ پیوستِ بی‌متن در فهرست، مثل تلگرام */
function attachmentPreviewLabel(attachment) {
  const name = String(attachment?.name || attachment?.filename || "");
  if (name.split("/").pop().startsWith("video-note-")) return "پیام ویدیویی";
  switch (getFileTypeFromAttachment(attachment)) {
    case "image":
      return "عکس";
    case "audio":
      return "پیام صوتی";
    case "video":
      return "ویدیو";
    default:
      return "فایل";
  }
}

function AttachmentIcon({ attachment }) {
  if (!attachment) return null;
  const fileType = getFileTypeFromAttachment(attachment);
  const iconClass = "ticket-preview-attachment-icon";
  switch (fileType) {
    case "image":
      return (
        <span className={`${iconClass} ${iconClass}--image`} aria-hidden>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 16L8 12L11 15L15 10L20 14" />
            <rect x="3" y="3" width="18" height="18" rx="3" />
          </svg>
        </span>
      );
    case "audio":
      return <TicketPreviewAudioIcon />;
    case "video":
      return (
        <span className={`${iconClass} ${iconClass}--video`} aria-hidden>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M23 7L16 12L23 17V7Z" />
            <rect x="1" y="5" width="15" height="14" rx="2" />
          </svg>
        </span>
      );
    case "pdf":
      return (
        <span className={`${iconClass} ${iconClass}--pdf`} aria-hidden>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M14 2H6C5.46957 2 4.96086 2.21071 4.58579 2.58579C4.21071 2.96086 4 3.46957 4 4V20C4 20.5304 4.21071 21.0391 4.58579 21.4142C4.96086 21.7893 5.46957 22 6 22H18C18.5304 22 19.0391 21.7893 19.4142 21.4142C19.7893 21.0391 20 20.5304 20 20V8L14 2Z" />
            <path d="M14 2V8H20" />
            <path d="M16 13H8" />
            <path d="M16 17H8" />
            <path d="M10 9H9H8" />
          </svg>
        </span>
      );
    case "document":
      return (
        <span className={`${iconClass} ${iconClass}--document`} aria-hidden>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M14 2H6C5.46957 2 4.96086 2.21071 4.58579 2.58579C4.21071 2.96086 4 3.46957 4 4V20C4 20.5304 4.21071 21.0391 4.58579 21.4142C4.96086 21.7893 5.46957 22 6 22H18C18.5304 22 19.0391 21.7893 19.4142 21.4142C19.7893 21.0391 20 20.5304 20 20V8L14 2Z" />
            <path d="M14 2V8H20" />
          </svg>
        </span>
      );
    default:
      return (
        <span className={`${iconClass} ${iconClass}--other`} aria-hidden>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M14 2H6C5.46957 2 4.96086 2.21071 4.58579 2.58579C4.21071 2.96086 4 3.46957 4 4V20C4 20.5304 4.21071 21.0391 4.58579 21.4142C4.96086 21.7893 5.46957 22 6 22H18C18.5304 22 19.0391 21.7893 19.4142 21.4142C19.7893 21.0391 20 20.5304 20 20V8L14 2Z" />
            <path d="M14 2V8H20" />
          </svg>
        </span>
      );
  }
}

/** یک آواتار (با تصویر یا حرف اول و رنگ). storyRing: 'unseen' | 'seen' | null برای بوردر استوری. */
function TicketUserAvatar({
  user,
  avatarImages,
  size = CHAT_LIST_AVATAR_SIZE,
  className = "",
  isOnline = false,
  storyRing = null,
}) {
  if (!user?.remote_id) return null;
  const url = user.hide_avatar
    ? null
    : avatarImages[user.remote_id] ?? getPazireshAvatarUrl(user.remote_id);
  const wrapClass = storyRingWrapClass(storyRing, "ticket-avatar-wrap");
  return (
    <div className={wrapClass}>
      <UserAvatar
        remoteId={user.remote_id}
        fullName={getUserDisplayName(user)}
        avatarUrl={url}
        className={`ticket-avatar ${className}`.trim()}
        style={{
          fontSize: size <= 24 ? 10 : size <= 36 ? 14 : 18,
        }}
      />
      {isOnline && <span className="avatar-online-dot" aria-hidden />}
    </div>
  );
}

const IconArchive = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <rect x="3" y="4" width="18" height="4" rx="1" />
    <path d="M5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8" />
    <path d="M10 12h4" />
  </svg>
);

const IconPin = ({ filled = false }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill={filled ? "currentColor" : "none"}
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    <path d="M12 17v5M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a5 5 0 0 0-10 0v3.76Z" />
  </svg>
);

const IconShare = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    <circle cx="18" cy="5" r="3" />
    <circle cx="6" cy="12" r="3" />
    <circle cx="18" cy="19" r="3" />
    <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
    <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
  </svg>
);

const IconOpenInNewTab = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
    <polyline points="15 3 21 3 21 9" />
    <line x1="10" y1="14" x2="21" y2="3" />
  </svg>
);

const IconCloseTicket = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    <rect x="3" y="6" width="18" height="14" rx="2" ry="2" />
    <path d="M7 6V4a5 5 0 0 1 10 0v2" />
  </svg>
);

const IconDelete = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    aria-hidden
  >
    <polyline points="3 6 5 6 21 6" />
    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
    <line x1="10" y1="11" x2="10" y2="17" />
    <line x1="14" y1="11" x2="14" y2="17" />
  </svg>
);

const IconSelect = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <circle cx="12" cy="12" r="9" />
    <path d="M8 12.5l3 3 5-6" />
  </svg>
);

const IconMarkUnread = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M21 12a9 9 0 1 1-6-8.5" />
    <circle cx="19" cy="5" r="3" fill="currentColor" />
  </svg>
);

const IconMarkRead = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M2 12.5l4 4 8-9" />
    <path d="M10 16.5l1 0 8-9" />
  </svg>
);

const IconArchiveSmall = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <rect x="3" y="4" width="18" height="4" rx="1" />
    <path d="M5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8" />
    <path d="M10 12h4" />
  </svg>
);

function TicketListActionsMenu({
  ticket,
  isPinned,
  isOwner,
  isClosed,
  isPinning,
  isVisible,
  opened,
  onOpenedChange,
  onPinToggle,
  onArchiveToggle,
  archiveView,
  currentTicketId,
  onNavigateAway,
  peekTitle,
  peekSubtitle,
  peekAvatar,
  currentUserRemoteId,
  onOpenTicket,
  onStartSelection,
  onSetSeen,
  isUnread = false,
}) {
  const [closing, setClosing] = useState(false);
  const [deleting, setDeleting] = useState(false);

  if (!isVisible) return null;

  const hasPinAction = !!onPinToggle;
  const closeMenu = () => onOpenedChange?.(false);

  const handleOpenInNewTab = (e) => {
    e.stopPropagation();
    closeMenu();
    openTicketInNewTab(ticket.id);
  };

  const handleShare = async (e) => {
    e.stopPropagation();
    closeMenu();
    await shareTicketLink(ticket.id, ticket.title);
  };

  const handleArchive = (e) => {
    e.stopPropagation();
    closeMenu();
    onArchiveToggle?.(ticket);
  };

  const handlePin = (e) => {
    e.stopPropagation();
    if (isPinning) return;
    closeMenu();
    onPinToggle?.(ticket);
  };

  const handleClose = (e) => {
    e.stopPropagation();
    closeMenu();
    setClosing(true);
    confirmCloseTicket(ticket.id, {
      onSuccess: () => {
        refreshTicketsList();
        if (String(currentTicketId) === String(ticket.id)) onNavigateAway?.();
      },
      onFinally: () => setClosing(false),
    });
  };

  const handleDelete = (e) => {
    e.stopPropagation();
    closeMenu();
    setDeleting(true);
    confirmDeleteTicket(ticket.id, {
      onSuccess: () => {
        refreshTicketsList();
        if (String(currentTicketId) === String(ticket.id)) onNavigateAway?.();
      },
      onFinally: () => setDeleting(false),
    });
  };

  if (!opened) return null;

  const items = [
    {
      key: "open",
      icon: <IconOpenInNewTab />,
      label: "باز کردن گفتگو",
      onClick: (e) => {
        e.stopPropagation();
        closeMenu();
        onOpenTicket?.();
      },
    },
    onStartSelection && {
      key: "select",
      icon: <IconSelect />,
      label: "انتخاب",
      onClick: (e) => {
        e.stopPropagation();
        closeMenu();
        onStartSelection(ticket.id);
      },
    },
    onSetSeen && {
      key: "seen",
      icon: isUnread ? <IconMarkRead /> : <IconMarkUnread />,
      label: isUnread ? "علامت خوانده‌شده" : "علامت خوانده‌نشده",
      onClick: (e) => {
        e.stopPropagation();
        closeMenu();
        onSetSeen([ticket.id], isUnread);
      },
    },
    hasPinAction && {
      key: "pin",
      icon: <IconPin filled={isPinned} />,
      label: isPinning ? "در حال انجام..." : isPinned ? "لغو سنجاق" : "سنجاق کردن",
      onClick: handlePin,
      disabled: isPinning,
    },
    onArchiveToggle && {
      key: "archive",
      icon: <IconArchive />,
      label: archiveView ? "برگرداندن از بایگانی" : "بایگانی",
      onClick: handleArchive,
    },
    { key: "tab", icon: <IconOpenInNewTab />, label: "باز کردن در صفحه جدید", onClick: handleOpenInNewTab },
    { key: "share", icon: <IconShare />, label: "اشتراک‌گذاری لینک", onClick: handleShare },
    isOwner && !isClosed && {
      key: "close",
      icon: <IconCloseTicket />,
      label: closing ? "در حال بستن..." : "بستن گفتگو",
      onClick: handleClose,
      disabled: closing,
    },
    isOwner && {
      key: "delete",
      icon: <IconDelete />,
      label: deleting ? "در حال حذف..." : "حذف گفتگو",
      onClick: handleDelete,
      disabled: deleting,
      danger: true,
    },
  ].filter(Boolean);

  // مثل تلگرام: پیش‌نمایش چند پیام آخر، و منوی کارها زیرش
  return (
    <ChatPeek
      ticketId={ticket.id}
      title={peekTitle}
      subtitle={peekSubtitle}
      avatar={peekAvatar}
      currentUserRemoteId={currentUserRemoteId}
      items={items}
      onOpen={(e) => {
        e?.stopPropagation?.();
        closeMenu();
        onOpenTicket?.();
      }}
      onClose={closeMenu}
    />
  );
}

function getStoryRing(storyStates, remoteId) {
  const s = storyStates[remoteId];
  if (!s?.has_story) return null;
  return s.seen_by_me ? "seen" : "unseen";
}

/** آواتار سمت چپ آیتم: یکی (assignee برای owner، owner برای assignee) یا دو تا (هر دو برای neither) */
function TicketListAvatar({ ticket, currentUserRemoteId, avatarImages, isOnline, storyAvatarStates = {}, onAvatarClick }) {
  const searchParticipant = ticket._searchParticipant;
  if (searchParticipant?.remote_id != null) {
    const avatarUrl =
      avatarImages[searchParticipant.remote_id] ??
      getPazireshAvatarUrl(searchParticipant.remote_id);
    const avatarNode = (
      <div className="ticket-avatar-wrap">
        <UserAvatar
          remoteId={searchParticipant.remote_id}
          fullName={getUserDisplayName(searchParticipant)}
          avatarUrl={avatarUrl}
          className="ticket-avatar"
          style={{ fontSize: 18 }}
        />
      </div>
    );
    if (!onAvatarClick) {
      return <div className="ticket-avatar-click-wrap">{avatarNode}</div>;
    }
    return (
      <button
        type="button"
        className="ticket-avatar-click-wrap"
        onClick={(e) => {
          e.stopPropagation();
          onAvatarClick(searchParticipant.remote_id, {
            userDisplayName: getUserDisplayName(searchParticipant),
          });
        }}
        aria-label="مشاهده پروفایل"
      >
        {avatarNode}
      </button>
    );
  }

  // تا زمانی که currentUserRemoteId لود نشده، نمی‌دانیم کاربر owner است یا assignee؛
  // بنابراین رندر نهایی را به تعویق می‌اندازیم تا از پرش جلوگیری شود.
  const userResolved = currentUserRemoteId != null;

  const isOwner =
    userResolved &&
    ticket.owner?.remote_id != null &&
    Number(ticket.owner.remote_id) === Number(currentUserRemoteId);
  const isAssignee =
    userResolved &&
    ticket.assignee?.remote_id != null &&
    Number(ticket.assignee.remote_id) === Number(currentUserRemoteId);
  const isNeither = !isOwner && !isAssignee;

  // اگر کاربر هنوز مشخص نشده: placeholder خنثی نمایش بده تا پرش دیده نشود
  if (!userResolved) {
    const neutralLabel = getTicketTitle(ticket);
    const firstUser = ticket.owner || ticket.assignee;
    const neutralUser = firstUser ?? { full_name: neutralLabel };
    return (
      <div className="ticket-avatar-wrap">
        <UserAvatar
          remoteId={firstUser?.remote_id ?? ticket.id}
          fullName={neutralLabel}
          avatarUrl={
            firstUser?.hide_avatar
              ? null
              : firstUser?.remote_id
                ? (avatarImages[firstUser.remote_id] ?? null)
                : null
          }
          className="ticket-avatar"
          style={{ fontSize: 16, visibility: neutralUser ? undefined : "hidden" }}
        />
      </div>
    );
  }

  if (isNeither && ticket.owner && ticket.assignee) {
    return (
      <div className="ticket-avatar-dual">
        <button
          type="button"
          className="ticket-avatar-click-wrap"
          onClick={(e) => {
            e.stopPropagation();
            onAvatarClick?.(ticket.owner?.remote_id, {
            userDisplayName: ticket.owner ? (ticket.owner.full_name || ticket.owner.name || "کاربر") : undefined,
          });
          }}
          aria-label="مشاهده پروفایل"
        >
          <TicketUserAvatar user={ticket.owner} avatarImages={avatarImages} size={CHAT_LIST_AVATAR_SIZE} className="ticket-avatar-owner" isOnline={isOnline(ticket.owner?.remote_id)} storyRing={getStoryRing(storyAvatarStates, ticket.owner?.remote_id)} />
        </button>
        <button
          type="button"
          className="ticket-avatar-click-wrap"
          onClick={(e) => {
            e.stopPropagation();
            onAvatarClick?.(ticket.assignee?.remote_id, {
            userDisplayName: ticket.assignee ? (ticket.assignee.full_name || ticket.assignee.name || "کاربر") : undefined,
          });
          }}
          aria-label="مشاهده پروفایل"
        >
          <TicketUserAvatar user={ticket.assignee} avatarImages={avatarImages} size={CHAT_LIST_AVATAR_SIZE} className="ticket-avatar-assignee" isOnline={isOnline(ticket.assignee?.remote_id)} storyRing={getStoryRing(storyAvatarStates, ticket.assignee?.remote_id)} />
        </button>
      </div>
    );
  }

  const userToShow = isOwner ? ticket.assignee : ticket.owner;
  if (!userToShow) {
    /* وقتی کاربر owner است و assignee نداریم، یا assignee است و owner نداریم، آواتار/نام خودش را نشان ندهیم */
    const neutralLabel = getTicketTitle(ticket);
    return (
      <div className="ticket-avatar-wrap">
        <UserAvatar
          remoteId={ticket.id}
          fullName={neutralLabel}
          avatarUrl={null}
          className="ticket-avatar"
          style={{ fontSize: 16 }}
        />
      </div>
    );
  }

  const storyRing = getStoryRing(storyAvatarStates, userToShow?.remote_id);
  return onAvatarClick ? (
    <button
      type="button"
      className="ticket-avatar-click-wrap"
      onClick={(e) => {
        e.stopPropagation();
        onAvatarClick(userToShow?.remote_id, {
      userDisplayName: userToShow ? (userToShow.full_name || userToShow.name || "کاربر") : undefined,
    });
      }}
      aria-label="مشاهده پروفایل"
    >
      <TicketUserAvatar user={userToShow} avatarImages={avatarImages} size={CHAT_LIST_AVATAR_SIZE} isOnline={isOnline(userToShow?.remote_id)} storyRing={storyRing} />
    </button>
  ) : (
    <TicketUserAvatar user={userToShow} avatarImages={avatarImages} size={CHAT_LIST_AVATAR_SIZE} isOnline={isOnline(userToShow?.remote_id)} storyRing={storyRing} />
  );
}

function ChatsListContent({
  tickets = [],
  loading = false,
  loadingMore = false,
  error = null,
  currentTicketId,
  onSelectTicket,
  onRetry,
  listRef,
  onScroll,
  sentinelRef,
  className = "",
  canParticipate = false,
  currentUserRemoteId = null,
  hideNames = false,
  onPinToggle = null,
  pinningTicketId = null,
  onArchiveToggle = null,
  onArchiveBulk = null,
  archiveView = false,
  topContent = null,
  externalAvatarImages = null,
  navigate = null,
}) {
  const canNavigate = typeof navigate === "function";
  const presence = usePresence();
  const typing = useTyping();
  const { openProfile } = useUserProfileModal();
  const isOnline = presence?.isOnline ?? (() => false);
  const [avatarImages, setAvatarImages] = useState({});
  const mergedAvatarImages = useMemo(
    () => ({ ...(externalAvatarImages || {}), ...avatarImages }),
    [externalAvatarImages, avatarImages]
  );
  const { storyAvatarStates } = useStories();
  const [openMenuTicketId, setOpenMenuTicketId] = useState(null);
  // حالتِ انتخابِ چند گفتگو، مثل تلگرام
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [selectionBusy, setSelectionBusy] = useState(false);
  const selectionMode = selectedIds.size > 0;
  const exitSelection = useCallback(() => setSelectedIds(new Set()), []);
  const toggleSelected = useCallback((ticketId) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(ticketId)) next.delete(ticketId);
      else next.add(ticketId);
      return next;
    });
  }, []);
  const startSelection = useCallback((ticketId) => {
    // یک لرزش کوچک تا معلوم شود حالت عوض شد
    try {
      if (typeof navigator !== "undefined" && navigator.vibrate) navigator.vibrate(15);
    } catch {
      // بعضی مرورگرها اجازه نمی‌دهند
    }
    setSelectedIds(new Set([ticketId]));
  }, []);

  // در حالت انتخاب، سربرگ «پیام‌ها» کنار می‌رود و نوار انتخاب جایش را می‌گیرد
  useEffect(() => {
    if (typeof document === "undefined") return undefined;
    const root = document.documentElement;
    if (selectionMode) root.classList.add("hami-selecting");
    else root.classList.remove("hami-selecting");
    return () => root.classList.remove("hami-selecting");
  }, [selectionMode]);

  const setTicketsSeen = useCallback(async (ids, seen, { withUndo = true } = {}) => {
    const list = [...ids];
    if (!list.length) return;
    try {
      await bulkSetTicketsSeen(list, seen);
      const n = list.length.toLocaleString("fa-IR");
      const text = seen
        ? (list.length > 1 ? `${n} گفتگو خوانده شد` : "خوانده شد")
        : (list.length > 1 ? `${n} گفتگو خوانده‌نشده شد` : "خوانده‌نشده شد");
      // برگرداندن فقط برای «خوانده‌نشده»؛ تیکِ خوانده‌شدن را نمی‌شود از طرفِ مقابل پس گرفت
      showNotification({
        className: "app-success-toast",
        autoClose: 4000,
        message:
          !seen && withUndo ? (
            <span className="seen-undo-toast">
              <span>{text}</span>
              <button
                type="button"
                className="seen-undo-toast__btn"
                onClick={() => setTicketsSeen(list, true, { withUndo: false })}
              >
                برگرداندن
              </button>
            </span>
          ) : (
            text
          ),
      });
    } catch (err) {
      showErrorToast(toUserMessage(err?.message, "انجام نشد. دوباره تلاش کنید."));
      refreshTicketsList();
    }
  }, []);
  const [quickChatInfoTicket, setQuickChatInfoTicket] = useState(null);
  const [quickChatGuestOpen, setQuickChatGuestOpen] = useState(false);
  const [marhamInfoTicket, setMarhamInfoTicket] = useState(null);
  const [marhamGuestOpen, setMarhamGuestOpen] = useState(false);
  const menuCloseGuardRef = useRef(false);
  const menuCloseGuardTimerRef = useRef(null);
  const longPressStateRef = useRef({
    timer: null,
    startX: 0,
    startY: 0,
    ticketId: null,
    fired: false,
  });

  // پر کردن کش آواتارها بر اساس داده‌ای که از بکند همراه لیست تیکت‌ها برمی‌گردد
  useEffect(() => {
    if (isBrowserOffline()) return;
    if (!tickets.length) return;
    setAvatarImages((prev) => {
      const next = { ...prev };
      tickets.forEach((ticket) => {
        const applyFromUser = (user) => {
          if (!user?.remote_id || user.hide_avatar) return;
          if (next[user.remote_id] !== undefined) return;
          next[user.remote_id] = getPazireshAvatarUrl(user.remote_id);
        };
        applyFromUser(ticket.owner);
        applyFromUser(ticket.assignee);
        applyFromUser(ticket._searchParticipant);
      });
      return next;
    });
  }, [tickets]);

  useEffect(() => {
    if (!selectionMode) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") exitSelection();
    };
    window.history.pushState({ hamiSelection: true }, "");
    const onPop = () => exitSelection();
    window.addEventListener("keydown", onKey);
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("popstate", onPop);
      if (window.history.state?.hamiSelection) window.history.back();
    };
  }, [selectionMode, exitSelection]);

  // گفتگویی که از فهرست بیرون رفت (فیلتر، بایگانی) از انتخاب هم بیرون برود
  useEffect(() => {
    if (!selectionMode) return;
    const visible = new Set(tickets.map((t) => t.id));
    setSelectedIds((prev) => {
      const next = new Set([...prev].filter((id) => visible.has(id)));
      return next.size === prev.size ? prev : next;
    });
  }, [tickets, selectionMode]);

  const runSelectionAction = useCallback(
    async (kind) => {
      const ids = [...selectedIds];
      if (!ids.length || selectionBusy) return;
      // نتیجه فوراً روی صفحه؛ کارِ سرور در پس‌زمینه، و اگر شکست خورد برمی‌گردد
      exitSelection();
      if (kind === "read") setTicketsSeen(ids, true);
      else if (kind === "unread") setTicketsSeen(ids, false);
      else if (kind === "archive") {
        const byId = new Map(tickets.map((t) => [t.id, t]));
        const list = ids.map((id) => byId.get(id)).filter(Boolean);
        if (onArchiveBulk) onArchiveBulk(list);
        else if (onArchiveToggle) {
          setSelectionBusy(true);
          Promise.all(list.map((t) => onArchiveToggle(t))).finally(() => setSelectionBusy(false));
        }
      }
    },
    [selectedIds, selectionBusy, setTicketsSeen, onArchiveToggle, onArchiveBulk, tickets, exitSelection]
  );

  const showInitialSkeleton = loading && tickets.length === 0 && !error;

  const warmTicketForOpen = useCallback((ticket) => {
    seedTicketStubFromListItem(ticket);
    prefetchTicket(ticket.id);
  }, []);

  useEffect(() => {
    if (!topContent) return;
    const frame = requestAnimationFrame(() => {
      requestAnimationFrame(() => notifyBootShellReady());
    });
    return () => cancelAnimationFrame(frame);
  }, [topContent, showInitialSkeleton, tickets.length, loading, error]);

  const armMenuCloseGuard = useCallback(() => {
    menuCloseGuardRef.current = true;
    if (menuCloseGuardTimerRef.current) {
      window.clearTimeout(menuCloseGuardTimerRef.current);
    }
    menuCloseGuardTimerRef.current = window.setTimeout(() => {
      menuCloseGuardRef.current = false;
      menuCloseGuardTimerRef.current = null;
    }, 400);
  }, []);

  const closeOpenMenu = useCallback(() => {
    armMenuCloseGuard();
    setOpenMenuTicketId(null);
  }, [armMenuCloseGuard]);

  const handleMenuOpenedChange = useCallback(
    (ticketId, open) => {
      if (!open) armMenuCloseGuard();
      setOpenMenuTicketId(open ? ticketId : null);
    },
    [armMenuCloseGuard]
  );

  const isListOpenBlocked = useCallback(
    () => openMenuTicketId != null || menuCloseGuardRef.current,
    [openMenuTicketId]
  );

  useEffect(
    () => () => {
      if (menuCloseGuardTimerRef.current) {
        window.clearTimeout(menuCloseGuardTimerRef.current);
      }
    },
    []
  );

  const handleBackdropPointerDown = useCallback(
    (e) => {
      e.preventDefault();
      e.stopPropagation();
      closeOpenMenu();
    },
    [closeOpenMenu]
  );

  const clearTicketLongPress = useCallback(() => {
    const state = longPressStateRef.current;
    if (state.timer) {
      window.clearTimeout(state.timer);
      state.timer = null;
    }
  }, []);

  const openTicketActionsMenu = useCallback(
    (ticketId) => {
      if (openMenuTicketId === ticketId) return;
      setOpenMenuTicketId(ticketId);
    },
    [openMenuTicketId]
  );

  const handleTicketContextMenu = useCallback(
    (e, ticketId, showActionsMenu) => {
      if (!showActionsMenu || isMobileChatListInteraction()) return;
      if (shouldSkipTicketActionsMenuForEventTarget(e.target)) return;
      e.preventDefault();
      e.stopPropagation();
      openTicketActionsMenu(ticketId);
    },
    [openTicketActionsMenu]
  );

  const handleTicketTouchStart = useCallback(
    (e, ticketId, showActionsMenu) => {
      if (!showActionsMenu || !isMobileChatListInteraction()) return;
      if (e.touches.length !== 1) return;
      if (shouldSkipTicketActionsMenuForEventTarget(e.target)) return;

      const touch = e.touches[0];
      const state = longPressStateRef.current;
      const onAvatar = !!e.target.closest?.(".ticket-avatar-wrapper");
      clearTicketLongPress();
      state.startX = touch.clientX;
      state.startY = touch.clientY;
      state.ticketId = ticketId;
      state.fired = false;
      state.timer = window.setTimeout(() => {
        state.timer = null;
        state.fired = true;
        // مثل تلگرام: نگه داشتن روی عکس، پیش‌نمایش گفتگو. روی بقیه‌ی ردیف، حالت انتخاب
        if (onAvatar) openTicketActionsMenu(ticketId);
        else startSelection(ticketId);
        if (typeof navigator !== "undefined" && navigator.vibrate) {
          navigator.vibrate(10);
        }
      }, TICKET_LIST_LONG_PRESS_MS);
    },
    [clearTicketLongPress, openTicketActionsMenu, startSelection]
  );

  const handleTicketTouchMove = useCallback(
    (e) => {
      const state = longPressStateRef.current;
      if (!state.timer || e.touches.length !== 1) return;
      const touch = e.touches[0];
      const dx = touch.clientX - state.startX;
      const dy = touch.clientY - state.startY;
      if (
        Math.abs(dx) > TICKET_LIST_LONG_PRESS_MOVE_TOLERANCE ||
        Math.abs(dy) > TICKET_LIST_LONG_PRESS_MOVE_TOLERANCE
      ) {
        clearTicketLongPress();
      }
    },
    [clearTicketLongPress]
  );

  const handleTicketTouchEnd = useCallback(() => {
    clearTicketLongPress();
  }, [clearTicketLongPress]);

  const shouldSuppressTicketOpenAfterLongPress = useCallback((ticketId) => {
    const state = longPressStateRef.current;
    if (!state.fired || state.ticketId !== ticketId) return false;
    state.fired = false;
    state.ticketId = null;
    return true;
  }, []);

  useEffect(
    () => () => {
      clearTicketLongPress();
    },
    [clearTicketLongPress]
  );

  return (
    <div
      className={`chats-list${openMenuTicketId != null ? " chats-list--menu-open" : ""}${selectionMode ? " chats-list--selecting" : ""} ${className}`.trim()}
      ref={listRef}
      onScroll={onScroll}
      aria-busy={showInitialSkeleton || undefined}
    >
      {openMenuTicketId != null &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="ticket-actions-menu-backdrop"
            onPointerDown={handleBackdropPointerDown}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            role="presentation"
            aria-hidden
          />,
          document.body
        )}
      {selectionMode && (
        <div className="chats-select-bar" role="toolbar" aria-label="گفتگوهای انتخاب‌شده">
          <button type="button" className="chats-select-bar__close" onClick={exitSelection} aria-label="لغو انتخاب">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
          <span className="chats-select-bar__count">
            {selectedIds.size.toLocaleString("fa-IR")} انتخاب شده
          </span>
          <button
            type="button"
            className="chats-select-bar__all"
            onClick={() =>
              setSelectedIds((prev) =>
                prev.size === tickets.length ? new Set() : new Set(tickets.map((t) => t.id))
              )
            }
          >
            {selectedIds.size === tickets.length ? "برداشتن همه" : "انتخاب همه"}
          </button>
        </div>
      )}
      {selectionMode &&
        typeof document !== "undefined" &&
        createPortal(
          <div className="chats-select-actions" role="toolbar" aria-label="کار روی انتخاب‌شده‌ها">
            <button type="button" disabled={selectionBusy} onClick={() => runSelectionAction("read")}>
              <IconMarkRead />
              خوانده شد
            </button>
            <button type="button" disabled={selectionBusy} onClick={() => runSelectionAction("unread")}>
              <IconMarkUnread />
              خوانده‌نشده
            </button>
            {onArchiveToggle && (
              <button type="button" disabled={selectionBusy} onClick={() => runSelectionAction("archive")}>
                <IconArchiveSmall />
                {archiveView ? "برگرداندن" : "بایگانی"}
              </button>
            )}
          </div>,
          document.body
        )}
      {showInitialSkeleton ? (
        <ChatsListBootContent showStories={!!topContent} animate={false} />
      ) : (
        <>
      {!error && topContent}
      {!loading && error && (
        <ErrorState
          message={error}
          onRetry={onRetry}
          retrying={loading}
          showRetry={!!onRetry}
          embedded
          showBack={false}
        />
      )}
      {!loading && !error && tickets.length === 0 && (
        <div className="chats-list__empty">گفتگویی یافت نشد.</div>
      )}
      {!error && tickets.length > 0 &&
        tickets.map((ticket) => {
          const isReopenPending = isAssigneeReopenPending(ticket, currentUserRemoteId);
          const isSelected = currentTicketId && Number(currentTicketId) === ticket.id;
          // مثل تلگرام: زیر اسم، آخرین پیام (قبلاً اولین پیام گفتگو نشان داده می‌شد)
          const rawPreview = ticket.last_message_content ||
              (ticket.last_message_attachment ? "" : ticket.first_message_content) ||
              "";
          const formattedPreview = formatPreviewForList(rawPreview);
          const time = formatTimeForList(ticket.updated_at || ticket.created_at);
          const ticketStatus = ticket.ticket_status ?? 0;
          const statusClass = getStatusClass(ticketStatus);
          const isCurrentUserOwner =
            currentUserRemoteId != null &&
            ticket.owner?.remote_id != null &&
            Number(ticket.owner.remote_id) === Number(currentUserRemoteId);
          const isActive = isCurrentUserOwner
            ? ticketStatus === 1
            : [0, 2, 3, 4].includes(ticketStatus);
          const displayUnreadCount = isSelected
            ? 0
            : Math.max(0, Number(ticket.unread_count) || 0);
          const isPinned = !!ticket.is_pinned;
          const isMarkedUnread = !isSelected && ticket.marked_unread === true && displayUnreadCount === 0;
          const isChecked = selectedIds.has(ticket.id);
          const isPinning = pinningTicketId === ticket.id;
          const isClosed = ticketStatus === 5;
          const isMenuOpen = openMenuTicketId === ticket.id;
          const showActionsMenu = !hideNames && canNavigate;
          const rowParts = hideNames
            ? { conversationTitle: getTicketTitle(ticket), people: [] }
            : getTicketListRowParts(ticket, currentUserRemoteId);

          return (
            <div
              key={ticket.id}
              role="button"
              tabIndex={0}
              className={`chats-list__item modern-ticket-item ${isSelected && !selectionMode ? "selected" : ""} ${isActive ? "active" : ""} ${isPinned ? "pinned" : ""}${isChecked ? " is-checked" : ""}`}
              aria-pressed={selectionMode ? isChecked : undefined}
              onPointerDown={(e) => {
                if (isListOpenBlocked()) {
                  e.preventDefault();
                  e.stopPropagation();
                  return;
                }
                warmTicketForOpen(ticket);
              }}
              onClick={(e) => {
                // لمس داخل پیش‌نمایش (که در کد زیر همین ردیف است ولی روی صفحه جداست) مال منوست، نه ردیف
                if (!e.currentTarget.contains(e.target)) return;
                if (shouldSuppressTicketOpenAfterLongPress(ticket.id)) {
                  e.preventDefault();
                  e.stopPropagation();
                  return;
                }
                if (isListOpenBlocked()) {
                  e.preventDefault();
                  e.stopPropagation();
                  return;
                }
                if (selectionMode) {
                  e.preventDefault();
                  toggleSelected(ticket.id);
                  return;
                }
                onSelectTicket?.(ticket.id);
              }}
              onClickCapture={(e) => {
                // لمس داخل پیش‌نمایش (که در کد زیر همین ردیف است ولی روی صفحه جداست) مال منوست، نه ردیف
                if (!e.currentTarget.contains(e.target)) return;
                // بعد از نگه داشتن انگشت (حتی روی عکس مخاطب)، رها کردن نباید گفتگو یا پروفایل را باز کند
                if (shouldSuppressTicketOpenAfterLongPress(ticket.id)) {
                  e.preventDefault();
                  e.stopPropagation();
                  return;
                }
                // در حالت انتخاب، لمس هر جای ردیف (حتی عکس) فقط انتخاب را عوض کند
                if (selectionMode) {
                  e.preventDefault();
                  e.stopPropagation();
                  toggleSelected(ticket.id);
                }
              }}
              onContextMenu={(e) => {
                // روی گوشی، نوار «کپی/ترجمه» سیستم نیاید. نگه داشتن را خودمان می‌گیریم
                if (selectionMode || isMobileChatListInteraction()) {
                  e.preventDefault();
                  return;
                }
                handleTicketContextMenu(e, ticket.id, showActionsMenu);
              }}
              onTouchStart={(e) => handleTicketTouchStart(e, ticket.id, showActionsMenu && !selectionMode)}
              onTouchMove={handleTicketTouchMove}
              onTouchEnd={handleTicketTouchEnd}
              onTouchCancel={handleTicketTouchEnd}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  if (isListOpenBlocked()) return;
                  onSelectTicket?.(ticket.id);
                }
              }}
              data-can-participate={canParticipate ? "true" : "false"}
              data-status={statusClass}
            >
              {showActionsMenu && (
                <TicketListActionsMenu
                  ticket={ticket}
                  isPinned={isPinned}
                  isOwner={isCurrentUserOwner}
                  isClosed={isClosed}
                  isPinning={isPinning}
                  isVisible
                  opened={isMenuOpen}
                  onOpenedChange={(open) => handleMenuOpenedChange(ticket.id, open)}
                  onPinToggle={onPinToggle}
                  onArchiveToggle={onArchiveToggle}
                  archiveView={archiveView}
                  currentTicketId={currentTicketId}
                  onNavigateAway={() => navigate("/chats")}
                  peekTitle={rowParts.conversationTitle}
                  peekSubtitle={formatTicketPeopleLine(rowParts.people)}
                  peekAvatar={
                    <TicketListAvatar
                      ticket={ticket}
                      currentUserRemoteId={currentUserRemoteId}
                      avatarImages={mergedAvatarImages}
                      storyAvatarStates={{}}
                      isOnline={isOnline}
                    />
                  }
                  currentUserRemoteId={currentUserRemoteId}
                  onOpenTicket={() => onSelectTicket?.(ticket.id)}
                  onStartSelection={startSelection}
                  onSetSeen={(ids, seen) => setTicketsSeen(ids, seen)}
                  isUnread={displayUnreadCount > 0 || isMarkedUnread}
                />
              )}
              {selectionMode && (
                <span className={`ticket-select-circle${isChecked ? " is-on" : ""}`} aria-hidden>
                  {isChecked && (
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M5 12.5l4.5 4.5L19 7" />
                    </svg>
                  )}
                </span>
              )}
              <div className="ticket-avatar-wrapper">
                <TicketListAvatar
                  ticket={ticket}
                  currentUserRemoteId={currentUserRemoteId}
                  avatarImages={mergedAvatarImages}
                  storyAvatarStates={storyAvatarStates}
                  isOnline={isOnline}
                  onAvatarClick={(userId, opts) => {
                    const s = storyAvatarStates[userId];
                    if (canNavigate && s?.has_story && s?.story_id) {
                      navigate(`/stories/${s.story_id}?only=1`);
                    } else {
                      openProfile(userId, { ...opts, currentUserRemoteId: currentUserRemoteId ?? undefined });
                    }
                  }}
                />
              </div>
              <div className="ticket-content">
                <div className="ticket-header">
                  <div className="ticket-title-row">
                    <h3 className="ticket-title">
                      <span className="ticket-title-text" title={rowParts.conversationTitle}>
                        {rowParts.conversationTitle}
                      </span>
                      {isReopenPending && (
                        <span
                          className="chat-page-indicator chat-page-indicator--reopen chat-page-indicator--list"
                          title="درخواست بازگشایی گفتگو"
                        >
                          <span className="chat-page-indicator__text">درخواست بازگشایی</span>
                        </span>
                      )}
                      {isMarhamTicket(ticket) && (
                        <button
                          type="button"
                          className="chat-page-indicator chat-page-indicator--marham chat-page-indicator--list"
                          title="مَرهَم — نمایش اطلاعات"
                          aria-label="مَرهَم — نمایش اطلاعات"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (isTicketAssigneeViewer(ticket, currentUserRemoteId)) {
                              setMarhamInfoTicket(ticket);
                            } else {
                              setMarhamGuestOpen(true);
                            }
                          }}
                        >
                          <span className="chat-page-indicator__marham-icon" aria-hidden>
                            ❣
                          </span>
                        </button>
                      )}
                      {!isMarhamTicket(ticket) && isQuickChatTicket(ticket) && (
                        <button
                          type="button"
                          className="chat-page-indicator chat-page-indicator--quick-chat chat-page-indicator--list chat-page-indicator--list-icon"
                          title="گفت‌وگوی سریع — نمایش اطلاعات"
                          aria-label="گفت‌وگوی سریع — نمایش اطلاعات"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (isQuickChatAssigneeViewer(ticket, currentUserRemoteId)) {
                              setQuickChatInfoTicket(ticket);
                            } else {
                              setQuickChatGuestOpen(true);
                            }
                          }}
                        >
                          <QuickChatIcon className="chat-page-indicator__icon" size={12} />
                        </button>
                      )}
                    </h3>
                    <div className="ticket-header-right">
                      {isPinned && !hideNames && (
                        <span className="ticket-pin-indicator" title="سنجاق شده" aria-label="سنجاق شده">
                          <IconPin filled />
                        </span>
                      )}
                      <span className="ticket-time">{time}</span>
                    </div>
                  </div>
                </div>
                {(() => {
                  const peopleLine = rowParts.people.length > 0 ? formatTicketPeopleLine(rowParts.people) : "";
                  const statusMap = typing?.getStatusForTicket?.(ticket.id);
                  const otherIds = [];
                  if (currentUserRemoteId != null && ticket.owner?.remote_id != null && ticket.assignee?.remote_id != null) {
                    if (Number(ticket.owner.remote_id) === Number(currentUserRemoteId)) otherIds.push(Number(ticket.assignee.remote_id));
                    else if (Number(ticket.assignee.remote_id) === Number(currentUserRemoteId)) otherIds.push(Number(ticket.owner.remote_id));
                    else {
                      otherIds.push(Number(ticket.owner.remote_id), Number(ticket.assignee.remote_id));
                    }
                  }
                  const typingStatus = statusMap && otherIds.length ? otherIds.map((rid) => statusMap.get(rid)).find(Boolean) : null;
                  const hasMessagePreview =
                    Boolean(formattedPreview.html || getPreview(rawPreview) || ticket.last_message_attachment || ticket.last_message_owner);
                  const showPeopleSep = peopleLine && (typingStatus || hasMessagePreview);
                  const showPreview = peopleLine || hasMessagePreview || isActive || typingStatus;
                  if (!showPreview) return null;
                  return (
                    <div className="ticket-preview-text">
                      {peopleLine && (
                        <span className="ticket-people-wrap" title={peopleLine}>
                          <span className="ticket-people-text">{peopleLine}</span>
                          {showPeopleSep && (
                            <span className="ticket-people-sep" aria-hidden="true">
                              ·
                            </span>
                          )}
                        </span>
                      )}
                      {typingStatus ? (
                        <span className={`ticket-preview-typing-status ticket-preview-typing-status--${typingStatus}`} aria-live="polite">
                          {typingStatus === "typing" && (
                            <>
                              <span className="ticket-preview-typing-icon" aria-hidden>
                                <svg xmlns="http://www.w3.org/2000/svg" width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z" /></svg>
                              </span>
                              در حال نوشتن...
                            </>
                          )}
                          {typingStatus === "recording" && (
                            <>
                              <TicketPreviewAudioIcon />
                              در حال ضبط صدا...
                            </>
                          )}
                        </span>
                      ) : (
                        <div className="ticket-preview-text__clip">
                          {ticket.last_message_owner ? <span className="ticket-preview-sender">شما:</span> : null}
                          {betaP24SenderEnabled &&
                          !ticket.last_message_owner &&
                          isPaziresh24SystemMessage({
                            sender_remote_id: ticket.last_message_sender_remote_id,
                            auto_reply_kind: ticket.last_message_auto_reply_kind,
                            created_at: ticket.last_message_created_at,
                          }) ? (
                            <span className="ticket-preview-sender">پذیرش۲۴:</span>
                          ) : null}
                          {ticket.last_message_attachment && (
                            <AttachmentIcon attachment={ticket.last_message_attachment} />
                          )}
                          {(formattedPreview.html || getPreview(rawPreview)) ? (
                            formattedPreview.html ? (
                              <span
                                className="ticket-preview-text-content"
                                dangerouslySetInnerHTML={{ __html: formattedPreview.html }}
                              />
                            ) : (
                              <span className="ticket-preview-text-content">{getPreview(rawPreview)}</span>
                            )
                          ) : ticket.last_message_attachment ? (
                            <span className="ticket-preview-text-content ticket-preview-attachment-label">
                              {attachmentPreviewLabel(ticket.last_message_attachment)}
                            </span>
                          ) : (
                            <span className="ticket-preview-text-content ticket-preview-text-spacer" aria-hidden />
                          )}
                        </div>
                      )}
                      {isMarkedUnread && (
                        <span className="ticket-status-icons">
                          <span className="ticket-marked-unread-dot" aria-label="خوانده‌نشده" />
                        </span>
                      )}
                      {displayUnreadCount > 0 && (
                        <span className="ticket-status-icons">
                          <span
                            className="active-indicator-badge"
                            aria-label={`${displayUnreadCount} پیام خوانده‌نشده`}
                          >
                            {displayUnreadCount > 99 ? "99+" : displayUnreadCount}
                          </span>
                        </span>
                      )}
                    </div>
                  );
                })()}
              </div>
            </div>
          );
        })}
      {!error && tickets.length > 0 && loadingMore && (
        <div className="chats-list__load-more">
          <GlassLoadIndicator label="در حال بارگذاری گفتگوها" />
        </div>
      )}
      {!error && tickets.length > 0 && <div ref={sentinelRef} className="chats-list__sentinel" aria-hidden />}
      <QuickChatInfoModal
        open={!!quickChatInfoTicket}
        onClose={() => setQuickChatInfoTicket(null)}
        ticket={quickChatInfoTicket}
        currentUserRemoteId={currentUserRemoteId}
      />
      <QuickChatGuestInfoModal open={quickChatGuestOpen} onClose={() => setQuickChatGuestOpen(false)} />
      <MarhamInfoModal open={!!marhamInfoTicket} onClose={() => setMarhamInfoTicket(null)} />
      <MarhamGuestInfoModal open={marhamGuestOpen} onClose={() => setMarhamGuestOpen(false)} />
        </>
      )}
    </div>
  );
}

export default function ChatsList(props) {
  const navigate = useNavigate();
  return <ChatsListContent {...props} navigate={navigate} />;
}

/** For portals/modals outside React Router (e.g. forward destination picker). */
export function ChatsListWithoutRouter(props) {
  return <ChatsListContent {...props} navigate={null} />;
}
