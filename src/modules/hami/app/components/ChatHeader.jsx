import { toBrowserPath } from "../utils/hamiPaths";
/**
 * ChatHeader – هدر گفتگو با نام و آواتار شخص مقابل، دکمه برگشت و اشتراک‌گذاری
 * مطابق فرانت قدیمی (ticketDataSidebarHeader)
 */

import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { openChatInfoSheet, useChatInfo } from "../utils/chatInfoStore";
import { betaCompactTopEnabled } from "../utils/betaCompactTop";
import { betaWhatsNewEnabled } from "../utils/betaWhatsNew";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import classNames from "@/common/utils/classNames";
import Modal from "@/common/components/atom/modal";
import Button from "@/common/components/atom/button";
import TextField from "@/common/components/atom/textField";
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
import { storyRingWrapClass } from "../utils/storyRingClass";
import { EasybookPaidBadge } from "./EasybookPaidIndicator";
import { MarhamIndicatorBadge, QuickChatIndicatorBadge } from "./ChatPageIndicators";
import BlockUserForm from "./BlockUserForm";
import TransferChatForm from "./TransferChatForm";
import ChatLifecycleUserOverrideModal from "./ChatLifecycleUserOverrideModal";
import { confirmUnblockUser } from "../api/blockUser";
import { useVardastBridge } from "../hooks/useVardastBridge";
import VoiceCallButton from "../voiceCall/VoiceCallButton";

const showSuccessToast = (message) => {
  if (message) toast.success(toUserMessage(message, "انجام شد."));
};
const showErrorToast = (message) => {
  if (message) toast.error(toUserMessage(message));
};

const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const OTHER_CHATS_BADGE_COMPACT_DELAY_MS = 5000;

// پس‌زمینه‌ی «شیشه‌ای» مشترک (متغیرها را صفحه‌ی گفتگو و پس‌زمینه‌ی پیام‌رسان می‌گذارند)
const GLASS =
  "border border-[color:var(--chat-glass-border,rgba(255,255,255,0.48))] [background:var(--chat-glass-bg,linear-gradient(145deg,rgba(255,255,255,0.62),rgba(248,250,253,0.48)))] [box-shadow:var(--chat-glass-shadow,0_2px_14px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.72))] backdrop-blur-[18px] backdrop-saturate-[1.12]";

// دکمه‌های گرد هدر (سه‌نقطه، بازگشت)
const HEADER_BTN =
  "flex h-[34px] w-[34px] min-w-[34px] shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 text-[color:var(--color-text-secondary,#64748b)] transition-[transform,background,color] duration-200 hover:bg-[rgba(15,23,42,0.06)] hover:text-[color:var(--color-text-primary,#334155)] active:scale-95 disabled:cursor-not-allowed disabled:opacity-70 min-[768px]:h-9 min-[768px]:w-9 min-[768px]:min-w-[36px] [&_svg]:h-[17px] [&_svg]:w-[17px] [&_svg]:shrink-0 min-[768px]:[&_svg]:h-[18px] min-[768px]:[&_svg]:w-[18px] [[data-theme=dark]_&]:text-[#cbd5e1] [[data-theme=dark]_&]:hover:bg-white/[0.08] [[data-theme=dark]_&]:hover:text-[#f1f5f9]";

// دکمه‌ی تماس صوتی (VoiceCallButton فایل دیگری است و همان کلاس‌های chat-header__btn را دارد)
const VOICE_CALL_BTN =
  "[&_.chat-header__btn--voice-call]:flex [&_.chat-header__btn--voice-call]:h-[34px] [&_.chat-header__btn--voice-call]:w-[34px] [&_.chat-header__btn--voice-call]:min-w-[34px] [&_.chat-header__btn--voice-call]:shrink-0 [&_.chat-header__btn--voice-call]:cursor-pointer [&_.chat-header__btn--voice-call]:items-center [&_.chat-header__btn--voice-call]:justify-center [&_.chat-header__btn--voice-call]:rounded-full [&_.chat-header__btn--voice-call]:border-0 [&_.chat-header__btn--voice-call]:bg-transparent [&_.chat-header__btn--voice-call]:p-0 [&_.chat-header__btn--voice-call]:text-[color:var(--color-text-secondary,#64748b)] [&_.chat-header__btn--voice-call]:transition-[transform,background,color] [&_.chat-header__btn--voice-call]:duration-200 [&_.chat-header__btn--voice-call:hover]:bg-[rgba(15,23,42,0.06)] [&_.chat-header__btn--voice-call:hover]:text-[color:var(--color-text-primary,#334155)] [&_.chat-header__btn--voice-call:active]:scale-95 min-[768px]:[&_.chat-header__btn--voice-call]:h-9 min-[768px]:[&_.chat-header__btn--voice-call]:w-9 min-[768px]:[&_.chat-header__btn--voice-call]:min-w-[36px] [&_.chat-header__btn--voice-call_svg]:h-[17px] [&_.chat-header__btn--voice-call_svg]:w-[17px] min-[768px]:[&_.chat-header__btn--voice-call_svg]:h-[18px] min-[768px]:[&_.chat-header__btn--voice-call_svg]:w-[18px]";

