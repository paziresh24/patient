import Loading from "@/common/components/atom/loading";
import { toBrowserPath } from "../utils/hamiPaths";
/**
 * ChatHeader – هدر گفت‌وگو با نام و آواتار شخص مقابل، دکمه برگشت و اشتراک‌گذاری
 * مطابق فرانت قدیمی (ticketDataSidebarHeader)
 */

import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { openChatInfoSheet, useChatInfo } from "../utils/chatInfoStore";
import { betaCompactTopEnabled } from "../utils/betaCompactTop";
import { createPortal } from "react-dom";
import { useNavigate } from "../router";
import { leaveChat } from "../utils/chatReturn";
import { useDesktopSplitLayout } from "../hooks/useMediaQuery";
import { useBrowserBackToClose } from "../hooks/useBrowserBackToClose";
import { CACHE_KEYS, getCacheSync, setCache } from "../utils/appDataCache";
import { toast } from "../utils/notifications";
import classNames from "@/common/utils/classNames";
import Modal from "@/common/components/atom/modal";
import { SettingsButton, SettingsInput } from "@/common/components/settings/settingsList";
import { getApiUrl } from "../api/client";
import { usePresence } from "../context/PresenceContext";
import { useTyping } from "../context/TypingContext";
import { useUserProfileModal } from "../context/UserProfileModalContext";
import { isApiSuccessResponse, normalizeApiUserMessage } from "../api/client";
import { toUserMessage } from "../utils/userMessage";
import { useStories } from "../context/StoriesContext";
import { getAssigneeEligibility } from "../api/assigneeEligibility";
import { formatLastSeenCompact } from "../utils/lastSeen";
import ConnectionStatusLine, { useConnectionLine } from "./ConnectionStatusLine";
import UserAvatar from "./UserAvatar";
import { getPazireshAvatarUrl } from "../utils/pazireshAvatarUrl";
import { loadTicketsSidebarCacheFromStorage } from "../utils/ticketsSidebarLocalCache";
import { storyRingWrapClass } from "../utils/storyRingClass";
import { EasybookPaidBadge } from "./EasybookPaidIndicator";
import { MarhamIndicatorBadge, QuickChatIndicatorBadge } from "./ChatPageIndicators";
import BlockUserForm from "./BlockUserForm";
import TransferChatForm from "./TransferChatForm";
import ChatLifecycleUserOverrideSheet from "./ChatLifecycleUserOverrideSheet";
import { confirmUnblockUser } from "../api/blockUser";
import { useVardastBridge } from "../hooks/useVardastBridge";
import VoiceCallButton from "../voiceCall/VoiceCallButton";
import { canUse } from "../support/capabilities";
import { isSupportMode } from "../support/mode";
import { useCurrentUser } from "../context/CurrentUserContext";
import ThreeDotsIcon from "@/common/components/icons/threeDots";
import ShareIcon from "@/common/components/icons/share";
import EditIcon from "@/common/components/icons/edit";
import TrashIcon from "@/common/components/icons/trash";
import SparkleIcon from "@/common/components/icons/sparkle";
import CalenderIcon from "@/common/components/icons/calender";
import CommentIcon from "@/common/components/icons/comment";
import TransferIcon from "../icons/TransferIcon";
import LockIcon from "../icons/LockIcon";
import BlockIcon from "../icons/BlockIcon";
import MicIcon from "../icons/MicIcon";

const showSuccessToast = (message) => {
  if (message) toast.success(toUserMessage(message, "انجام شد."));
};
const showErrorToast = (message) => {
  if (message) toast.error(toUserMessage(message));
};

const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const OTHER_CHATS_BADGE_COMPACT_DELAY_MS = 5000;

// دکمه‌های گرد هدر (سه‌نقطه، بازگشت)
const HEADER_BTN =
  "flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 text-slate-700 transition-colors active:bg-black/[0.06] disabled:cursor-not-allowed disabled:opacity-70 [&_svg]:h-6 [&_svg]:w-6 [&_svg]:shrink-0";

// دکمه‌ی تماس صوتی (VoiceCallButton فایل دیگری است و همان کلاس‌های chat-header__btn را دارد)
const VOICE_CALL_BTN =
  "[&_.chat-header__btn--voice-call]:flex [&_.chat-header__btn--voice-call]:h-10 [&_.chat-header__btn--voice-call]:w-10 [&_.chat-header__btn--voice-call]:shrink-0 [&_.chat-header__btn--voice-call]:cursor-pointer [&_.chat-header__btn--voice-call]:items-center [&_.chat-header__btn--voice-call]:justify-center [&_.chat-header__btn--voice-call]:rounded-full [&_.chat-header__btn--voice-call]:border-0 [&_.chat-header__btn--voice-call]:bg-transparent [&_.chat-header__btn--voice-call]:p-0 [&_.chat-header__btn--voice-call]:text-slate-700 [&_.chat-header__btn--voice-call:active]:bg-black/[0.06] [&_.chat-header__btn--voice-call_svg]:h-6 [&_.chat-header__btn--voice-call_svg]:w-6";

// آیتم‌های منوی سه‌نقطه
const MENU_ITEM =
  "chat-header__more-item flex h-12 w-full min-w-0 cursor-pointer items-center gap-4 whitespace-nowrap border-0 bg-transparent px-4 text-start text-[15px] font-normal text-slate-900 transition-colors [direction:rtl] enabled:hover:bg-slate-100 enabled:active:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-70 [&_svg]:h-[22px] [&_svg]:w-[22px] [&_svg]:shrink-0 [&_svg]:text-slate-500";
const MENU_ITEM_DANGER =
  "chat-header__more-item chat-header__more-item--danger flex h-12 w-full min-w-0 cursor-pointer items-center gap-4 whitespace-nowrap border-0 bg-transparent px-4 text-start text-[15px] font-normal text-red-600 transition-colors [direction:rtl] enabled:hover:bg-red-50 enabled:active:bg-red-50 disabled:cursor-not-allowed disabled:opacity-70 [&_svg]:h-[22px] [&_svg]:w-[22px] [&_svg]:shrink-0 [&_svg]:text-red-600";
const PERSON_META_SEP =
  "hidden";
