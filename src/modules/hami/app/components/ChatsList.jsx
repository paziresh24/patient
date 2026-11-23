/**
 * ChatsList – لیست گفت‌وگوها (آیتم‌های تیکت) برای نمایش در سایدبار یا هر جای دیگر.
 * فقط نمایش و تعامل با لیست؛ داده از طریق props می‌آید.
 * مطابق فرانت قدیمی: کلیک کنید، mention و لینک‌ها با استایل mention-symbol نمایش داده می‌شوند.
 * اگر کاربر owner باشد: آواتار و نام assignee بعد از عنوان. اگر assignee باشد: آواتار و نام owner. اگر هیچ‌کدام نباشد: آواتار و نام هر دو.
 */

import { useState, useEffect, useLayoutEffect, useCallback, useMemo, useRef } from "react";
import { canUse } from "../support/capabilities";
import { isSupportMode } from "../support/mode";
import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "../router";
import { useBrowserBackToClose } from "../hooks/useBrowserBackToClose";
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
import { peekTicketMessages, seedTicketStubFromListItem } from "../utils/prefetchTicket";
import { getPazireshAvatarUrl } from "../utils/pazireshAvatarUrl";
import {
  shareTicketLink,
  confirmCloseTicket,
  confirmDeleteTicket,
  refreshTicketsList,
} from "../utils/ticketChatActions";
import { formatChatListTime } from "../utils/persianDate.js";
import { formatPreviewForList, getPreview } from "../utils/chatListPreview.js";
import { readTicketsListAnchor } from "../utils/ticketsListScrollMemory";
import { betaP24SenderEnabled, isPaziresh24SystemMessage } from "../utils/betaP24Sender";
import "../utils/betaComposer"; // ظاهر طرح تازه، همان جای قبلی تا ترتیب CSS عوض نشود
import GlassLoadIndicator from "./GlassLoadIndicator";
import cn from "@/common/utils/classNames";
import ArchiveIcon from "../icons/ArchiveIcon";
import ImageIcon from "../icons/ImageIcon";
import VideoIcon from "../icons/VideoIcon";
import MicIcon from "../icons/MicIcon";
import FileIcon from "../icons/FileIcon";
import PinIcon from "../icons/PinIcon";
import ExternalLinkIcon from "../icons/ExternalLinkIcon";
import LockIcon from "../icons/LockIcon";
import CheckCircleIcon from "../icons/CheckCircleIcon";
import DoubleCheckIcon from "../icons/DoubleCheckIcon";
import MarkUnreadIcon from "../icons/MarkUnreadIcon";
import ShareIcon from "@/common/components/icons/share";
import TrashIcon from "@/common/components/icons/trash";
import CloseIcon from "@/common/components/icons/close";
import CheckIcon from "@/common/components/icons/check";
import EditIcon from "@/common/components/icons/edit";
import AnnouncementTicketRow from "./AnnouncementTicketRow";
import { bulkSetTicketsSeen } from "../utils/ticketSeenBulk";
import { showErrorToast, showSnackbar } from "../utils/notifications";
import { toUserMessage } from "../utils/userMessage";

const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const TICKET_LIST_LONG_PRESS_MS = 500;
const TICKET_LIST_LONG_PRESS_MOVE_TOLERANCE = 8;

function isMobileChatListInteraction() {
  if (typeof window === "undefined") return false;
  // a touch screen, not a narrow window: with a mouse, right-click opens the menu at any width
  return window.matchMedia("(hover: none) and (pointer: coarse)").matches;
}

/** آیا کلیک/لمس روی این هدف نباید منوی اکشن گفت‌وگو را باز کند؟ */
function shouldSkipTicketActionsMenuForEventTarget(target) {
  if (!target?.closest) return false;
  if (
    target.closest(
      "a, button:not([data-avatar-btn]), textarea, input, select, [role='link']"
    )
  ) {
    return true;
  }
  const roleButton = target.closest("[role='button']");
  return !!(roleButton && !roleButton.hasAttribute("data-chat-row"));
}
const CHAT_LIST_AVATAR_SIZE = 52;

// A doctor with years of chats keeps thousands of them loaded (2,327 on one phone). Drawing them all
// at once froze the page for 5–9 s on «همه», and every «typing…» / online event drew them all again
// (~180 ms each, back to back), so taps went unanswered. Rows are drawn in steps instead: the first
// screenfuls at once, the next step just before the user scrolls to it.
export const ROWS_FIRST_RENDER = 60;
export const ROWS_RENDER_STEP = 60;

/** rows to draw at first: enough to reach the row the user was reading before opening a chat */
function rowsNeededForAnchor(tickets) {
  const anchor = readTicketsListAnchor();
  if (!anchor) return ROWS_FIRST_RENDER;
  const i = tickets.findIndex((t) => String(t.id) === anchor.ticketId);
  return i < 0 ? ROWS_FIRST_RENDER : Math.max(ROWS_FIRST_RENDER, i + ROWS_RENDER_STEP);
}

// Sizes live in CSS vars set on the list root (phone-first: 46 / 42 / 38px). Fallbacks keep the avatar
// sane when it renders outside the list (the ChatPeek portal).
const LIST_ROOT_VARS =
  // Telegram mobile: 52px avatar, 70px row, 12px gaps; one fixed avatar column so every name starts on the same line
  "[--chat-list-avatar-size:52px] [--chat-list-avatar-dual-width:52px] [--chat-list-item-pad-y:9px] [--chat-list-item-pad-x:12px] [--chat-list-item-gap:12px] [--chat-list-content-gap:3px] [--chat-list-time-width:4.35em] [--hami-story-ring-pad:2px] " +
  "[--chat-list-avatar-story-outer:calc(var(--chat-list-avatar-size)_+_2_*_var(--hami-story-ring-pad))] " +
  "[@media(max-width:360px)]:[--chat-list-avatar-size:48px] [@media(max-width:360px)]:[--chat-list-avatar-dual-width:48px] [@media(max-width:360px)]:[--chat-list-item-pad-x:10px] [@media(max-width:360px)]:[--chat-list-item-gap:10px]";