// آیتم‌های منوی سه‌نقطه
const MENU_ITEM =
  "chat-header__more-item m-0.5 flex w-[calc(100%-4px)] min-w-0 cursor-pointer items-center gap-2 rounded-xl border-0 bg-transparent px-2.5 py-[7px] text-start text-xs font-medium text-[color:var(--color-text-primary,#1e293b)] transition-colors duration-150 [direction:rtl] enabled:hover:bg-[rgba(56,97,251,0.1)] disabled:cursor-not-allowed disabled:opacity-70 min-[400px]:gap-2.5 min-[400px]:py-2 min-[400px]:text-[13px] min-[768px]:gap-3 min-[768px]:px-3 min-[768px]:py-2.5 min-[768px]:text-[15px] [&_svg]:h-4 [&_svg]:w-4 [&_svg]:shrink-0 min-[400px]:[&_svg]:h-[18px] min-[400px]:[&_svg]:w-[18px] min-[768px]:[&_svg]:h-5 min-[768px]:[&_svg]:w-5 [[data-theme=dark]_&]:enabled:hover:bg-[rgba(56,97,251,0.16)]";
const MENU_ITEM_DANGER =
  "chat-header__more-item chat-header__more-item--danger m-0.5 flex w-[calc(100%-4px)] min-w-0 cursor-pointer items-center gap-2 rounded-xl border-0 bg-transparent px-2.5 py-[7px] text-start text-xs font-medium text-[color:var(--color-error,#dc2626)] transition-colors duration-150 [direction:rtl] enabled:hover:bg-[rgba(220,38,38,0.1)] disabled:cursor-not-allowed disabled:opacity-70 min-[400px]:gap-2.5 min-[400px]:py-2 min-[400px]:text-[13px] min-[768px]:gap-3 min-[768px]:px-3 min-[768px]:py-2.5 min-[768px]:text-[15px] [&_svg]:h-4 [&_svg]:w-4 [&_svg]:shrink-0 min-[400px]:[&_svg]:h-[18px] min-[400px]:[&_svg]:w-[18px] min-[768px]:[&_svg]:h-5 min-[768px]:[&_svg]:w-5 [[data-theme=dark]_&]:enabled:hover:bg-[rgba(220,38,38,0.16)]";
const MENU_SPINNER =
  "inline-block h-3.5 w-3.5 rounded-full border-2 border-[rgba(220,38,38,0.3)] border-t-[color:var(--color-error,#dc2626)] animate-spin min-[768px]:h-4 min-[768px]:w-4";
const PERSON_META_SEP =
  "mx-1 shrink-0 select-none text-[10px] leading-none text-[color:var(--color-text-tertiary,#94a3b8)] min-[501px]:max-[768px]:text-[11px]";
const PRESENCE =
  "min-w-0 flex-[0_1_auto] truncate text-[9px] font-medium leading-[1.25] text-[color:var(--color-text-secondary,#64748b)] min-[501px]:text-[11px]";
const INDICATOR_IN_TITLE = "-ms-px hidden shrink-0 min-[769px]:block";

function toPersianDigits(n) {
  return String(n ?? "").replace(/\d/g, (d) => PERSIAN_DIGITS[parseInt(d, 10)]);
}