const PRESENCE =
  "min-w-0 basis-full truncate text-[13px] font-normal leading-[18px] text-slate-500";
const INDICATOR_IN_TITLE = "-ms-px hidden shrink-0 [@media(min-width:769px)]:block";

function toPersianDigits(n) {
  return String(n ?? "").replace(/\d/g, (d) => PERSIAN_DIGITS[parseInt(d, 10)]);
}

const otherChatsKey = (ticketId) => CACHE_KEYS.ticketData(`other-chats:${ticketId}`);

function ConversationTitleRow({ title, solo = false, titleIndicators = null }) {
  const TitleTag = solo ? "h1" : "p";
  const titleClassName = solo
    ? "m-0 w-auto min-w-0 max-w-full flex-[0_1_auto] truncate text-[15px] font-medium leading-6 text-[#222]"
    : "m-0 w-auto min-w-0 max-w-full flex-[0_1_auto] truncate text-xs font-normal leading-[1.3] text-slate-500";

  return (
    <div className="flex w-full min-w-0 max-w-full items-center gap-1 [@media(min-width:769px)]:gap-[3px]">
      <TitleTag className={titleClassName} title={title}>
        {title}
      </TitleTag>
      {titleIndicators}
    </div>
  );
}

function ChatHeaderTitleIndicators({
  showPaidBadge,
  onPaidBadgeClick,
  showQuickChatBadge,
  onQuickChatBadgeClick,
  showMarhamBadge,
  onMarhamBadgeClick,
}) {
  if (!showPaidBadge && !showQuickChatBadge && !showMarhamBadge) return null;

  return (
    <>
      {showPaidBadge && (
        <div className={INDICATOR_IN_TITLE}>
          <EasybookPaidBadge onClick={onPaidBadgeClick} variant="pill" />
        </div>
      )}
      {showQuickChatBadge && (
        <div className={INDICATOR_IN_TITLE}>
          <QuickChatIndicatorBadge onClick={onQuickChatBadgeClick} variant="pill" />
        </div>
      )}
      {showMarhamBadge && (
        <div className={INDICATOR_IN_TITLE}>
          <MarhamIndicatorBadge onClick={onMarhamBadgeClick} variant="pill" />
        </div>
      )}
    </>
  );
}