const ROW_BASE =
  "relative flex min-h-[70px] [@media(max-width:360px)]:min-h-[66px] shrink-0 cursor-pointer select-none items-center gap-[var(--chat-list-item-gap,10px)] px-[var(--chat-list-item-pad-x,11px)] py-[var(--chat-list-item-pad-y,11px)] text-start [font-family:inherit] transition-colors duration-200 [-webkit-tap-highlight-color:transparent] [-webkit-touch-callout:none] " +
  // thin separator that starts after the avatar, like Telegram
  "after:pointer-events-none after:absolute after:bottom-0 after:end-0 after:start-[calc(var(--chat-list-item-pad-x,11px)_+_var(--chat-list-avatar-size,46px)_+_var(--chat-list-item-gap,10px))] after:h-px after:bg-black/[0.06] last:after:hidden " +
  "[contain-intrinsic-size:auto_62px] [contain:layout_style_paint] [content-visibility:auto]";

const SELECT_ACTION_BTN =
  "flex flex-1 cursor-pointer flex-col items-center gap-1 border-0 bg-transparent px-1 pb-3 pt-2.5 text-[13px] font-semibold text-primary [font-family:inherit] disabled:cursor-progress disabled:opacity-50";
// 40px target on the time's side only, so a tap on the title still opens the chat
const INDICATOR_HIT = "relative before:absolute before:-inset-y-3.5 before:-end-7 before:start-0";
const INDICATOR =
  "ms-1 inline-flex shrink-0 items-center gap-[3px] rounded-none border-0 bg-transparent p-0 align-middle shadow-none transition-[opacity,transform] duration-100 hover:opacity-[0.72] active:scale-[0.98] [font-family:inherit]";
const STATUS_ICONS = "ms-auto inline-flex shrink-0 items-center gap-[5px]";
const PREVIEW_TEXT =
  "line-clamp-1 min-w-0 flex-1 break-words leading-[1.3] [font-feature-settings:'ss02'] [overflow-wrap:anywhere] [&_.mention-symbol]:mx-0.5 [&_.mention-symbol]:inline [&_.mention-symbol]:font-medium [&_.mention-symbol]:text-primary [&_.quickchat-preview-action]:font-bold [&_.quickchat-preview-action]:underline [&_.quickchat-preview-action]:underline-offset-2";
const ATTACH_ICON = "inline-flex shrink-0 items-center leading-[0] text-slate-500 [&_svg]:size-3.5";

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
  return `گفت‌وگو #${toPersianDigits(ticket.id)}`;
}

/** نام نمایشی برای عنوان تیکت (همیشه عنوان تیکت یا fallback) */
function getTicketTitle(ticket) {
  return ticket.title || `گفت‌وگو #${toPersianDigits(ticket.id)}`;
}