function ConversationTitleRow({ title, solo = false, titleIndicators = null }) {
  const TitleTag = solo ? "h1" : "p";
  const titleClassName = solo
    ? "m-0 w-auto min-w-0 max-w-full flex-[0_1_auto] truncate text-[11px] font-semibold leading-[1.25] text-[color:var(--color-text-primary,#1e293b)] min-[501px]:text-base min-[769px]:text-[13px]"
    : "m-0 w-auto min-w-0 max-w-full flex-[0_1_auto] truncate text-[11px] font-semibold leading-[1.25] text-[color:var(--color-text-primary,#334155)] min-[501px]:text-[13px]";

  return (
    <div className="flex w-full min-w-0 max-w-full items-center gap-1 min-[769px]:gap-[3px]">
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
      setError("عنوان گفتگو نمی‌تواند خالی باشد.");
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
    <form onSubmit={handleSubmit}>
      <TextField
        label="عنوان گفتگو"
        value={value}
        onChange={(e) => {
          setValue(e.currentTarget.value);
          if (error) setError("");
        }}
        maxLength={255}
        autoFocus
        disabled={saving}
        error={!!error}
        helperText={error || undefined}
      />
      <div className="mt-4 flex justify-end gap-2">
        <Button type="button" variant="secondary" size="sm" onClick={onClose} disabled={saving}>
          انصراف
        </Button>
        <Button type="submit" size="sm" loading={saving}>
          ذخیره
        </Button>
      </div>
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
  const effectiveUserRemoteId = useMemo(() => {
    if (!ticket) return inferredCurrentUserId;
    const viewedId = ticket.viewed_user_remote_id;
    const viewerId = ticket.viewer_remote_id;
    if (viewedId != null) return Number(viewedId);
    if (viewerId != null) return Number(viewerId);
    return inferredCurrentUserId;
  }, [ticket, inferredCurrentUserId]);

  // شخص مقابل گفتگو بر اساس نقش کاربر فعلی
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
    // مشابه TicketDataSidebar شخص مقابل را نشان نده؛ فقط عنوان گفتگو نمایش داده می‌شود.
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
    setOtherChatsCountState({ ticketId: currentTicketId, otherPersonId: currentOtherPersonId, count: 0 });
    if (otherChatsFetchedRef.current) return;
    otherChatsFetchedRef.current = true;
    const currentId = Number(ticketId);
    const excludeCurrent = (list) =>
      Array.isArray(list) ? list.filter((t) => t.id !== currentId) : [];
    const byId = new Map();
    let pending = 2;
    const setCountOnDone = (count) => {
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
    return () => {
      otherChatsFetchedRef.current = false;
    };
  }, [otherPerson?.remote_id, ticketId]);

  const otherChatsCount =
    otherChatsCountState?.ticketId === String(ticketId) &&
    otherChatsCountState?.otherPersonId === String(otherPerson?.remote_id ?? "")
      ? otherChatsCountState.count
      : 0;

  const showOtherChatsMenuItem = Boolean(otherPerson && otherChatsCount > 0);
  const otherChatsCountLabel =
    otherChatsCount > 99 ? `${toPersianDigits(99)}+` : toPersianDigits(otherChatsCount);
  const otherChatsTitle = `${otherChatsCountLabel} گفتگوی دیگر با این شخص`;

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

  const conversationTitle = ticket?.title || (ticketId ? `گفتگو #${ticketId}` : "");

  useEffect(() => {
    const onProfile = () => handleOpenOtherPersonRef.current?.();
    window.addEventListener("openOtherPersonProfile", onProfile);
    return () => window.removeEventListener("openOtherPersonProfile", onProfile);
  }, []);
  const handleOpenOtherPersonRef = useRef(null);
  const handleOpenOtherPerson = useCallback(() => {
    if (otherPersonStoryId) {
      navigate(`/stories/${otherPersonStoryId}?only=1`);
      return;
    }
    if (otherPerson?.remote_id == null) return;
    openProfile(otherPerson.remote_id, {
      userDisplayName: otherName || undefined,
      avatarUrl: otherPersonAvatarUrl,
      currentUserRemoteId: effectiveUserRemoteId ?? undefined,
      currentTicketId: ticketId ?? undefined,
    });
  }, [
    otherPersonStoryId,
    otherPerson?.remote_id,
    navigate,
    openProfile,
    otherName,
    otherPersonAvatarUrl,
    effectiveUserRemoteId,
    ticketId,
  ]);
  handleOpenOtherPersonRef.current = handleOpenOtherPerson;

  const updateMenuPosition = useCallback(() => {
    const btn = moreBtnRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const menuHeight = 12 + moreMenuItemCount * 44;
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
    const menuTargetW = isMobileMenu ? (vw <= 399 ? 200 : 220) : 280;
    const menuMaxW = Math.min(isMobileMenu ? 260 : 320, vw - 2 * edgePad);
    let menuWidth = Math.max(menuMinW, Math.min(menuTargetW, menuMaxW));
    let menuLeft = rect.right - menuWidth;
    if (menuLeft < edgePad) menuLeft = edgePad;
    if (menuLeft + menuWidth > vw - edgePad) menuLeft = vw - edgePad - menuWidth;
    if (menuLeft < edgePad) menuWidth = vw - 2 * edgePad;

    setMenuPosition({
      top: openDown ? Math.min(rect.bottom + padding, maxTop) : undefined,
      bottom: openDown
        ? undefined
        : Math.min(vh - rect.top + padding, vh - minBottom),
      left: menuLeft,
      width: menuWidth,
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
          normalizeApiUserMessage(data?.message) || "گفتگو با موفقیت حذف شد."
        );
        navigate("/");
      } else {
        const errMsg =
          normalizeApiUserMessage(data?.message) || "حذف گفتگو انجام نشد. لطفاً دوباره تلاش کنید.";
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
          normalizeApiUserMessage(data?.message) || "گفتگو با موفقیت بسته شد."
        );
        onTicketUpdated?.();
      } else {
        const errMsg =
          normalizeApiUserMessage(data?.message) || "بستن گفتگو انجام نشد. لطفاً دوباره تلاش کنید.";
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
          title: ticket?.title || "درخواست پشتیبانی",
          text: ticket?.title || "درخواست پشتیبانی",
          url: shareUrl,
        });
        return;
      } catch (err) {
        if (err.name === "AbortError") return;
      }
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      showSuccessToast("لینک گفتگو در کلیپ‌بورد کپی شد.");
    } catch {
      const ta = document.createElement("textarea");
      ta.value = shareUrl;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand("copy");
        showSuccessToast("لینک گفتگو در کلیپ‌بورد کپی شد.");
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
          title: "حذف گفتگو",
          body: "این گفتگو به طور کامل حذف می‌شود و امکان بازیابی آن یا ساخت مجدد گفتگو وجود ندارد. آیا مطمئن هستید؟",
          confirm: "حذف",
        }
      : {
          title: "بستن گفتگو",
          body: "پس از بستن، این گفتگو برای شما بسته می‌شود و کاربر دیگر نمی‌تواند از طریق این گفتگو ادامه دهد. مطمئن هستید؟",
          confirm: "بستن گفتگو",
        };

  return (
    <header
      className={classNames(
        "chat-header relative z-[1] flex min-w-0 shrink-0 items-center justify-between gap-2.5 overflow-visible px-[0.55rem] min-[768px]:px-[0.65rem]",
        compact
          ? "border-b border-[rgba(15,23,42,0.08)] bg-white pb-1.5 pt-[max(8px,calc(env(safe-area-inset-top)+4px))] [[data-theme=dark]_&]:border-white/[0.08] [[data-theme=dark]_&]:bg-[#171717]"
          : "bg-transparent pb-[0.4rem] pt-[max(14px,calc(env(safe-area-inset-top)+10px))] min-[768px]:pb-[0.45rem] min-[768px]:pt-[max(12px,calc(env(safe-area-inset-top)+8px))]"
      )}
    >
      <div className="flex min-w-0 flex-[1_1_0] items-center gap-2 min-[768px]:gap-2.5">
        {otherPerson ? (
          <>
            <div className="grid min-w-0 flex-1 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2.5">
              <div
                className={storyRingWrapClass(
                  storyRing,
                  "chat-header__avatar-wrap relative col-start-1 row-start-1 inline-block shrink-0 self-center overflow-visible"
                )}
              >
                <button
                  type="button"
                  className="chat-header__user-avatar-btn block h-10 w-10 cursor-pointer self-center border-0 bg-transparent p-0 text-start text-inherit hover:opacity-90 min-[768px]:h-[38px] min-[768px]:w-[38px]"
                  onClick={handleOpenOtherPerson}
                  aria-haspopup={otherPersonStoryId ? undefined : "dialog"}
                  aria-label={otherPersonStoryId ? "مشاهده استوری" : "مشاهده پروفایل"}
                >
                  <UserAvatar
                    className="chat-header__avatar h-10 w-10 min-[768px]:h-[38px] min-[768px]:w-[38px]"
                    remoteId={otherPerson.remote_id}
                    fullName={otherName}
                    avatarUrl={otherPersonAvatarUrl}
                    alt={otherName || ""}
                  />
                </button>
                {showOtherChatsMenuItem && (
                  <button
                    type="button"
                    className={classNames(
                      "chat-header__avatar-other-chats absolute bottom-0 z-[4] inline-flex cursor-pointer whitespace-nowrap rounded-full border border-[rgba(56,97,251,0.22)] bg-white/[0.96] text-primary shadow-[0_1px_4px_rgba(15,23,42,0.1),inset_0_1px_0_rgba(255,255,255,0.85)] transition-[background,transform,box-shadow,padding,gap,border-radius,min-width,width,height,left] duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#eff6ff] hover:shadow-[0_2px_6px_rgba(56,97,251,0.16),inset_0_1px_0_rgba(255,255,255,0.9)] [[data-theme=dark]_&]:border-[rgba(56,97,251,0.35)] [[data-theme=dark]_&]:bg-[rgba(15,23,42,0.92)] [[data-theme=dark]_&]:text-[#93b4ff] [[data-theme=dark]_&]:shadow-[0_1px_4px_rgba(0,0,0,0.28),inset_0_1px_0_rgba(255,255,255,0.06)] [[data-theme=dark]_&]:hover:bg-[rgba(30,41,59,0.96)]",
                      compactChats
                        ? "start-0 h-[21px] w-[21px] min-w-[21px] translate-y-[3px] items-center justify-center gap-0 p-0 hover:translate-y-[3px] hover:scale-[1.08]"
                        : "left-1/2 -translate-x-1/2 translate-y-[42%] items-baseline justify-center gap-0.5 px-[7px] py-0.5 hover:scale-105 min-[768px]:px-1.5"
                    )}
                    onClick={handleOpenOtherPerson}
                    title={otherChatsTitle}
                    aria-label={`مشاهده پروفایل — ${otherChatsTitle}`}
                  >
                    <span
                      className={classNames(
                        "tabular-nums",
                        compactChats
                          ? "text-[11px] font-extrabold leading-none"
                          : "text-[10.5px] font-bold leading-[1.1] min-[768px]:text-[10px]"
                      )}
                    >
                      {otherChatsCountLabel}
                    </span>
                    <span
                      className={classNames(
                        "inline-block overflow-hidden whitespace-nowrap text-[8.5px] font-semibold leading-[1.1] transition-[max-width,opacity,margin] duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)] min-[768px]:text-[8px]",
                        compactChats ? "mx-0 max-w-0 opacity-0" : "max-w-[3.2em] opacity-100"
                      )}
                    >
                      گفتگو
                    </span>
                  </button>
                )}
                {showAvatarOnlineDot && (
                  <span
                    className={classNames(
                      "avatar-online-dot absolute bottom-0 end-0 box-border h-3 w-3 rounded-full border-2 border-[color:var(--color-bg-primary,#fff)] bg-[#22c55e]",
                      compactChats && "animate-doctor-pop"
                    )}
                    aria-hidden
                  />
                )}
              </div>
              <div
                className={classNames(
                  "chat-header__info-pill col-start-2 row-start-1 flex min-w-0 cursor-pointer flex-col justify-center gap-px",
                  compact
                    ? "rounded-none border-0 bg-transparent px-1 py-0.5 shadow-none"
                    : classNames(GLASS, "rounded-full px-3 py-1.5 min-[768px]:px-3.5 min-[768px]:pb-2 min-[768px]:pt-[9px]")
                )}
                role="button"
                tabIndex={0}
                aria-label="اطلاعات گفتگو"
                onClick={() => openChatInfoSheet({ peerName: otherName || "" })}
                onKeyDown={(e) => {
                  if (e.key === "Enter") openChatInfoSheet({ peerName: otherName || "" });
                }}
              >
                {conversationTitle && !betaCompactTopEnabled ? (
                  <ConversationTitleRow title={conversationTitle} titleIndicators={titleIndicators} />
                ) : null}
                <div className="flex w-full min-w-0 flex-row items-center gap-0">
                  <div className={classNames("flex min-w-0 max-w-full items-center gap-0", compact && "flex-wrap")}>
                    {typingStatus && (
                      <span
                        className={classNames(
                          "me-1 mt-0 inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full p-0",
                          typingStatus === "recording"
                            ? "bg-[rgba(220,38,38,0.12)] text-[#dc2626]"
                            : "bg-[rgba(13,148,136,0.12)] text-[#0d9488]"
                        )}
                        aria-live="polite"
                        aria-label={typingStatus === "recording" ? "در حال ضبط صدا" : "در حال نوشتن"}
                        title={typingStatus === "recording" ? "در حال ضبط صدا" : "در حال نوشتن"}
                      >
                        {typingStatus === "typing" ? (
                          <span className="inline-flex shrink-0" aria-hidden>
                            <svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z" />
                            </svg>
                          </span>
                        ) : (
                          <span className="inline-flex shrink-0" aria-hidden>
                            <svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M12 2a3 3 0 0 1 3 3v7a3 3 0 0 1-6 0V5a3 3 0 0 1 3-3Z" />
                              <path d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v3" />
                            </svg>
                          </span>
                        )}
                      </span>
                    )}
                    <div className="inline-flex min-w-0 max-w-full flex-[0_1_auto] items-center gap-1">
                      <button
                        type="button"
                        className="inline-flex min-w-0 cursor-pointer border-0 bg-transparent p-0 text-start text-inherit hover:opacity-90"
                        onClick={(e) => {
                          e.stopPropagation();
                          openChatInfoSheet({ peerName: otherName || "" });
                        }}
                        aria-haspopup={otherPersonStoryId ? undefined : "dialog"}
                        aria-label={otherPersonStoryId ? "مشاهده استوری" : "مشاهده پروفایل"}
                      >
                        <h1
                          className={classNames(
                            "m-0 min-w-0 flex-[0_1_auto] truncate text-[10px] leading-[1.25] text-[color:var(--color-text-secondary,#64748b)] [[data-theme=dark]_&]:text-[color:var(--color-text-secondary,#94a3b8)]",
                            compact ? "font-bold" : "font-medium"
                          )}
                        >
                          {otherName || "کاربر"}
                        </h1>
                      </button>
                    </div>
                    {compactAppt ? (
                      <span className="chat-header__appt-line order-[10] inline-flex basis-full items-center gap-1 whitespace-nowrap text-[11.5px] leading-[1.4] text-[color:var(--color-text-secondary,#64748b)]">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                          <rect x="3" y="4" width="18" height="18" rx="2" />
                          <path d="M16 2v4M8 2v4M3 10h18" />
                        </svg>
                        نوبت امروز {compactAppt.time}
                      </span>
                    ) : null}
                    {connectionLine ? (
                      <>
                        <span className={PERSON_META_SEP} aria-hidden="true">
                          ·
                        </span>
                        <ConnectionStatusLine line={connectionLine} className={PRESENCE} />
                      </>
                    ) : (otherIsOnline || lastSeenText) && (
                      <>
                        <span className={PERSON_META_SEP} aria-hidden="true">
                          ·
                        </span>
                        <span
                          className={classNames(
                            PRESENCE,
                            otherIsOnline &&
                              "font-semibold text-[#22c55e] [[data-theme=dark]_&]:text-[#4ade80]"
                          )}
                          title={otherIsOnline ? "آنلاین" : lastSeenText}
                        >
                          {otherIsOnline ? "آنلاین" : lastSeenText}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="chat-header__avatar-wrap relative inline-block shrink-0 overflow-visible">
              <UserAvatar
                className="chat-header__avatar h-10 w-10 min-[768px]:h-[38px] min-[768px]:w-[38px]"
                remoteId={ticketId ?? ticket?.id}
                fullName={ticket?.title || `گفتگو #${ticketId}`}
                avatarUrl={null}
                aria-hidden
              />
            </div>
            <div
              className={classNames(
                "chat-header__info-pill flex min-w-0 flex-1 flex-col justify-center gap-px",
                compact
                  ? "rounded-none border-0 bg-transparent px-1 py-0.5 shadow-none"
                  : classNames(GLASS, "rounded-full px-3 py-1.5 min-[768px]:px-3.5 min-[768px]:pb-2 min-[768px]:pt-[9px]")
              )}
            >
              <div className="flex min-w-0 flex-[1_1_0] flex-col items-start justify-center gap-[5px]">
                {conversationTitle ? (
                  <ConversationTitleRow
                    title={conversationTitle}
                    solo
                    titleIndicators={titleIndicators}
                  />
                ) : null}
              </div>
            </div>
          </>
        )}
      </div>

      <div
        className={classNames(
          "chat-header__actions inline-flex shrink-0 items-center gap-0 rounded-full p-0.5 min-[768px]:p-[3px]",
          VOICE_CALL_BTN,
          compact ? "border-0 bg-transparent shadow-none" : GLASS
        )}
      >
        {vardast.available && !betaCompactTopEnabled && (
          <button
            type="button"
            className="me-0.5 inline-flex h-[30px] cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border-0 bg-[rgba(56,97,251,0.1)] px-2.5 text-[13px] font-semibold text-primary active:scale-[0.96]"
            onClick={vardast.open}
            aria-label={`باز کردن ${vardast.label}`}
            title={vardast.label}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <path d="M12 2l1.9 5.6L19.5 9.5l-5.6 1.9L12 17l-1.9-5.6L4.5 9.5l5.6-1.9L12 2zM19 14l.9 2.6 2.6.9-2.6.9L19 21l-.9-2.6-2.6-.9 2.6-.9L19 14z" />
            </svg>
            <span>{vardast.label}</span>
          </button>
        )}
        {otherPerson && (isOwner || isAssignee) && (
          <VoiceCallButton ticketId={ticketId} peerName={otherName} viewerIsPatient={isOwner} isClosed={isClosed} />
        )}
        <div className="relative flex items-center">
          <button
            ref={moreBtnRef}
            type="button"
            className={classNames("chat-header__btn--more relative", HEADER_BTN)}
            data-vardast-available={betaWhatsNewEnabled && vardast.available ? "1" : undefined}
            onClick={() => {
              const next = !moreMenuOpen;
              if (next) updateMenuPosition();
              setMoreMenuOpen(next);
            }}
            aria-label="منوی بیشتر"
            title="منوی بیشتر"
            aria-expanded={moreMenuOpen}
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="12" cy="6" r="1.5" />
              <circle cx="12" cy="12" r="1.5" />
              <circle cx="12" cy="18" r="1.5" />
            </svg>
          </button>
          {moreMenuOpen &&
            createPortal(
              <div
                className="chat-header__more-menu fixed z-[10001] min-w-[168px] overflow-hidden rounded-[20px] border border-[color:var(--chat-glass-border,rgba(255,255,255,0.48))] p-[5px] [background:var(--chat-glass-bg,linear-gradient(145deg,rgba(255,255,255,0.92),rgba(236,246,255,0.84)))] [box-shadow:0_2px_14px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.72)] backdrop-blur-[14px] backdrop-saturate-[1.12] [direction:rtl] min-[400px]:min-w-[192px] min-[768px]:min-w-[240px] min-[768px]:rounded-[22px] min-[768px]:p-1.5 [[data-theme=dark]_&]:border-white/10 [[data-theme=dark]_&]:[background:var(--chat-glass-bg,linear-gradient(145deg,rgba(30,41,59,0.92),rgba(15,23,42,0.84)))] [[data-theme=dark]_&]:[box-shadow:0_4px_16px_rgba(0,0,0,0.24),inset_0_1px_0_rgba(255,255,255,0.08)]"
                ref={menuPortalRef}
                style={{
                  position: "fixed",
                  top: menuPosition.top,
                  bottom: menuPosition.bottom,
                  left: menuPosition.left,
                  width: menuPosition.width,
                }}
              >
                {betaCompactTopEnabled && vardast.available ? (
                  <button
                    type="button"
                    className={MENU_ITEM}
                    onClick={() => {
                      setMoreMenuOpen(false);
                      vardast.open();
                    }}
                    aria-label={`باز کردن ${vardast.label}`}
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                      <path d="M12 2l1.9 5.6L19.5 9.5l-5.6 1.9L12 17l-1.9-5.6L4.5 9.5l5.6-1.9L12 2zM19 14l.9 2.6 2.6.9-2.6.9L19 21l-.9-2.6-2.6-.9 2.6-.9L19 14z" />
                    </svg>
                    <span>{vardast.label}</span>
                  </button>
                ) : null}
                <button
                  type="button"
                  className={MENU_ITEM}
                  onClick={handleShare}
                  aria-label="اشتراک‌گذاری لینک گفتگو"
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <circle cx="18" cy="5" r="3" />
                    <circle cx="6" cy="12" r="3" />
                    <circle cx="18" cy="19" r="3" />
                    <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
                    <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
                  </svg>
                  <span>اشتراک‌گذاری</span>
                </button>
                <button
                  type="button"
                  className={MENU_ITEM}
                  onClick={handleChangeTitle}
                  aria-label="تغییر عنوان گفتگو"
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M12 20h9" />
                    <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
                  </svg>
                  <span>تغییر عنوان</span>
                </button>
                {isOwner && !isClosed && (
                  <button
                    type="button"
                    className={MENU_ITEM}
                    onClick={() => {
                      setMoreMenuOpen(false);
                      setTransferOpen(true);
                    }}
                    aria-label="انتقال گفتگو به شخص دیگر"
                  >
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden
                    >
                      <path d="M17 1l4 4-4 4" />
                      <path d="M3 11V9a4 4 0 0 1 4-4h14" />
                      <path d="M7 23l-4-4 4-4" />
                      <path d="M21 13v2a4 4 0 0 1-4 4H3" />
                    </svg>
                    <span>انتقال به شخص دیگر</span>
                  </button>
                )}
                {canManageLifecycleOverride && (
                  <button
                    type="button"
                    className={MENU_ITEM}
                    onClick={() => {
                      setMoreMenuOpen(false);
                      setLifecycleOverrideOpen(true);
                    }}
                    aria-label="تنظیمات بستن برای این کاربر"
                  >
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                    </svg>
                    <span>تنظیمات بستن برای این کاربر</span>
                  </button>
                )}
                {otherPerson && !blockStatus?.is_blocked && (
                  <button
                    type="button"
                    className={MENU_ITEM_DANGER}
                    onClick={handleBlockUser}
                    aria-label="مسدود کردن این کاربر"
                  >
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <circle cx="12" cy="12" r="10" />
                      <line x1="4.93" y1="4.93" x2="19.07" y2="19.07" />
                    </svg>
                    <span>مسدود کردن این کاربر</span>
                  </button>
                )}
                {otherPerson && blockStatus?.blocked_by_me && (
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
                {isOwner && !isClosed && (
                  <button
                    type="button"
                    className={MENU_ITEM}
                    onClick={handleCloseTicket}
                    disabled={closing}
                    aria-label="بستن گفتگو"
                  >
                    {closing ? (
                      <span className={MENU_SPINNER} aria-hidden />
                    ) : (
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        style={{ transform: "translateY(1px)" }}
                      >
                        <rect x="3" y="6" width="18" height="14" rx="2" ry="2" />
                        <path d="M7 6V4a5 5 0 0 1 10 0v2" />
                      </svg>
                    )}
                    <span>{closing ? "در حال بستن..." : "بستن گفتگو"}</span>
                  </button>
                )}
                {isOwner && (
                  <button
                    type="button"
                    className={MENU_ITEM_DANGER}
                    onClick={handleDeleteTicket}
                    disabled={deleting}
                    aria-label="حذف گفتگو"
                  >
                    {deleting ? (
                      <span className={MENU_SPINNER} aria-hidden />
                    ) : (
                      <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <polyline points="3 6 5 6 21 6" />
                        <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                        <line x1="10" y1="11" x2="10" y2="17" />
                        <line x1="14" y1="11" x2="14" y2="17" />
                      </svg>
                    )}
                    <span>{deleting ? "در حال حذف..." : "حذف گفتگو"}</span>
                  </button>
                )}
              </div>,
              document.body
            )}
        </div>
        <button
          type="button"
          className={classNames(HEADER_BTN, "chat-header__btn--back !border-s !border-s-[rgba(255,255,255,0.38)] h-11 w-11 min-h-[44px] min-w-[44px] active:scale-100 min-[768px]:h-11 min-[768px]:w-11 [.chats-shell--split_&]:min-[1081px]:hidden [&_svg]:!h-6 [&_svg]:!w-6 [&_svg]:scale-100 [&_svg]:[stroke-width:2.4] [[data-theme=dark]_&]:!border-s-white/10")}
          onClick={() => navigate("/chats")}
          aria-label="بازگشت به لیست گفتگوها"
          title="بازگشت به لیست"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <polyline points="15 18 9 12 15 6" />
          </svg>
        </button>
      </div>
      <Modal
        isOpen={confirmKind != null}
        onClose={() => {
          if (!confirmBusy) setConfirmKind(null);
        }}
        title={confirmCopy.title}
        name="chat-header-confirm"
      >
        <p className="m-0 text-sm leading-7 text-slate-700">{confirmCopy.body}</p>
        <div className="mt-5 flex justify-end gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={() => setConfirmKind(null)} disabled={confirmBusy}>
            انصراف
          </Button>
          <Button
            type="button"
            size="sm"
            theme="error"
            loading={confirmBusy}
            onClick={confirmKind === "delete" ? runDeleteTicket : runCloseTicket}
          >
            {confirmCopy.confirm}
          </Button>
        </div>
      </Modal>
      <Modal
        isOpen={changeTitleOpen}
        onClose={() => setChangeTitleOpen(false)}
        title="تغییر عنوان گفتگو"
        name="change-ticket-title"
      >
        <ChangeTitleForm
          initialTitle={ticket?.title || ""}
          ticketId={ticketId}
          onDone={(newTitle) => {
            setChangeTitleOpen(false);
            showSuccessToast("عنوان گفتگو با موفقیت تغییر کرد.");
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
      <ChatLifecycleUserOverrideModal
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
          showSuccessToast("گفتگو منتقل شد.");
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
    </header>
  );
}