function ChangeTitleForm({ initialTitle, ticketId, onDone, onClose }) {
  const [value, setValue] = useState(initialTitle);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmed = value.trim();
    if (!trimmed) {
      setError("عنوان گفت‌وگو نمی‌تواند خالی باشد.");
      return;
    }
    if (trimmed.length > 255) {
      setError("عنوان نمی‌تواند بیشتر از ۲۵۵ کاراکتر باشد.");
      return;
    }
    if (trimmed === initialTitle.trim()) {
      onClose();
      return;
    }

    setSaving(true);
    setError("");
    try {
      const res = await fetch(getApiUrl(`/tickets/${ticketId}`), {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: trimmed }),
      });
      const data = await res.json().catch(() => ({}));
      if (isApiSuccessResponse(res, data)) {
        onDone(trimmed);
      } else {
        setError(normalizeApiUserMessage(data?.message) || "تغییر عنوان انجام نشد.");
      }
    } catch {
      setError("خطا در ارتباط با سرور.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <div className="rounded-[14px] bg-[#F2F2F2]">
        <SettingsInput
          aria-label="عنوان گفت‌وگو"
          value={value}
          onValueChange={(next) => {
            setValue(next);
            if (error) setError("");
          }}
          maxLength={255}
          autoFocus
          disabled={saving}
          error={!!error}
        />
      </div>
      {error && <p className="m-0 px-1 text-[13px] leading-5 text-red-500">{error}</p>}
      <SettingsButton type="submit" loading={saving}>
        ذخیره
      </SettingsButton>
    </form>
  );
}

export default function ChatHeader({
  ticket,
  ticketId,
  messages,
  showEasybookPaidIndicator = false,
  onPaidBadgeClick,
  showQuickChatIndicator = false,
  onQuickChatBadgeClick,
  showMarhamIndicator = false,
  onMarhamBadgeClick,
  onTicketUpdated,
  blockStatus = null,
  onBlockStatusChange,
}) {
  const vardast = useVardastBridge();
  const chatInfo = useChatInfo();
  const isDesktopSplit = useDesktopSplitLayout();
  // نوبت امروز یک خط زیر اسم
  const compactAppt =
    betaCompactTopEnabled && chatInfo.ticketId != null && String(chatInfo.ticketId) === String(ticket?.id ?? ticketId)
      ? chatInfo.todayAppointment
      : null;
  const navigate = useNavigate();
  const presence = usePresence();
  const typing = useTyping();
  const isOnline = presence?.isOnline ?? (() => false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  // the phone's Back closes the menu, not the chat
  useBrowserBackToClose(moreMenuOpen, () => setMoreMenuOpen(false), "chat-more-menu");
  const [confirmKind, setConfirmKind] = useState(null); // "delete" | "close"
  const [changeTitleOpen, setChangeTitleOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [closing, setClosing] = useState(false);
  const [unblocking, setUnblocking] = useState(false);
  const [lifecycleOverrideOpen, setLifecycleOverrideOpen] = useState(false);
  const [blockUserOpen, setBlockUserOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [menuPosition, setMenuPosition] = useState({ top: 0, bottom: 0, left: 12, width: 240 });
  const moreBtnRef = useRef(null);
  const menuPortalRef = useRef(null);
  const { openProfile } = useUserProfileModal();
  const { storyAvatarStates } = useStories();
  const [canManageAssigneeSettings, setCanManageAssigneeSettings] = useState(false);
  const [storyRing, setStoryRing] = useState(null);
  const [otherPersonStoryId, setOtherPersonStoryId] = useState(null);
  const [otherChatsCountState, setOtherChatsCountState] = useState({ ticketId: null, otherPersonId: null, count: 0 });
  const [otherChatsBadgeCompact, setOtherChatsBadgeCompact] = useState(false);
  const otherChatsFetchedRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    getAssigneeEligibility()
      .then((d) => {
        if (!cancelled) setCanManageAssigneeSettings(!!d.eligible);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // تلاش برای استنتاج remote_id کاربر فعلی مشابه MessageList
  const inferredCurrentUserId = useMemo(() => {
    if (!Array.isArray(messages)) return null;
    for (const msg of messages) {
      if (msg && msg.is_current_user_owner && msg.user?.remote_id != null) {
        return Number(msg.user.remote_id);
      }
    }
    return null;
  }, [messages]);

  // شناسه مؤثر کاربر برای تشخیص نقش (owner / assignee / viewer)
  // the signed-in user is known before the chat's full data: without it the call button (and what
  // depends on the viewer's side) appeared a moment after the chat had already been drawn
  const signedInRemoteId = useCurrentUser()?.remoteId ?? null;
  const effectiveUserRemoteId = useMemo(() => {
    if (!ticket) return inferredCurrentUserId ?? (signedInRemoteId != null ? Number(signedInRemoteId) : null);
    const viewedId = ticket.viewed_user_remote_id;
    const viewerId = ticket.viewer_remote_id;
    if (viewedId != null) return Number(viewedId);
    if (viewerId != null) return Number(viewerId);
    return inferredCurrentUserId ?? (signedInRemoteId != null ? Number(signedInRemoteId) : null);
  }, [ticket, inferredCurrentUserId, signedInRemoteId]);

  // شخص مقابل گفت‌وگو بر اساس نقش کاربر فعلی
  const otherPerson = useMemo(() => {
    if (!ticket || effectiveUserRemoteId == null) return null;
    const viewerId = Number(effectiveUserRemoteId);
    const ownerId =
      ticket.owner?.remote_id != null ? Number(ticket.owner.remote_id) : null;
    const assigneeId =
      ticket.assignee?.remote_id != null
        ? Number(ticket.assignee.remote_id)
        : null;

    const isOwner = ownerId != null && ownerId === viewerId;
    const isAssignee = assigneeId != null && assigneeId === viewerId;

    if (isOwner) return ticket.assignee || null;
    if (isAssignee) return ticket.owner || null;
    // اگر نه owner و نه assignee باشد (مثلاً viewer یا participant)،
    // مشابه TicketDataSidebar شخص مقابل را نشان نده؛ فقط عنوان گفت‌وگو نمایش داده می‌شود.
    return null;
  }, [ticket, effectiveUserRemoteId]);

  const reportMessageContext = useMemo(() => {
    if (!otherPerson?.remote_id || !Array.isArray(messages) || messages.length === 0) {
      return null;
    }
    const otherId = Number(otherPerson.remote_id);
    for (let index = messages.length - 1; index >= 0; index -= 1) {
      const message = messages[index];
      const senderId = Number(message?.sender_remote_id ?? message?.user?.remote_id ?? 0);
      if (senderId !== otherId || message?.id == null) continue;
      return {
        message,
        previousMessage: index > 0 ? messages[index - 1] : null,
        nextMessage: index + 1 < messages.length ? messages[index + 1] : null,
      };
    }
    return null;
  }, [messages, otherPerson?.remote_id]);

  const typingStatus = typing?.getStatus?.(ticketId, otherPerson?.remote_id) || null;

  useEffect(() => {
    const rid = otherPerson?.remote_id;
    if (!rid) {
      setStoryRing(null);
      setOtherPersonStoryId(null);
      return;
    }
    const s = storyAvatarStates[Number(rid)];
    if (!s?.has_story) {
      setStoryRing(null);
      setOtherPersonStoryId(null);
    } else {
      setStoryRing(s.seen_by_me ? "seen" : "unseen");
      setOtherPersonStoryId(s.story_id ?? null);
    }
  }, [otherPerson?.remote_id, storyAvatarStates]);

  useEffect(() => {
    if (!otherPerson?.remote_id || !ticketId) {
      setOtherChatsCountState({ ticketId: null, otherPersonId: null, count: 0 });
      otherChatsFetchedRef.current = false;
      return;
    }
    const currentTicketId = String(ticketId);
    const currentOtherPersonId = String(otherPerson.remote_id);
    setOtherChatsCountState({
      ticketId: currentTicketId,
      otherPersonId: currentOtherPersonId,
      count: Number(getCacheSync(otherChatsKey(currentTicketId), { allowStale: true })?.data) || 0,
    });
    if (otherChatsFetchedRef.current) return;
    otherChatsFetchedRef.current = true;
    const currentId = Number(ticketId);
    const excludeCurrent = (list) =>
      Array.isArray(list) ? list.filter((t) => t.id !== currentId) : [];
    const byId = new Map();
    let pending = 2;
    const setCountOnDone = (count) => {
      setCache(otherChatsKey(currentTicketId), count).catch(() => {});
      setOtherChatsCountState((s) =>
        s.ticketId === currentTicketId && s.otherPersonId === currentOtherPersonId
          ? { ...s, count }
          : s
      );
    };
    const merge = (list) => {
      excludeCurrent(list).forEach((t) => byId.set(t.id, t));
      pending -= 1;
      if (pending === 0) setCountOnDone(byId.size);
    };
    const base = () => {
      const p = new URLSearchParams();
      p.set("per_page", "50");
      p.set("page", "1");
      p.set("hostname", window.location.hostname || "");
      return p;
    };
    // Only a menu badge: wait until the messages have the connection to themselves.
    const timer = setTimeout(() => {
    fetch(getApiUrl(`/tickets?${base().toString()}&owner_id=${otherPerson.remote_id}`), {
      method: "GET",
      credentials: "include",
      headers: { "Cache-Control": "no-cache" },
    })
      .then((r) => (r.ok ? r.text() : Promise.reject()))
      .then((text) => (text?.trim() ? JSON.parse(text) : { status: "OK", data: [] }))
      .then((data) => merge(data.status === "OK" && Array.isArray(data.data) ? data.data : []))
      .catch(() => { pending -= 1; if (pending === 0) setCountOnDone(0); });
    fetch(getApiUrl(`/tickets?${base().toString()}&assignee_id=${otherPerson.remote_id}`), {
      method: "GET",
      credentials: "include",
      headers: { "Cache-Control": "no-cache" },
    })
      .then((r) => (r.ok ? r.text() : Promise.reject()))
      .then((text) => (text?.trim() ? JSON.parse(text) : { status: "OK", data: [] }))
      .then((data) => merge(data.status === "OK" && Array.isArray(data.data) ? data.data : []))
      .catch(() => { pending -= 1; if (pending === 0) setCountOnDone(0); });
    }, 1500);
    return () => {
      clearTimeout(timer);
      otherChatsFetchedRef.current = false;
    };
  }, [otherPerson?.remote_id, ticketId]);

  // the device's last count until the request (held back above) answers, so the badge is there with the avatar
  const savedOtherChatsCount = useMemo(
    () => (ticketId ? Number(getCacheSync(otherChatsKey(ticketId), { allowStale: true })?.data) || 0 : 0),
    [ticketId]
  );
  const otherChatsCount =
    otherChatsCountState?.ticketId === String(ticketId) &&
    otherChatsCountState?.otherPersonId === String(otherPerson?.remote_id ?? "")
      ? otherChatsCountState.count
      : savedOtherChatsCount;

  const showOtherChatsMenuItem = Boolean(!isSupportMode() && otherPerson && otherChatsCount > 0);
  const otherChatsCountLabel =
    otherChatsCount > 99 ? `${toPersianDigits(99)}+` : toPersianDigits(otherChatsCount);
  const otherChatsTitle = `${otherChatsCountLabel} گفت‌وگوی دیگر با این شخص`;

  useEffect(() => {
    if (!showOtherChatsMenuItem) {
      setOtherChatsBadgeCompact(false);
      return undefined;
    }
    setOtherChatsBadgeCompact(false);
    const timerId = window.setTimeout(() => {
      setOtherChatsBadgeCompact(true);
    }, OTHER_CHATS_BADGE_COMPACT_DELAY_MS);
    return () => window.clearTimeout(timerId);
  }, [showOtherChatsMenuItem, otherChatsCount, ticketId, otherPerson?.remote_id]);

  const otherPersonAvatarUrl = useMemo(
    () =>
      otherPerson?.hide_avatar
        ? null
        : otherPerson?.remote_id != null
          ? getPazireshAvatarUrl(otherPerson.remote_id)
          : null,
    [otherPerson?.hide_avatar, otherPerson?.remote_id]
  );
  const otherName = otherPerson?.full_name || otherPerson?.name || "";
  const ownerName = ticket?.owner?.full_name || ticket?.owner?.name || "";

  const isOwner = useMemo(() => {
    if (!ticket?.owner?.remote_id || ticket?.viewer_remote_id == null) return false;
    return Number(ticket.viewer_remote_id) === Number(ticket.owner.remote_id);
  }, [ticket?.owner?.remote_id, ticket?.viewer_remote_id]);

  const isAssignee = useMemo(() => {
    if (!ticket?.assignee?.remote_id || ticket?.viewer_remote_id == null) return false;
    return Number(ticket.viewer_remote_id) === Number(ticket.assignee.remote_id);
  }, [ticket?.assignee?.remote_id, ticket?.viewer_remote_id]);

  const canManageLifecycleOverride =
    canManageAssigneeSettings &&
    (isAssignee || ticket?.is_current_user_admin) &&
    ticket?.owner?.remote_id != null;

  const isClosed = ticket?.ticket_status === 5;

  const moreMenuItemCount = useMemo(() => {
    let count = 2;
    if (isOwner && !isClosed) count += 2;
    if (isOwner) count += 1;
    if (canManageLifecycleOverride) count += 1;
    return count;
  }, [isOwner, isClosed, canManageLifecycleOverride]);

  const apiLastSeen =
    otherPerson?.last_seen_at ??
    otherPerson?.lastSeenAt ??
    null;
  const rawLastSeen =
    otherPerson?.remote_id != null && presence?.getLastSeen
      ? presence.getLastSeen(otherPerson.remote_id, apiLastSeen)
      : apiLastSeen;

  const otherIsOnline = otherPerson?.remote_id != null
    ? isOnline(otherPerson.remote_id)
    : false;

  const showAvatarOnlineDot =
    otherPerson?.remote_id != null &&
    otherIsOnline &&
    (!showOtherChatsMenuItem || otherChatsBadgeCompact);

  const connectionLine = useConnectionLine();
  const lastSeenText =
    !otherIsOnline && rawLastSeen ? formatLastSeenCompact(rawLastSeen) : null;

  const conversationTitle = ticket?.title || (ticketId ? `گفت‌وگو #${ticketId}` : "");

  useEffect(() => {
    const onProfile = () => openPeerProfileRef.current?.();
    window.addEventListener("openOtherPersonProfile", onProfile);
    return () => window.removeEventListener("openOtherPersonProfile", onProfile);
  }, []);
  const openPeerProfileRef = useRef(null);
  const openPeerProfile = useCallback(() => {
    if (otherPerson?.remote_id == null) return;
    openProfile(otherPerson.remote_id, {
      userDisplayName: otherName || undefined,
      avatarUrl: otherPersonAvatarUrl,
      currentUserRemoteId: effectiveUserRemoteId ?? undefined,
      currentTicketId: ticketId ?? undefined,
    });
  }, [otherPerson?.remote_id, openProfile, otherName, otherPersonAvatarUrl, effectiveUserRemoteId, ticketId]);
  openPeerProfileRef.current = openPeerProfile;

  // The profile page holds the appointment too: TicketDataTags opens it from this event.
  const handleOpenOtherPerson = useCallback(() => {
    if (otherPersonStoryId) {
      navigate(`/stories/${otherPersonStoryId}?only=1`);
      return;
    }
    openChatInfoSheet({ peerName: otherName || "", inProfile: true });
  }, [otherPersonStoryId, navigate, otherName]);

  const updateMenuPosition = useCallback(() => {
    const btn = moreBtnRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const menuHeight = 12 + moreMenuItemCount * 48;
    const padding = 8;
    const edgePad = 12;
    const vw = document.documentElement.clientWidth;
    const vh = document.documentElement.clientHeight;
    const spaceBelow = vh - rect.bottom;
    const openDown = spaceBelow >= menuHeight + padding;
    const maxTop = vh - edgePad - menuHeight;
    const minBottom = edgePad + menuHeight;

    const isMobileMenu = vw <= 767;
    const menuMinW = isMobileMenu ? (vw <= 399 ? 168 : 192) : 240;

    setMenuPosition({
      top: openDown ? Math.min(rect.top + 4, maxTop) : undefined,
      bottom: openDown
        ? undefined
        : Math.min(vh - rect.top + padding, vh - minBottom),
      // Telegram: the menu hangs from the ⋮ corner and is as wide as its longest row
      left: Math.max(edgePad, Math.min(rect.left, vw - edgePad - menuMinW)),
      maxWidth: vw - 2 * edgePad,
    });
  }, [moreMenuItemCount]);

  useEffect(() => {
    const handler = (e) => {
      const inBtn = moreBtnRef.current?.contains(e.target);
      const inMenu = menuPortalRef.current?.contains(e.target);
      if (!inBtn && !inMenu) setMoreMenuOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  useEffect(() => {
    if (!moreMenuOpen) return;
    const rafId = requestAnimationFrame(() => updateMenuPosition());
    const onResize = () => updateMenuPosition();
    window.addEventListener("resize", onResize);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", onResize);
    };
  }, [moreMenuOpen, updateMenuPosition]);

  const handleDeleteTicket = () => {
    setMoreMenuOpen(false);
    setConfirmKind("delete");
  };

  const runDeleteTicket = async () => {
    setDeleting(true);
    try {
      const res = await fetch(getApiUrl(`/tickets/${ticketId}`), {
        method: "DELETE",
        credentials: "include",
      });
      const data = await res.json().catch(() => ({}));
      if (isApiSuccessResponse(res, data)) {
        setConfirmKind(null);
        setMoreMenuOpen(false);
        showSuccessToast(
          normalizeApiUserMessage(data?.message) || "گفت‌وگو با موفقیت حذف شد."
        );
        navigate("/");
      } else {
        const errMsg =
          normalizeApiUserMessage(data?.message) || "حذف گفت‌وگو انجام نشد. لطفاً دوباره تلاش کنید.";
        showErrorToast(errMsg);
      }
    } catch (err) {
      showErrorToast("خطا در ارتباط با سرور.");
    } finally {
      setDeleting(false);
    }
  };

  const handleCloseTicket = () => {
    if (!ticketId || isClosed) return;
    setMoreMenuOpen(false);
    setConfirmKind("close");
  };

  const runCloseTicket = async () => {
    setClosing(true);
    try {
      const res = await fetch(getApiUrl(`/tickets/${ticketId}`), {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status_id: 5 }),
      });
      const data = await res.json().catch(() => ({}));
      if (isApiSuccessResponse(res, data)) {
        setConfirmKind(null);
        setMoreMenuOpen(false);
        showSuccessToast(
          normalizeApiUserMessage(data?.message) || "گفت‌وگو با موفقیت بسته شد."
        );
        onTicketUpdated?.();
      } else {
        const errMsg =
          normalizeApiUserMessage(data?.message) || "بستن گفت‌وگو انجام نشد. لطفاً دوباره تلاش کنید.";
        showErrorToast(errMsg);
      }
    } catch (err) {
      showErrorToast("خطا در ارتباط با سرور.");
    } finally {
      setClosing(false);
    }
  };

  const handleChangeTitle = () => {
    if (!ticketId) return;
    setMoreMenuOpen(false);
    setChangeTitleOpen(true);
  };

  const handleBlockUser = () => {
    if (!ticketId || !otherPerson?.remote_id) return;
    setMoreMenuOpen(false);
    setBlockUserOpen(true);
  };

  const handleUnblockUser = () => {
    if (!ticketId || !otherPerson?.remote_id || unblocking) return;
    setMoreMenuOpen(false);
    confirmUnblockUser({
      ticketId,
      blockedRemoteId: otherPerson.remote_id,
      onStart: () => setUnblocking(true),
      onSuccess: () => {
        showSuccessToast("مسدود کردن لغو شد.");
        onBlockStatusChange?.();
      },
      onSettled: () => setUnblocking(false),
    });
  };

  const handleShare = async () => {
    if (!ticketId) return;
    setMoreMenuOpen(false);
    const shareUrl = `${window.location.origin}${toBrowserPath(`/chats/${ticketId}`)}`;

    if (navigator.share) {
      try {
        await navigator.share({
          title: ticket?.ai_title || ticket?.title || "درخواست پشتیبانی",
          text: ticket?.ai_title || ticket?.title || "درخواست پشتیبانی",
          url: shareUrl,
        });
        return;
      } catch (err) {
        if (err.name === "AbortError") return;
      }
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      showSuccessToast("لینک گفت‌وگو در کلیپ‌بورد کپی شد.");
    } catch {
      const ta = document.createElement("textarea");
      ta.value = shareUrl;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand("copy");
        showSuccessToast("لینک گفت‌وگو در کلیپ‌بورد کپی شد.");
      } finally {
        document.body.removeChild(ta);
      }
    }
  };

  const titleIndicators = (
    <ChatHeaderTitleIndicators
      showPaidBadge={showEasybookPaidIndicator}
      onPaidBadgeClick={onPaidBadgeClick}
      showQuickChatBadge={showQuickChatIndicator}
      onQuickChatBadgeClick={onQuickChatBadgeClick}
      showMarhamBadge={showMarhamIndicator}
      onMarhamBadgeClick={onMarhamBadgeClick}
    />
  );

  const compact = betaCompactTopEnabled;
  const compactChats = otherChatsBadgeCompact;
  const confirmBusy = confirmKind === "delete" ? deleting : closing;
  const confirmCopy =
    confirmKind === "delete"
      ? {
          title: "حذف گفت‌وگو",
          body: "این گفت‌وگو به طور کامل حذف می‌شود و امکان بازیابی آن یا ساخت مجدد گفت‌وگو وجود ندارد. آیا مطمئن هستید؟",
          confirm: "حذف",
        }
      : {
          title: "بستن گفت‌وگو",
          body: "پس از بستن، این گفت‌وگو برای شما بسته می‌شود و کاربر دیگر نمی‌تواند از طریق این گفت‌وگو ادامه دهد. مطمئن هستید؟",
          confirm: "بستن گفت‌وگو",
        };

  const headerAvatar = otherPerson ? (
      <div
        className={storyRingWrapClass(
          storyRing,
          "chat-header__avatar-wrap relative col-start-1 row-start-1 inline-block shrink-0 self-center overflow-visible"
        )}
      >
        <button
          type="button"
          className="chat-header__user-avatar-btn block size-10 cursor-pointer self-center border-0 bg-transparent p-0 text-start text-inherit active:opacity-80"
          onClick={handleOpenOtherPerson}
          aria-haspopup={otherPersonStoryId ? undefined : "dialog"}
          aria-label={otherPersonStoryId ? "مشاهده استوری" : "مشاهده پروفایل"}
        >
          <UserAvatar
            className="chat-header__avatar size-10"
            remoteId={otherPerson.remote_id}
            fullName={otherName}
            avatarUrl={otherPersonAvatarUrl}
            alt={otherName || ""}
          />
        </button>
        {/* other chats with this person: «N گفت‌وگو», shrinks to the count after a moment */}
        {showOtherChatsMenuItem && (
          <button
            type="button"
            className={classNames(
              "chat-header__avatar-other-chats absolute -bottom-1 -start-1 z-[1] flex h-4 min-w-4 cursor-pointer items-center justify-center gap-0.5 whitespace-nowrap rounded-full border-[1.5px] border-white bg-primary px-1 text-[10px] font-semibold leading-none text-white active:opacity-80",
              !savedOtherChatsCount && "motion-fade-in"
            )}
            onClick={handleOpenOtherPerson}
            title={otherChatsTitle}
            aria-label={`مشاهده پروفایل — ${otherChatsTitle}`}
          >
            <span>{otherChatsCountLabel}</span>
            {!otherChatsBadgeCompact && <span>گفت‌وگو</span>}
          </button>
        )}
        {showAvatarOnlineDot && (
          <span
            className={classNames(
              "avatar-online-dot absolute bottom-0 end-0 box-border h-3 w-3 rounded-full border-2 border-white bg-green-500",
              compactChats && "animate-doctor-pop"
            )}
            aria-hidden
          />
        )}
      </div>
  ) : (
    <div className="chat-header__avatar-wrap relative inline-block shrink-0 overflow-visible">
      <UserAvatar
        className="chat-header__avatar size-10"
        remoteId={ticketId ?? ticket?.id}
        fullName={ticket?.title || `گفت‌وگو #${ticketId}`}
        avatarUrl={null}
        aria-hidden
      />
    </div>
  );

  // typing / connection / presence / today's appointment: the muted line under the name
  const hamiHeaderSubtitle = otherPerson ? (
    <>
      {typingStatus && (
        <span
          className={classNames("me-1 inline-flex align-middle", "text-primary")}
          aria-live="polite"
        >
          {typingStatus === "recording" ? "در حال ضبط صدا…" : "در حال نوشتن…"}
        </span>
      )}
      {!typingStatus && connectionLine ? (
        <ConnectionStatusLine line={connectionLine} className={PRESENCE} />
      ) : null}
      {!typingStatus && !connectionLine && (otherIsOnline || lastSeenText) ? (
        <span className={otherIsOnline ? "text-primary" : undefined} title={otherIsOnline ? "آنلاین" : lastSeenText}>
          {otherIsOnline ? "آنلاین" : lastSeenText}
        </span>
      ) : null}
      {compactAppt ? (
        <span className="chat-header__appt-line ms-2 inline-flex items-center gap-1 whitespace-nowrap">
          <CalenderIcon className="h-3.5 w-3.5" aria-hidden />
          نوبت امروز {compactAppt.time}
        </span>
      ) : null}
    </>
  ) : undefined;

  // support: the request's title is the header, the line under it names who is answering — no presence,
  // no appointment, no «other chats with this person»
  const supportMode = isSupportMode();
  const supportAgentNames = supportMode
    ? [ticket?.assignee, ...(Array.isArray(ticket?.assignees) ? ticket.assignees : [])]
        .map((a) => a?.full_name || a?.name)
        .filter((name, i, all) => name && all.indexOf(name) === i)
    : [];
  const supportSubtitleText = !supportMode
    ? ""
    : supportAgentNames.length > 0
      ? supportAgentNames.join("، ")
      : Number(ticket?.ticket_status) === 5
        ? "بسته شده"
        : "در انتظار پاسخ پشتیبانی";
  const headerSubtitle = supportMode ? <span title={supportSubtitleText}>{supportSubtitleText}</span> : hamiHeaderSubtitle;

  // ticket title leads the line under the name (« · » before the status)
  const showConversationTitle = Boolean(!supportMode && otherPerson && conversationTitle && !betaCompactTopEnabled);
  const hasSubtitleStatus = Boolean(
    otherPerson && (typingStatus || connectionLine || otherIsOnline || lastSeenText || compactAppt)
  );

  const hasHeaderBadges = !!(showEasybookPaidIndicator || showQuickChatIndicator || showMarhamIndicator);

  const headerTitle = supportMode
    ? ticket?.ai_title || ticket?.title || `درخواست #${ticketId}`
    : otherPerson
    ? otherName || "کاربر"
    : typeof conversationTitle === "string"
      ? conversationTitle
      : ticket?.title || `گفت‌وگو #${ticketId}`;

  // Telegram-style total of unread chats on the back arrow (from the list cache; this chat itself excluded)
  const unreadElsewhere = useMemo(() => {
    const cached = loadTicketsSidebarCacheFromStorage({ allowStale: true });
    if (!cached?.tickets) return 0;
    return cached.tickets.filter(
      (t) => String(t.id) !== String(ticketId) && (Number(t.unread_count) > 0 || t.marked_unread === true)
    ).length;
  }, [ticketId]);

  return (
    <>
      {/* Telegram (Android, current): floating pieces over the wallpaper — a round back button,
          a pill with the avatar and name, and a pill with the actions */}
      <div className="chat-header pointer-events-none flex items-center gap-1.5 px-1.5 pb-1 pt-[calc(5px+env(safe-area-inset-top,0px))] [&>*]:pointer-events-auto">
        {!isDesktopSplit && (
          <button
            type="button"
            className="relative flex size-[46px] shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-white text-slate-900 shadow-[0_1px_3px_rgba(0,0,0,0.12)] active:bg-slate-100"
            onClick={() => leaveChat(navigate)}
            aria-label="بازگشت"
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M14.43 5.93 20.5 12l-6.07 6.07M3.5 12h16.83" />
            </svg>
            {unreadElsewhere ? (
              <span className="absolute -top-1 -start-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[11px] font-semibold leading-none text-white">
                {unreadElsewhere > 99 ? "99+" : unreadElsewhere.toLocaleString("fa-IR")}
              </span>
            ) : null}
          </button>
        )}
        <div className="flex h-[46px] min-w-0 flex-1 items-center gap-[8.5px] rounded-full bg-white pe-5 ps-[3px] shadow-[0_1px_3px_rgba(0,0,0,0.12)]">
          {headerAvatar}
          {/* the name and last seen open the appointment sheet; the avatar opens the person's page */}
          <div
            className="chat-header__info-pill flex min-w-0 flex-1 cursor-pointer flex-col self-stretch justify-center active:opacity-70"
            role="button"
            tabIndex={0}
            aria-label="اطلاعات گفت‌وگو"
            onClick={() => {
              if (!supportMode) openChatInfoSheet({ peerName: otherName || "" });
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !supportMode) openChatInfoSheet({ peerName: otherName || "" });
            }}
          >
            {/* the name keeps the whole line, as in Telegram */}
            <span className="truncate text-[16px] font-semibold leading-[21px] text-slate-900" data-drm-header="">
              {headerTitle}
            </span>
            {/* the line is always there with its height: «last seen» arriving later must not move the name */}
            {headerSubtitle || hasHeaderBadges || showConversationTitle ? (
              <div className="flex min-h-[17px] min-w-0 items-center gap-1.5">
                {showConversationTitle || headerSubtitle ? (
                  <div className="flex min-w-0 items-center text-[13px] leading-[17px] text-slate-500">
                    {showConversationTitle ? (
                      <span className="min-w-0 truncate" title={conversationTitle}>
                        {conversationTitle}
                      </span>
                    ) : null}
                    {showConversationTitle && hasSubtitleStatus ? <span className="shrink-0 px-1">·</span> : null}
                    {headerSubtitle ? (
                      <span className={classNames("min-w-0 truncate", showConversationTitle && "max-w-[65%] shrink-0")}>
                        {headerSubtitle}
                      </span>
                    ) : null}
                  </div>
                ) : null}
                {/* paid / quick-chat / marham: small badges at the start of the line, so the status
                    («آنلاین», «۱۶ ساعت پیش…») arriving or changing never moves them */}
                {hasHeaderBadges ? (
                  <div className="order-first flex shrink-0 items-center gap-1 [&_button]:!py-0" onClick={(e) => e.stopPropagation()}>
                    {showEasybookPaidIndicator && <EasybookPaidBadge onClick={onPaidBadgeClick} variant="pill" />}
                    {showQuickChatIndicator && <QuickChatIndicatorBadge onClick={onQuickChatBadgeClick} variant="pill" />}
                    {showMarhamIndicator && <MarhamIndicatorBadge onClick={onMarhamBadgeClick} variant="pill" />}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
        <div className="flex h-[46px] min-w-[46px] shrink-0 items-center justify-center rounded-full bg-white px-0.5 shadow-[0_1px_3px_rgba(0,0,0,0.12)]">
      <div
            className={classNames(
              "chat-header__actions inline-flex shrink-0 items-center gap-0",
              VOICE_CALL_BTN
            )}
          >
            {canUse("assistantDrawer") && vardast.available && !betaCompactTopEnabled && (
              <button
                type="button"
                className="me-1 inline-flex h-8 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border-0 bg-primary/10 px-3 text-[13px] font-medium text-primary active:bg-primary/20"
                onClick={vardast.open}
                aria-label={`باز کردن ${vardast.label}`}
                title={vardast.label}
              >
                <SparkleIcon className="h-4 w-4" aria-hidden />
                <span>{vardast.label}</span>
              </button>
            )}
            {canUse("voiceCalls") && otherPerson && (isOwner || isAssignee) && (
              <VoiceCallButton ticketId={ticketId} peerName={otherName} viewerIsPatient={isOwner} isClosed={isClosed} />
            )}
            <div className="relative flex items-center">
              <button
                ref={moreBtnRef}
                type="button"
                className={classNames("chat-header__btn--more relative", HEADER_BTN)}
                onClick={() => {
                  const next = !moreMenuOpen;
                  if (next) updateMenuPosition();
                  setMoreMenuOpen(next);
                }}
                aria-label="منوی بیشتر"
                title="منوی بیشتر"
                aria-expanded={moreMenuOpen}
              >
                <ThreeDotsIcon className="!h-5 !w-[5px]" />
              </button>
              {moreMenuOpen &&
                createPortal(
                  <div
                    className="chat-header__more-menu fixed z-[10001] min-w-[220px] overflow-hidden rounded-xl border-0 bg-white py-1.5 shadow-[0_6px_24px_rgba(0,0,0,0.18)] [direction:rtl] animate-doctor-pop"
                    ref={menuPortalRef}
                    style={{
                      position: "fixed",
                      top: menuPosition.top,
                      bottom: menuPosition.bottom,
                      left: menuPosition.left,
                      width: "max-content",
                      maxWidth: menuPosition.maxWidth,
                    }}
                  >
                    {canUse("assistantDrawer") && betaCompactTopEnabled && vardast.available ? (
                      <button
                        type="button"
                        className={MENU_ITEM}
                        onClick={() => {
                          setMoreMenuOpen(false);
                          vardast.open();
                        }}
                        aria-label={`باز کردن ${vardast.label}`}
                      >
                        <SparkleIcon aria-hidden />
                        <span>{vardast.label}</span>
                      </button>
                    ) : null}
                    {showOtherChatsMenuItem ? (
                      <button
                        type="button"
                        className={MENU_ITEM}
                        onClick={() => {
                          setMoreMenuOpen(false);
                          handleOpenOtherPerson();
                        }}
                        aria-label={`مشاهده پروفایل — ${otherChatsTitle}`}
                      >
                        <CommentIcon />
                        <span>{otherChatsTitle}</span>
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className={MENU_ITEM}
                      onClick={handleShare}
                      aria-label="اشتراک‌گذاری لینک گفت‌وگو"
                    >
                      <ShareIcon />
                      <span>اشتراک‌گذاری</span>
                    </button>
                    {canUse("ticketRename") && (
                    <button
                      type="button"
                      className={MENU_ITEM}
                      onClick={handleChangeTitle}
                      aria-label="تغییر عنوان گفت‌وگو"
                    >
                      <EditIcon />
                      <span>تغییر عنوان</span>
                    </button>
                    )}
                    {canUse("ticketTransfer") && isOwner && !isClosed && (
                      <button
                        type="button"
                        className={MENU_ITEM}
                        onClick={() => {
                          setMoreMenuOpen(false);
                          setTransferOpen(true);
                        }}
                        aria-label="انتقال گفت‌وگو به شخص دیگر"
                      >
                        <TransferIcon />
                        <span>انتقال به شخص دیگر</span>
                      </button>
                    )}
                    {canUse("chatLifecycleSettings") && canManageLifecycleOverride && (
                      <button
                        type="button"
                        className={MENU_ITEM}
                        onClick={() => {
                          setMoreMenuOpen(false);
                          setLifecycleOverrideOpen(true);
                        }}
                        aria-label="تنظیمات بستن برای این کاربر"
                      >
                        <LockIcon />
                        <span>تنظیمات بستن برای این کاربر</span>
                      </button>
                    )}
                    {canUse("blockUser") && otherPerson && !blockStatus?.is_blocked && (
                      <button
                        type="button"
                        className={MENU_ITEM_DANGER}
                        onClick={handleBlockUser}
                        aria-label="مسدود کردن این کاربر"
                      >
                        <BlockIcon />
                        <span>مسدود کردن این کاربر</span>
                      </button>
                    )}
                    {canUse("blockUser") && otherPerson && blockStatus?.blocked_by_me && (
                      <button
                        type="button"
                        className={MENU_ITEM}
                        onClick={handleUnblockUser}
                        disabled={unblocking}
                        aria-label="لغو مسدود کردن"
                      >
                        <span>{unblocking ? "در حال لغو مسدود کردن..." : "لغو مسدود کردن"}</span>
                      </button>
                    )}
                    {canUse("ticketClose") && isOwner && !isClosed && (
                      <button
                        type="button"
                        className={MENU_ITEM}
                        onClick={handleCloseTicket}
                        disabled={closing}
                        aria-label="بستن گفت‌وگو"
                      >
                        {closing ? (
                          <Loading width={20} height={20} />
                        ) : (
                          <LockIcon />
                        )}
                        <span>{closing ? "در حال بستن..." : "بستن گفت‌وگو"}</span>
                      </button>
                    )}
                    {canUse("ticketDelete") && isOwner && (
                      <button
                        type="button"
                        className={MENU_ITEM_DANGER}
                        onClick={handleDeleteTicket}
                        disabled={deleting}
                        aria-label="حذف گفت‌وگو"
                      >
                        {deleting ? (
                          <Loading width={20} height={20} />
                        ) : (
                          <TrashIcon />
                        )}
                        <span>{deleting ? "در حال حذف..." : "حذف گفت‌وگو"}</span>
                      </button>
                    )}
                  </div>,
                  document.body
                )}
            </div>
          </div>
        </div>
      </div>
      <Modal
        isOpen={confirmKind != null}
        onClose={() => {
          if (!confirmBusy) setConfirmKind(null);
        }}
        title={confirmCopy.title}
        name="chat-header-confirm"
      >
        <p className="m-0 text-[15px] leading-7 text-[#222]">{confirmCopy.body}</p>
        <div className="mt-4 flex flex-col gap-1">
          <SettingsButton
            className="!bg-red-500"
            loading={confirmBusy}
            onClick={confirmKind === "delete" ? runDeleteTicket : runCloseTicket}
          >
            {confirmCopy.confirm}
          </SettingsButton>
          <SettingsButton variant="plain" onClick={() => setConfirmKind(null)} disabled={confirmBusy}>
            انصراف
          </SettingsButton>
        </div>
      </Modal>
      <Modal
        isOpen={changeTitleOpen}
        onClose={() => setChangeTitleOpen(false)}
        title="تغییر عنوان گفت‌وگو"
        name="change-ticket-title"
      >
        <ChangeTitleForm
          initialTitle={ticket?.title || ""}
          ticketId={ticketId}
          onDone={(newTitle) => {
            setChangeTitleOpen(false);
            showSuccessToast("عنوان گفت‌وگو با موفقیت تغییر کرد.");
            window.dispatchEvent(
              new CustomEvent("hami_ticket_title_updated", {
                detail: { ticketId: Number(ticketId), title: newTitle },
              })
            );
            onTicketUpdated?.();
          }}
          onClose={() => setChangeTitleOpen(false)}
        />
      </Modal>
      <ChatLifecycleUserOverrideSheet
        open={lifecycleOverrideOpen}
        onClose={() => setLifecycleOverrideOpen(false)}
        userRemoteId={ticket?.owner?.remote_id}
        userDisplayName={ownerName}
      />
      <TransferChatForm
        open={transferOpen}
        onClose={() => setTransferOpen(false)}
        ticketId={ticketId}
        onDone={() => {
          setTransferOpen(false);
          showSuccessToast("گفت‌وگو منتقل شد.");
          navigate("/");
        }}
      />
      <BlockUserForm
        open={blockUserOpen}
        onClose={() => setBlockUserOpen(false)}
        ticketId={ticketId}
        blockedRemoteId={otherPerson?.remote_id}
        targetUserName={otherName}
        reportMessageContext={reportMessageContext}
        onDone={(result) => {
          setBlockUserOpen(false);
          if (result?.reportFailed) {
            showSuccessToast("کاربر مسدود شد، اما ثبت گزارش تخلف ناموفق بود.");
            onBlockStatusChange?.();
            return;
          }
          if (result?.report) {
            showSuccessToast("کاربر مسدود شد و گزارش تخلف ثبت شد.");
          } else {
            showSuccessToast("این کاربر مسدود شد.");
          }
          onBlockStatusChange?.();
        }}
      />
    </>
  );
}