/** متن نتیجهٔ جستجو با کلمهٔ پیداشده پررنگ؛ در ردیف یک‌خطی، خودِ کلمه باید دیده شود */
function HighlightedText({ text, query }) {
  const q = String(query || "").trim();
  const at = q ? text.toLowerCase().indexOf(q.toLowerCase()) : -1;
  if (at < 0) return text;
  return (
    <>
      {at > 20 ? `…${text.slice(at - 12, at)}` : text.slice(0, at)}
      <mark className="bg-transparent font-medium text-primary">{text.slice(at, at + q.length)}</mark>
      {text.slice(at + q.length)}
    </>
  );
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
 * ردیف عنوان لیست: خط اول عنوان گفت‌وگو؛ خط دوم نام افراد (متن ساده).
 */
export function getTicketListRowParts(ticket, currentUserRemoteId) {
  const conversationTitle = getTicketTitle(ticket);
  // support: a request is named by its title, never by the person on the other side
  // (the title the support backend wrote from what the user asked, when there is one; else the form's title)
  if (isSupportMode()) return { conversationTitle: ticket.ai_title || conversationTitle, people: [] };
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

  // فهرست تازه (beta): گفت‌وگوی دونفره با اسم طرف مقابل نشان داده می‌شود و موضوع می‌رود خط دوم
  // فقط وقتی گفت‌وگو واقعاً دونفره است (من یک طرفم و طرف دیگر مشخص است)، نه گروه
  const isOneToOne = (isOwner && !!ticket.assignee) || (isAssignee && !!ticket.owner);
  if (isOneToOne && people.length === 1) {
    // عنوان خودکار «گفت‌وگوی فلانی با فلانی» تکرار اسم است، فقط موضوع واقعی نشان داده می‌شود
    const isAutoTitle = !ticket.title || /^(گفتگوی|گفت‌وگوی)\s/.test(ticket.title);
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

function TicketPreviewAudioIcon({ className = "" }) {
  return (
    <span className={cn(ATTACH_ICON, className)} aria-hidden>
      <MicIcon />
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
  switch (fileType) {
    case "image":
      return (
        <span className={ATTACH_ICON} aria-hidden>
          <ImageIcon />
        </span>
      );
    case "audio":
      return <TicketPreviewAudioIcon />;
    case "video":
      return (
        <span className={ATTACH_ICON} aria-hidden>
          <VideoIcon />
        </span>
      );
    case "pdf":
      return (
        <span className={ATTACH_ICON} aria-hidden>
          <FileIcon />
        </span>
      );
    case "document":
      return (
        <span className={ATTACH_ICON} aria-hidden>
          <FileIcon />
        </span>
      );
    default:
      return (
        <span className={ATTACH_ICON} aria-hidden>
          <FileIcon />
        </span>
      );
  }
}

// Avatar wrappers: `ring` means a story ring (shared .hami-story-ring supplies the gradient, padding and
// inline-grid); the ring is bigger than the avatar so the avatar keeps its own size inside it.
const AVATAR_WRAP = {
  single: "relative box-border inline-flex size-[var(--chat-list-avatar-size,48px)] shrink-0 items-center justify-center overflow-visible",
  singleRing: "relative box-border shrink-0 !size-[var(--chat-list-avatar-story-outer,52px)]",
  dual: "absolute inset-0 box-border size-full overflow-visible",
  dualRing: "relative box-border !size-full",
};
const AVATAR_IMG = {
  single: "box-border size-full overflow-hidden rounded-full font-bold text-white group-hover/av:brightness-95",
  ring: "box-border !size-[var(--chat-list-avatar-size,48px)] max-h-[var(--chat-list-avatar-size,46px)] max-w-[var(--chat-list-avatar-size,46px)] overflow-hidden rounded-full group-hover/av:brightness-95",
  dual: "absolute inset-0 box-border size-full overflow-hidden rounded-full border-2 border-white font-bold text-white group-hover/av:brightness-95",
};
const AVATAR_DOT =
  "avatar-online-dot pointer-events-none absolute z-[2] box-border size-2.5 rounded-full border-2 border-white bg-green-500";
const AVATAR_BTN = "group/av cursor-pointer border-0 bg-transparent p-0";
const AVATAR_BTN_SINGLE = "relative inline-flex shrink-0 items-center justify-center overflow-visible size-[var(--chat-list-avatar-size,48px)]";
const AVATAR_BTN_SINGLE_RING = "relative inline-flex shrink-0 items-center justify-center overflow-visible size-[var(--chat-list-avatar-story-outer,52px)]";
const AVATAR_BTN_DUAL = "absolute size-[calc(var(--chat-list-avatar-size,52px)_*_0.7)] overflow-visible";
const AVATAR_BTN_DUAL_RING = "absolute size-[calc(var(--chat-list-avatar-size,52px)_*_0.7_+_4px)] overflow-visible";

/** یک آواتار (با تصویر یا حرف اول و رنگ). storyRing: 'unseen' | 'seen' | null برای بوردر استوری. */
function TicketUserAvatar({
  user,
  avatarImages,
  size = CHAT_LIST_AVATAR_SIZE,
  // "single" | "dual-front" | "dual-back": where this avatar sits in the list row
  variant = "single",
  isOnline = false,
  storyRing = null,
}) {
  if (!user?.remote_id) return null;
  const url = user.hide_avatar
    ? null
    : avatarImages[user.remote_id] ?? getPazireshAvatarUrl(user.remote_id);
  const dual = variant !== "single";
  const wrapClass = storyRingWrapClass(
    storyRing,
    dual ? (storyRing ? AVATAR_WRAP.dualRing : AVATAR_WRAP.dual) : storyRing ? AVATAR_WRAP.singleRing : AVATAR_WRAP.single
  );
  return (
    <div className={wrapClass}>
      <UserAvatar
        remoteId={user.remote_id}
        fullName={getUserDisplayName(user)}
        avatarUrl={url}
        className={storyRing ? AVATAR_IMG.ring : dual ? AVATAR_IMG.dual : AVATAR_IMG.single}
        style={{
          fontSize: size <= 24 ? 10 : size <= 36 ? 14 : 18,
        }}
      />
      {isOnline && (
        <span
          className={cn(
            AVATAR_DOT,
            variant === "dual-back"
              ? "bottom-0 start-0"
              : dual
                ? "bottom-0 end-0"
                : storyRing
                  ? "bottom-[var(--hami-story-ring-pad,3px)] end-[var(--hami-story-ring-pad,3px)]"
                  : "bottom-0 end-0"
          )}
          aria-hidden
        />
      )}
    </div>
  );
}

const IconArchive = () => (
  <ArchiveIcon className="h-[18px] w-[18px]" />
);

const IconPin = ({ filled = false }) => (
  <PinIcon className="h-4 w-4" fill={filled ? "currentColor" : "none"} />
);

const IconShare = () => (
  <ShareIcon className="h-4 w-4" />
);

const IconOpenInNewTab = () => (
  <ExternalLinkIcon className="h-4 w-4" />
);

const IconCloseTicket = () => (
  <LockIcon className="h-4 w-4" />
);

const IconDelete = () => (
  <TrashIcon className="h-4 w-4" />
);

const IconSelect = () => (
  <CheckCircleIcon className="h-4 w-4" />
);

const IconMarkUnread = () => (
  <MarkUnreadIcon className="h-4 w-4" />
);

const IconMarkRead = () => (
  <DoubleCheckIcon className="h-4 w-4" />
);

const IconArchiveSmall = () => (
  <ArchiveIcon className="h-5 w-5" />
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
        refreshTicketsList({ removedId: ticket.id });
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
      label: "باز کردن گفت‌وگو",
      onClick: (e) => {
        e.stopPropagation();
        closeMenu();
        onOpenTicket?.();
      },
    },
    onStartSelection && canUse("bulkSelect") && {
      key: "select",
      icon: <IconSelect />,
      label: "انتخاب",
      onClick: (e) => {
        e.stopPropagation();
        closeMenu();
        onStartSelection(ticket.id);
      },
    },
    onSetSeen && canUse("markSeen") && {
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
    onArchiveToggle && canUse("archive") && {
      key: "archive",
      icon: <IconArchive />,
      label: archiveView ? "برگرداندن از بایگانی" : "بایگانی",
      onClick: handleArchive,
    },
    { key: "share", icon: <IconShare />, label: "اشتراک‌گذاری لینک", onClick: handleShare },
    isOwner && !isClosed && canUse("ticketClose") && {
      key: "close",
      icon: <IconCloseTicket />,
      label: closing ? "در حال بستن..." : "بستن گفت‌وگو",
      onClick: handleClose,
      disabled: closing,
    },
    isOwner && canUse("ticketDelete") && {
      key: "delete",
      icon: <IconDelete />,
      label: deleting ? "در حال حذف..." : "حذف گفت‌وگو",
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
      <div className={AVATAR_WRAP.single}>
        <UserAvatar
          remoteId={searchParticipant.remote_id}
          fullName={getUserDisplayName(searchParticipant)}
          avatarUrl={avatarUrl}
          className={AVATAR_IMG.single}
          style={{ fontSize: 18 }}
        />
      </div>
    );
    if (!onAvatarClick) {
      return <div className={cn(AVATAR_BTN, AVATAR_BTN_SINGLE)}>{avatarNode}</div>;
    }
    return (
      <button
        type="button"
        data-avatar-btn
        className={cn(AVATAR_BTN, AVATAR_BTN_SINGLE)}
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
      <div className={AVATAR_WRAP.single}>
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
          className={AVATAR_IMG.single}
          style={{ fontSize: 16, visibility: neutralUser ? undefined : "hidden" }}
        />
      </div>
    );
  }

  if (isNeither && ticket.owner && ticket.assignee) {
    const ownerRing = getStoryRing(storyAvatarStates, ticket.owner?.remote_id);
    const assigneeRing = getStoryRing(storyAvatarStates, ticket.assignee?.remote_id);
    return (
      <div
        className={cn(
          "relative size-[var(--chat-list-avatar-size,52px)] shrink-0 overflow-visible"
        )}
      >
        <button
          type="button"
          data-avatar-btn
          className={cn(AVATAR_BTN, ownerRing ? AVATAR_BTN_DUAL_RING : AVATAR_BTN_DUAL, "bottom-0 start-0 z-[2]")}
          onClick={(e) => {
            e.stopPropagation();
            onAvatarClick?.(ticket.owner?.remote_id, {
            userDisplayName: ticket.owner ? (ticket.owner.full_name || ticket.owner.name || "کاربر") : undefined,
          });
          }}
          aria-label="مشاهده پروفایل"
        >
          <TicketUserAvatar user={ticket.owner} avatarImages={avatarImages} size={CHAT_LIST_AVATAR_SIZE} variant="dual-front" isOnline={isOnline(ticket.owner?.remote_id)} storyRing={ownerRing} />
        </button>
        <button
          type="button"
          data-avatar-btn
          className={cn(AVATAR_BTN, assigneeRing ? AVATAR_BTN_DUAL_RING : AVATAR_BTN_DUAL, "end-0 top-0 z-[1]")}
          onClick={(e) => {
            e.stopPropagation();
            onAvatarClick?.(ticket.assignee?.remote_id, {
            userDisplayName: ticket.assignee ? (ticket.assignee.full_name || ticket.assignee.name || "کاربر") : undefined,
          });
          }}
          aria-label="مشاهده پروفایل"
        >
          <TicketUserAvatar user={ticket.assignee} avatarImages={avatarImages} size={CHAT_LIST_AVATAR_SIZE} variant="dual-back" isOnline={isOnline(ticket.assignee?.remote_id)} storyRing={assigneeRing} />
        </button>
      </div>
    );
  }

  const userToShow = isOwner ? ticket.assignee : ticket.owner;
  if (!userToShow) {
    /* وقتی کاربر owner است و assignee نداریم، یا assignee است و owner نداریم، آواتار/نام خودش را نشان ندهیم */
    const neutralLabel = getTicketTitle(ticket);
    return (
      <div className={AVATAR_WRAP.single}>
        <UserAvatar
          remoteId={ticket.id}
          fullName={neutralLabel}
          avatarUrl={null}
          className={AVATAR_IMG.single}
          style={{ fontSize: 16 }}
        />
      </div>
    );
  }

  const storyRing = getStoryRing(storyAvatarStates, userToShow?.remote_id);
  return onAvatarClick ? (
    <button
      type="button"
      data-avatar-btn
      className={cn(AVATAR_BTN, storyRing ? AVATAR_BTN_SINGLE_RING : AVATAR_BTN_SINGLE)}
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
  loadMoreError = false,
  onRetryMore = null,
  // nothing to show yet, but the next pages may have some: a loader, not the empty text
  moreRowsPending = false,
  emptyText = "گفت‌وگویی یافت نشد.",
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
  // search results carry no reliable status: no «waiting for reply» dot there
  showWaitingDot = true,
  // search rows are partial (no unread state, a made-up owner): only actions they can back up
  partialData = false,
  highlightQuery = "",
  onPinToggle = null,
  pinningTicketId = null,
  onArchiveToggle = null,
  onArchiveBulk = null,
  archiveView = false,
  topContent = null,
  externalAvatarImages = null,
  navigate = null,
  routePath = null,
  // a new list (another tab, the archive) starts again from the first rows
  rowsResetKey = null,
}) {
  const canNavigate = typeof navigate === "function";
  const presence = usePresence();
  const typing = useTyping();
  const { openProfile } = useUserProfileModal();
  const isOnline = presence?.isOnline ?? (() => false);
  // پر کردن آواتارها بر اساس داده‌ای که از بکند همراه لیست تیکت‌ها برمی‌گردد — in the same render as the
  // rows (it used to be an effect, so every row drew its letter first and the photo a frame later)
  const avatarImages = useMemo(() => {
    const next = {};
    if (isBrowserOffline()) return next;
    const applyFromUser = (user) => {
      if (!user?.remote_id || user.hide_avatar) return;
      if (next[user.remote_id] !== undefined) return;
      next[user.remote_id] = getPazireshAvatarUrl(user.remote_id);
    };
    tickets.forEach((ticket) => {
      applyFromUser(ticket.owner);
      applyFromUser(ticket.assignee);
      applyFromUser(ticket._searchParticipant);
    });
    return next;
  }, [tickets]);
  const mergedAvatarImages = useMemo(
    () => ({ ...(externalAvatarImages || {}), ...avatarImages }),
    [externalAvatarImages, avatarImages]
  );
  const { storyAvatarStates } = useStories();
  const [openMenuTicketId, setOpenMenuTicketId] = useState(null);
  // حالتِ انتخابِ چند گفت‌وگو، مثل تلگرام
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [selectionBusy, setSelectionBusy] = useState(false);
  const selectionMode = selectedIds.size > 0;
  const exitSelection = useCallback(() => setSelectedIds(new Set()), []);
  // ردیف اطلاع‌رسانی گفت‌وگو نیست: در انتخاب، شمارش و کارهای گروهی حساب نمی‌شود
  const selectableTickets = useMemo(() => tickets.filter((t) => !t.__isAnnouncement), [tickets]);
  const allSelected = selectedIds.size === selectableTickets.length;
  const toggleSelected = useCallback((ticketId) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(ticketId)) next.delete(ticketId);
      else next.add(ticketId);
      return next;
    });
  }, []);
  const startSelection = useCallback((ticketId) => {
    if (!canUse("bulkSelect")) return; // support: no multi-select (its actions are Hami's)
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

  // Rows appear at once: no load-in on the first view, a page loaded by scrolling or a tab switch.
  // Only meaningful motion stays: a chat that moves up or down the list glides to its new place (FLIP),
  // and one or two chats that newly arrive at the top fade in. offsetTop is relative to the list, so
  // scrolling never counts as a move.
  const rowTopsRef = useRef(new Map());
  useLayoutEffect(() => {
    if (typeof document === "undefined") return;
    const rows = [...document.querySelectorAll("[data-chat-row][data-ticket-id]")];
    const prev = rowTopsRef.current;
    const next = new Map();
    const tops = rows.map((r) => r.offsetTop);
    rows.forEach((r, i) => next.set(r.dataset.ticketId, tops[i]));
    rowTopsRef.current = next;
    const calm = !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches && rows.length <= 120;
    if (!calm || !prev.size) return;
    const fresh = rows.filter((r) => !prev.has(r.dataset.ticketId));
    const gone = [...prev.keys()].filter((id) => !next.has(id)).length;
    // a tab switch or a reload swaps the whole set: it simply shows, nothing glides across
    if (fresh.length > 2 && gone > 2) return;
    const arrivals = fresh.length <= 2 && fresh.every((r) => rows.indexOf(r) < 3) ? fresh : [];
    rows.forEach((r, i) => {
      if (!r.animate) return;
      const was = prev.get(r.dataset.ticketId);
      if (was != null && Math.abs(was - tops[i]) > 1) {
        r.animate([{ transform: `translateY(${was - tops[i]}px)` }, { transform: "translateY(0)" }], { duration: 360, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
      } else if (arrivals.includes(r)) {
        r.animate([{ opacity: 0, transform: "translateY(-8px)" }, { opacity: 1, transform: "none" }], { duration: 260, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
      }
    });
  }, [tickets]);

  const hasRowsToShow = tickets.length > 0;
  useEffect(() => {
    if (!hasRowsToShow) return undefined;
    const t = setTimeout(() => document.documentElement.setAttribute("data-rows-animated", ""), 1200);
    return () => clearTimeout(t);
  }, [hasRowsToShow]);

  const setTicketsSeen = useCallback(async (ids, seen) => {
    const list = [...ids];
    if (!list.length) return;
    try {
      await bulkSetTicketsSeen(list, seen);
      // مثل تلگرام: خوانده شدن پیامی ندارد و خودِ ردیف نشانش می‌دهد
      if (seen) return;
      const n = list.length.toLocaleString("fa-IR");
      const text = list.length > 1 ? `${n} گفت‌وگو خوانده‌نشده شد` : "خوانده‌نشده شد";
      showSnackbar(text, { duration: 4000, action: { label: "برگرداندن", onClick: () => setTicketsSeen(list, true) } });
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

  useEffect(() => {
    if (!selectionMode) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") exitSelection();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectionMode, exitSelection]);
  // the site's history binding: Back closes selection, and an entry left under a new page is skipped
  useBrowserBackToClose(selectionMode, exitSelection, "selection");
  // leaving the list ends selection, or its toolbar (portalled to body) stays over the next page
  useEffect(() => () => exitSelection(), [routePath, exitSelection]);

  // گفت‌وگویی که از فهرست بیرون رفت (فیلتر، بایگانی) از انتخاب هم بیرون برود
  useEffect(() => {
    if (!selectionMode) return;
    const visible = new Set(tickets.map((t) => t.id));
    setSelectedIds((prev) => {
      const next = new Set([...prev].filter((id) => visible.has(id)));
      return next.size === prev.size ? prev : next;
    });
  }, [tickets, selectionMode]);

  // ردیفی که پیش‌نمایشش باز است از فهرست رفت: پیش‌نمایش با ردیف رفته، پرده‌ی نامرئی نماند
  useEffect(() => {
    if (openMenuTicketId == null) return;
    if (error || !tickets.some((t) => t.id === openMenuTicketId)) setOpenMenuTicketId(null);
  }, [tickets, error, openMenuTicketId]);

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

  const [rowLimit, setRowLimit] = useState(() => rowsNeededForAnchor(tickets));
  const [rowLimitKey, setRowLimitKey] = useState(rowsResetKey);
  if (rowLimitKey !== rowsResetKey) {
    // during render, so the long list is never drawn whole even once
    setRowLimitKey(rowsResetKey);
    setRowLimit(ROWS_FIRST_RENDER);
  }
  // the list often arrives after the first render: still reach the remembered row
  const anchorCheckedRef = useRef(false);
  useLayoutEffect(() => {
    if (anchorCheckedRef.current || tickets.length === 0) return;
    anchorCheckedRef.current = true;
    const need = rowsNeededForAnchor(tickets);
    setRowLimit((n) => (need > n ? need : n));
  }, [tickets]);
  const visibleTickets = useMemo(
    () => (tickets.length > rowLimit ? tickets.slice(0, rowLimit) : tickets),
    [tickets, rowLimit]
  );
  const rowsPending = visibleTickets.length < tickets.length;
  const growSentinelRef = useRef(null);
  useEffect(() => {
    if (!rowsPending || typeof IntersectionObserver === "undefined") return undefined;
    const el = growSentinelRef.current;
    if (!el) return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setRowLimit((n) => n + ROWS_RENDER_STEP);
      },
      { root: listRef?.current || null, rootMargin: "1200px 0px", threshold: 0 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [rowsPending, rowLimit, listRef]);

  const warmTimerRef = useRef(null);
  useEffect(() => () => clearTimeout(warmTimerRef.current), []);
  const warmTicketForOpen = useCallback((ticket) => {
    // a touch is not an open yet (scroll, long-press peek): only the read-only messages route
    seedTicketStubFromListItem(ticket, currentUserRemoteId);
    void peekTicketMessages(ticket, currentUserRemoteId);
  }, [currentUserRemoteId]);

  // the first chats' latest messages, once the list has settled: opening one then shows its
  // messages at once instead of an empty chat for the server round trip
  useEffect(() => {
    if (loading || !tickets.length) return undefined;
    const top = tickets.filter((t) => !t.__isAnnouncement).slice(0, 15);
    let cancelled = false;
    const run = async () => {
      for (let i = 0; i < top.length && !cancelled; i += 2) {
        // an open chat's own requests come first
        if (document.visibilityState === "hidden" || /\/chats\/\d/.test(window.location.pathname)) return;
        await Promise.all(top.slice(i, i + 2).map((t) => peekTicketMessages(t, currentUserRemoteId)));
      }
    };
    const timer = setTimeout(run, 400);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [tickets, loading, currentUserRemoteId]);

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
      if (!showActionsMenu) return;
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
      clearTicketLongPress();
      state.startX = touch.clientX;
      state.startY = touch.clientY;
      state.ticketId = ticketId;
      state.fired = false;
      state.timer = window.setTimeout(() => {
        state.timer = null;
        state.fired = true;
        // مثل تلگرام: نگه داشتن روی هر جای ردیف، پیش‌نمایش و منوی گفت‌وگو؛ «انتخاب» در همان منوست
        openTicketActionsMenu(ticketId);
        if (typeof navigator !== "undefined" && navigator.vibrate) {
          navigator.vibrate(10);
        }
      }, TICKET_LIST_LONG_PRESS_MS);
    },
    [clearTicketLongPress, openTicketActionsMenu]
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
      className={cn(
        // no layout containment: it would hold the fixed selection bar inside the scrolling list
        "chats-list bg-white pb-1 [contain:style]",
        LIST_ROOT_VARS,
        // an error state fills the list instead of stacking under the stories strip
        "has-[>.error-state--embedded]:flex has-[>.error-state--embedded]:min-h-0 has-[>.error-state--embedded]:flex-col",
        className
      )}
      ref={listRef}
      onScroll={onScroll}
      aria-busy={showInitialSkeleton || undefined}
      // loaded rows not drawn yet: the next page from the server is not needed (TicketsSidebar reads this)
      data-rows-pending={rowsPending ? "" : undefined}
    >
      {openMenuTicketId != null &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            data-hide-bottom-nav=""
            className="fixed inset-0 z-[10040] touch-none bg-slate-900/10 animate-[doctor-backdrop-in_0.14s_ease]"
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
        <div
          // above 768px it sits on the header's place and these margins cancel its height, so no row moves
          className="tg-bar-in-down sticky top-0 z-20 mb-[calc(var(--tickets-sidebar-header-height,64px)_-_56px)] mt-[calc(-1_*_var(--tickets-sidebar-header-height,64px))] flex h-14 min-h-14 items-center gap-1 bg-white px-1 text-slate-900 shadow-[0_1px_0_rgba(0,0,0,0.06)] [@media(max-width:768px)]:fixed [@media(max-width:768px)]:m-0 [@media(max-width:768px)]:end-0 [@media(max-width:768px)]:start-0 [@media(max-width:768px)]:top-0 [@media(max-width:768px)]:z-[10050] [@media(max-width:768px)]:h-auto [@media(max-width:768px)]:min-h-[calc(56px+env(safe-area-inset-top,0px))] [@media(max-width:768px)]:pt-[env(safe-area-inset-top,0px)]"
          role="toolbar"
          aria-label="گفت‌وگوهای انتخاب‌شده"
        >
          <button type="button" className="inline-flex h-12 w-12 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 text-slate-700 active:bg-black/[0.06]" onClick={exitSelection} aria-label="لغو انتخاب">
            <CloseIcon className="h-5 w-5" aria-hidden />
          </button>
          <span className="text-base font-medium">
            {selectedIds.size.toLocaleString("fa-IR")} انتخاب شده
          </span>
          <button
            type="button"
            className="me-2 ms-auto h-10 cursor-pointer border-0 bg-transparent px-2 text-sm font-medium text-primary [font-family:inherit]"
            onClick={() => setSelectedIds(allSelected ? new Set() : new Set(selectableTickets.map((t) => t.id)))}
          >
            {allSelected ? "برداشتن همه" : "انتخاب همه"}
          </button>
        </div>
      )}
      {selectionMode &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            data-hide-bottom-nav=""
            className="tg-bar-in-up fixed bottom-0 end-0 start-0 z-[10040] flex border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom,0px)] shadow-[0_-2px_12px_rgba(0,0,0,0.06)] [@media(min-width:768px)]:end-auto [@media(min-width:768px)]:w-[var(--chats-list-pane-width,380px)]"
            role="toolbar"
            aria-label="کار روی انتخاب‌شده‌ها"
          >
            <button type="button" className={SELECT_ACTION_BTN} disabled={selectionBusy} onClick={() => runSelectionAction("read")}>
              <IconMarkRead />
              خوانده شد
            </button>
            <button type="button" className={SELECT_ACTION_BTN} disabled={selectionBusy} onClick={() => runSelectionAction("unread")}>
              <IconMarkUnread />
              خوانده‌نشده
            </button>
            {onArchiveToggle && (
              <button type="button" className={SELECT_ACTION_BTN} disabled={selectionBusy} onClick={() => runSelectionAction("archive")}>
                <IconArchiveSmall />
                {archiveView ? "برگرداندن" : "بایگانی"}
              </button>
            )}
          </div>,
          document.body
        )}
      {showInitialSkeleton ? (
        <>
          {/* the archive row and banners are known from the device: skeleton rows start where the real ones will */}
          {topContent}
          <ChatsListBootContent showStories={false} listCount={8} animate={false} />
        </>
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
          title={isBrowserOffline() ? "اتصال برقرار نیست" : undefined}
        />
      )}
      {!loading && !error && tickets.length === 0 && !moreRowsPending && !loadMoreError && (
        <div className="shrink-0 px-4 py-6 text-center text-sm text-slate-500 [@media(max-width:420px)]:px-3 [@media(max-width:420px)]:py-4 [@media(max-width:420px)]:text-[13px]">
          {emptyText}
        </div>
      )}
      {!error && tickets.length > 0 &&
        visibleTickets.map((ticket) => {
          if (ticket.__isAnnouncement) {
            return (
              <AnnouncementTicketRow
                key="announcement"
                ticket={ticket}
                rowClassName={ROW_BASE}
                previewClassName={PREVIEW_TEXT}
                disabled={selectionMode}
              />
            );
          }
          const isReopenPending = isAssigneeReopenPending(ticket, currentUserRemoteId);
          const isSelected = currentTicketId && Number(currentTicketId) === ticket.id;
          // مثل تلگرام: زیر اسم، آخرین پیام (قبلاً اولین پیام گفت‌وگو نشان داده می‌شد)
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
          const isSelectedRow = !!isSelected && !selectionMode;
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
              data-chat-row
              data-ticket-id={ticket.id}
              data-ticket-row-id={ticket.id}
              className={cn(
                ROW_BASE,
                // مثل تلگرام: ردیف انتخاب‌شده/منتظر پاسخ روشن، و روی ردیف‌های دیگر hover فقط با ماوس
                isSelectedRow
                  ? "bg-primary/[0.06]"
                  : isChecked
                    ? "bg-primary/[0.12]"
                    : "bg-white [@media(hover:hover)]:hover:bg-slate-50",
                openMenuTicketId != null && "pointer-events-none"
              )}
              aria-pressed={selectionMode ? isChecked : undefined}
              onPointerDown={(e) => {
                if (isListOpenBlocked()) {
                  e.preventDefault();
                  e.stopPropagation();
                  return;
                }
                // a finger that starts a scroll also lands on a row: warm the chat only if the touch stays
                // (the browser cancels the pointer as soon as it scrolls), not for every row a scroll starts on
                clearTimeout(warmTimerRef.current);
                warmTimerRef.current = setTimeout(() => warmTicketForOpen(ticket), e.pointerType === "mouse" ? 0 : 90);
              }}
              onPointerCancel={() => clearTimeout(warmTimerRef.current)}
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
                // the touch's own warm-up waits 90 ms (a scroll must not seed every row it starts on); a
                // quicker tap would open the chat before it, empty until the API answered. A click is an
                // open for sure: the list row's data goes in now, synchronously, before the chat renders.
                clearTimeout(warmTimerRef.current);
                seedTicketStubFromListItem(ticket, currentUserRemoteId);
                onSelectTicket?.(ticket.id);
              }}
              onClickCapture={(e) => {
                // بعد از نگه داشتن انگشت، کلیکِ رها کردن نباید گفت‌وگو یا پروفایل را باز کند و نه
                // پیش‌نمایشی که همان لحظه زیر انگشت باز شده را (آن هم در کد زیر همین ردیف است)
                if (shouldSuppressTicketOpenAfterLongPress(ticket.id)) {
                  e.preventDefault();
                  e.stopPropagation();
                  return;
                }
                // لمس داخل پیش‌نمایش (که در کد زیر همین ردیف است ولی روی صفحه جداست) مال منوست، نه ردیف
                if (!e.currentTarget.contains(e.target)) return;
                // در حالت انتخاب، لمس هر جای ردیف (حتی عکس) فقط انتخاب را عوض کند
                if (selectionMode) {
                  e.preventDefault();
                  e.stopPropagation();
                  toggleSelected(ticket.id);
                }
              }}
              onContextMenu={(e) => {
                // روی گوشی، نوار «کپی/ترجمه» سیستم نیاید؛ نگه داشتن انگشت را لمس خودمان می‌گیرد.
                // راست‌کلیک (ماوس، حتی در نمای موبایل) منوی گفت‌وگو را باز می‌کند
                if (selectionMode) {
                  e.preventDefault();
                  return;
                }
                if (longPressStateRef.current.timer || longPressStateRef.current.fired) {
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
                  isOwner={!partialData && isCurrentUserOwner}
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
                  onStartSelection={partialData ? null : startSelection}
                  onSetSeen={partialData ? null : (ids, seen) => setTicketsSeen(ids, seen)}
                  isUnread={displayUnreadCount > 0 || isMarkedUnread}
                />
              )}
              <div className="relative flex shrink-0 items-center justify-center" data-chat-avatar>
                {/* Telegram: a selected chat gets a check on its avatar; nothing in the row moves */}
                {selectionMode && isChecked && (
                  <span
                    className="tg-pop pointer-events-none absolute -bottom-0.5 -end-0.5 z-[2] flex size-[22px] items-center justify-center rounded-full border-2 border-white bg-primary text-white"
                    aria-hidden
                  >
                    <CheckIcon className="h-3 w-3" />
                  </span>
                )}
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
              <div className="flex min-w-0 flex-1 flex-col justify-center gap-[var(--chat-list-content-gap,2px)]">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 flex-1 items-center justify-between gap-1.5">
                    <h3 className="m-0 flex min-w-0 flex-1 flex-nowrap items-center gap-1 text-[14px] leading-5">
                      <span
                        className={cn(
                          "min-w-0 truncate",
                          isSelectedRow ? "font-medium text-primary" : "font-medium text-slate-900"
                        )}
                        title={rowParts.conversationTitle}
                      >
                        <HighlightedText text={rowParts.conversationTitle} query={highlightQuery} />
                      </span>
                      {isReopenPending && (
                        <span
                          className={cn(INDICATOR, "cursor-default text-amber-700")}
                          title="درخواست بازگشایی گفت‌وگو"
                        >
                          <span className="whitespace-nowrap text-[10px] font-semibold leading-[1.2] tracking-[-0.01em]">درخواست بازگشایی</span>
                        </span>
                      )}
                      {isMarhamTicket(ticket) && (
                        <button
                          type="button"
                          className={cn(INDICATOR, INDICATOR_HIT, "cursor-pointer text-green-700")}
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
                          <span className="shrink-0 text-[11px] leading-none" aria-hidden>
                            ❣
                          </span>
                        </button>
                      )}
                      {!isMarhamTicket(ticket) && isQuickChatTicket(ticket) && (
                        <button
                          type="button"
                          className={cn(INDICATOR, INDICATOR_HIT, "cursor-pointer leading-[0] text-primary")}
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
                          <QuickChatIcon className="block shrink-0 text-primary opacity-90" size={12} />
                        </button>
                      )}
                    </h3>
                    <div className="flex shrink-0 items-center gap-[5px]">
                      <span
                        className={cn(
                          "flex-none whitespace-nowrap text-[11px] leading-5 [font-feature-settings:'ss02']",
                          isSelectedRow ? "font-medium text-primary/70" : "font-normal text-slate-400"
                        )}
                      >
                        {time}
                      </span>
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
                  const showPeopleSep = Boolean(peopleLine && (typingStatus || hasMessagePreview));
                  const showPreview = peopleLine || hasMessagePreview || isActive || typingStatus;
                  if (!showPreview) return null;
                  return (
                    <div className="flex min-h-5 w-full min-w-0 items-center gap-1.5 text-[13px] font-normal leading-5 text-slate-500">
                      {peopleLine && (
                        <span
                          className="inline-flex min-w-0 max-w-[min(48%,140px)] shrink-0 items-center [@media(max-width:420px)]:max-w-[min(52%,120px)]"
                          title={peopleLine}
                        >
                          <span className="min-w-0 truncate align-middle text-xs font-normal text-slate-500">{peopleLine}</span>
                          {showPeopleSep && (
                            <span className="mx-1 shrink-0 select-none text-[10px] leading-none text-slate-400" aria-hidden="true">
                              ·
                            </span>
                          )}
                        </span>
                      )}
                      {typingStatus ? (
                        <span
                          className={cn(
                            "inline-flex min-w-0 flex-1 items-center gap-1 truncate text-sm",
                            "text-primary"
                          )}
                          aria-live="polite"
                        >
                          {typingStatus === "typing" && (
                            <>
                              <span className="inline-flex shrink-0" aria-hidden>
                                <EditIcon className="h-3.5 w-3.5" />
                              </span>
                              در حال نوشتن...
                            </>
                          )}
                          {typingStatus === "recording" && (
                            <>
                              <TicketPreviewAudioIcon className="text-primary" />
                              در حال ضبط صدا...
                            </>
                          )}
                        </span>
                      ) : (
                        <div className="flex min-w-0 flex-1 items-center gap-1 overflow-hidden">
                          {ticket.last_message_owner ? <span className="me-1 shrink-0 text-primary">شما:</span> : null}
                          {betaP24SenderEnabled &&
                          !ticket.last_message_owner &&
                          isPaziresh24SystemMessage({
                            sender_remote_id: ticket.last_message_sender_remote_id,
                            auto_reply_kind: ticket.last_message_auto_reply_kind,
                            created_at: ticket.last_message_created_at,
                          }) ? (
                            <span className="me-1 shrink-0 text-primary">پذیرش۲۴:</span>
                          ) : null}
                          {ticket.last_message_attachment && (
                            <AttachmentIcon attachment={ticket.last_message_attachment} />
                          )}
                          {(formattedPreview.html || getPreview(rawPreview)) ? (
                            highlightQuery ? (
                              <span className={PREVIEW_TEXT}>
                                <HighlightedText text={getPreview(rawPreview, 180)} query={highlightQuery} />
                              </span>
                            ) : formattedPreview.html ? (
                              <span
                                className={PREVIEW_TEXT}
                                dangerouslySetInnerHTML={{ __html: formattedPreview.html }}
                              />
                            ) : (
                              <span className={PREVIEW_TEXT}>{getPreview(rawPreview)}</span>
                            )
                          ) : ticket.last_message_attachment ? (
                            <span className={cn(PREVIEW_TEXT, "text-primary")}>
                              {attachmentPreviewLabel(ticket.last_message_attachment)}
                            </span>
                          ) : (
                            <span className="block min-h-[1.3em] min-w-0 flex-1" aria-hidden />
                          )}
                        </div>
                      )}
                      {isPinned && !hideNames && (
                        <span className={cn(STATUS_ICONS, "text-primary [&_svg]:size-[18px] [&_svg]:rotate-45")} title="سنجاق شده" aria-label="سنجاق شده">
                          <IconPin filled />
                        </span>
                      )}
                      {isMarkedUnread && (
                        <span className={STATUS_ICONS}>
                          <span className="tg-pop inline-block size-[22px] rounded-full bg-primary" aria-label="خوانده‌نشده" />
                        </span>
                      )}
                      {displayUnreadCount > 0 && (
                        <span className={STATUS_ICONS}>
                          <span
                            key={displayUnreadCount}
                            className="tg-pop inline-flex h-[22px] min-w-[22px] shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-[13px] font-semibold leading-none text-white [font-feature-settings:'ss02']"
                            aria-label={`${displayUnreadCount} پیام خوانده‌نشده`}
                          >
                            {displayUnreadCount > 99 ? "۹۹+" : displayUnreadCount.toLocaleString("fa-IR")}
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
      {!error && !loadMoreError && (tickets.length > 0 ? loadingMore : moreRowsPending) && (
        <div className="flex w-full shrink-0 items-center justify-center pb-3 pt-2">
          <GlassLoadIndicator label="در حال بارگذاری گفت‌وگوها" />
        </div>
      )}
      {!error && loadMoreError && (
        <div className="flex w-full shrink-0 items-center justify-center gap-3 px-4 pb-3 pt-2 text-[13px] text-slate-500">
          <span>ادامه‌ی فهرست بارگذاری نشد.</span>
          <button
            type="button"
            className="relative cursor-pointer border-0 bg-transparent font-medium text-primary [font-family:inherit] before:absolute before:-inset-x-2 before:-inset-y-3"
            onClick={onRetryMore}
          >
            تلاش دوباره
          </button>
        </div>
      )}
      {!error && rowsPending && (
        <div ref={growSentinelRef} data-rows-grow="" className="pointer-events-none invisible h-px w-full shrink-0" aria-hidden />
      )}
      {/* only under rows, as in hami-front: an empty unread tab does not page back through the whole history */}
      {!error && sentinelRef && tickets.length > 0 && <div ref={sentinelRef} className="pointer-events-none invisible h-px w-full shrink-0" aria-hidden />}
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
  const { pathname, search } = useLocation();
  return <ChatsListContent {...props} navigate={navigate} routePath={`${pathname}${search}`} />;
}

/** For portals/modals outside React Router (e.g. forward destination picker). */
export function ChatsListWithoutRouter(props) {
  return <ChatsListContent {...props} navigate={null} />;
}
