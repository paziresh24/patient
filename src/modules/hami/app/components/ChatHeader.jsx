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
import { Button, TextInput } from "@mantine/core";
import { getApiUrl } from "../api/client";
import { usePresence } from "../context/PresenceContext";
import { useTyping } from "../context/TypingContext";
import { useUserProfileModal } from "../context/UserProfileModalContext";
import { isApiSuccessResponse, normalizeApiUserMessage } from "../api/client";
import { openConfirmModal, showAlert, modals } from "../utils/modals";
import { showSuccessToast } from "../utils/notifications";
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
import "./ChatHeader.css";

const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const OTHER_CHATS_BADGE_COMPACT_DELAY_MS = 5000;

function toPersianDigits(n) {
  return String(n ?? "").replace(/\d/g, (d) => PERSIAN_DIGITS[parseInt(d, 10)]);
}

function ConversationTitleRow({ title, solo = false, titleIndicators = null }) {
  const TitleTag = solo ? "h1" : "p";
  const titleClassName = solo
    ? "chat-header__conversation-title chat-header__conversation-title--solo"
    : "chat-header__conversation-title";

  return (
    <div className="chat-header__conversation-title-row">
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
        <div className="chat-header__indicator-in-title">
          <EasybookPaidBadge onClick={onPaidBadgeClick} variant="pill" />
        </div>
      )}
      {showQuickChatBadge && (
        <div className="chat-header__indicator-in-title">
          <QuickChatIndicatorBadge onClick={onQuickChatBadgeClick} variant="pill" />
        </div>
      )}
      {showMarhamBadge && (
        <div className="chat-header__indicator-in-title">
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
      <TextInput
        label="عنوان گفتگو"
        value={value}
        onChange={(e) => {
          setValue(e.currentTarget.value);
          if (error) setError("");
        }}
        maxLength={255}
        autoFocus
        disabled={saving}
        error={error || undefined}
      />
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 16 }}>
        <Button type="button" variant="default" onClick={onClose} disabled={saving}>
          انصراف
        </Button>
        <Button type="submit" loading={saving}>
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
  const vardast = useVardastBridge(ticket?.viewer_remote_id ?? null);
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
    openConfirmModal({
      title: "حذف گفتگو",
      children: "این گفتگو به طور کامل حذف می‌شود و امکان بازیابی آن یا ساخت مجدد گفتگو وجود ندارد. آیا مطمئن هستید؟",
      labels: { confirm: "حذف", cancel: "انصراف" },
      confirmProps: { color: "red" },
      closeOnConfirm: false,
      onConfirm: async () => {
        setDeleting(true);
        try {
          const res = await fetch(getApiUrl(`/tickets/${ticketId}`), {
            method: "DELETE",
            credentials: "include",
          });
          const data = await res.json().catch(() => ({}));
          if (isApiSuccessResponse(res, data)) {
            modals.closeAll();
            setMoreMenuOpen(false);
            showSuccessToast(
              normalizeApiUserMessage(data?.message) || "گفتگو با موفقیت حذف شد."
            );
            navigate("/");
          } else {
            const errMsg =
              normalizeApiUserMessage(data?.message) || "حذف گفتگو انجام نشد. لطفاً دوباره تلاش کنید.";
            showAlert({ title: "خطا", message: errMsg });
          }
        } catch (err) {
          showAlert({ title: "خطا", message: "خطا در ارتباط با سرور." });
        } finally {
          setDeleting(false);
        }
      },
    });
  };

  const handleCloseTicket = () => {
    if (!ticketId || isClosed) return;
    setMoreMenuOpen(false);
    openConfirmModal({
      title: "بستن گفتگو",
      children: "پس از بستن، این گفتگو برای شما بسته می‌شود و کاربر دیگر نمی‌تواند از طریق این گفتگو ادامه دهد. مطمئن هستید؟",
      labels: { confirm: "بستن گفتگو", cancel: "انصراف" },
      confirmProps: { color: "red" },
      closeOnConfirm: false,
      onConfirm: async () => {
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
            modals.closeAll();
            setMoreMenuOpen(false);
            showSuccessToast(
              normalizeApiUserMessage(data?.message) || "گفتگو با موفقیت بسته شد."
            );
            onTicketUpdated?.();
          } else {
            const errMsg =
              normalizeApiUserMessage(data?.message) || "بستن گفتگو انجام نشد. لطفاً دوباره تلاش کنید.";
            showAlert({ title: "خطا", message: errMsg });
          }
        } catch (err) {
          showAlert({ title: "خطا", message: "خطا در ارتباط با سرور." });
        } finally {
          setClosing(false);
        }
      },
    });
  };

  const handleChangeTitle = () => {
    if (!ticketId) return;
    setMoreMenuOpen(false);
    const defaultTitle = ticket?.title || "";
    modals.open({
      modalId: "change-ticket-title",
      title: "تغییر عنوان گفتگو",
      dir: "rtl",
      centered: true,
      children: (
        <ChangeTitleForm
          initialTitle={defaultTitle}
          ticketId={ticketId}
          onDone={(newTitle) => {
            modals.closeAll();
            showSuccessToast("عنوان گفتگو با موفقیت تغییر کرد.");
            window.dispatchEvent(
              new CustomEvent("hami_ticket_title_updated", {
                detail: { ticketId: Number(ticketId), title: newTitle },
              })
            );
            onTicketUpdated?.();
          }}
          onClose={() => modals.closeAll()}
        />
      ),
    });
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

  return (
    <header className={`chat-header${otherPerson ? "" : " chat-header--solo"}${betaCompactTopEnabled ? " chat-header--compact" : ""}`}>
      <div className="chat-header__user">
        {otherPerson ? (
          <>
            <div className="chat-header__user-grid">
              <div className={storyRingWrapClass(storyRing, "chat-header__avatar-wrap chat-header__avatar-wrap--header")}>
                <button
                  type="button"
                  className="chat-header__user-trigger chat-header__user-avatar-btn"
                  onClick={handleOpenOtherPerson}
                  aria-haspopup={otherPersonStoryId ? undefined : "dialog"}
                  aria-label={otherPersonStoryId ? "مشاهده استوری" : "مشاهده پروفایل"}
                >
                  <UserAvatar
                    className="chat-header__avatar"
                    remoteId={otherPerson.remote_id}
                    fullName={otherName}
                    avatarUrl={otherPersonAvatarUrl}
                    alt={otherName || ""}
                  />
                </button>
                {showOtherChatsMenuItem && (
                  <button
                    type="button"
                    className={`chat-header__avatar-other-chats${otherChatsBadgeCompact ? " chat-header__avatar-other-chats--compact" : ""}`}
                    onClick={handleOpenOtherPerson}
                    title={otherChatsTitle}
                    aria-label={`مشاهده پروفایل — ${otherChatsTitle}`}
                  >
                    <span className="chat-header__avatar-other-chats-count">{otherChatsCountLabel}</span>
                    <span className="chat-header__avatar-other-chats-label">گفتگو</span>
                  </button>
                )}
                {showAvatarOnlineDot && (
                  <span
                    className={`avatar-online-dot${otherChatsBadgeCompact ? " avatar-online-dot--enter" : ""}`}
                    aria-hidden
                  />
                )}
              </div>
              <div
                className="chat-header__info-pill"
                role="button"
                tabIndex={0}
                aria-label="اطلاعات گفتگو"
                onClick={() => openChatInfoSheet({ peerName: otherName || "" })}
                onKeyDown={(e) => {
                  if (e.key === "Enter") openChatInfoSheet({ peerName: otherName || "" });
                }}
                style={{ cursor: "pointer" }}
              >
                {conversationTitle && !betaCompactTopEnabled ? (
                  <ConversationTitleRow title={conversationTitle} titleIndicators={titleIndicators} />
                ) : null}
                <div className="chat-header__user-meta">
                <div className="chat-header__person-meta">
                  {typingStatus && (
                    <span
                      className={`chat-header__typing-status chat-header__typing-status--${typingStatus}`}
                      aria-live="polite"
                      aria-label={typingStatus === "recording" ? "در حال ضبط صدا" : "در حال نوشتن"}
                      title={typingStatus === "recording" ? "در حال ضبط صدا" : "در حال نوشتن"}
                    >
                      {typingStatus === "typing" ? (
                        <span className="chat-header__typing-icon" aria-hidden>
                          <svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z" />
                          </svg>
                        </span>
                      ) : (
                        <span className="chat-header__typing-icon chat-header__typing-icon--recording" aria-hidden>
                          <svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M12 2a3 3 0 0 1 3 3v7a3 3 0 0 1-6 0V5a3 3 0 0 1 3-3Z" />
                            <path d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v3" />
                          </svg>
                        </span>
                      )}
                    </span>
                  )}
                  <div className="chat-header__name-row">
                    <button
                      type="button"
                      className="chat-header__name-trigger"
                      onClick={(e) => {
                        e.stopPropagation();
                        openChatInfoSheet({ peerName: otherName || "" });
                      }}
                      aria-haspopup={otherPersonStoryId ? undefined : "dialog"}
                      aria-label={otherPersonStoryId ? "مشاهده استوری" : "مشاهده پروفایل"}
                    >
                      <h1 className="chat-header__name">{otherName || "کاربر"}</h1>
                    </button>
                  </div>
                  {compactAppt ? (
                    <span className="chat-header__appt-line">
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                        <rect x="3" y="4" width="18" height="18" rx="2" />
                        <path d="M16 2v4M8 2v4M3 10h18" />
                      </svg>
                      نوبت امروز {compactAppt.time}
                    </span>
                  ) : null}
                  {connectionLine ? (
                    <>
                      <span className="chat-header__person-meta-sep" aria-hidden="true">
                        ·
                      </span>
                      <ConnectionStatusLine line={connectionLine} className="chat-header__presence" />
                    </>
                  ) : (otherIsOnline || lastSeenText) && (
                    <>
                      <span className="chat-header__person-meta-sep" aria-hidden="true">
                        ·
                      </span>
                      <span
                        className={`chat-header__presence${otherIsOnline ? " chat-header__presence--online" : ""}`}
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
            <div className="chat-header__avatar-wrap">
              <UserAvatar
                className="chat-header__avatar chat-header__avatar--conversation"
                remoteId={ticketId ?? ticket?.id}
                fullName={ticket?.title || `گفتگو #${ticketId}`}
                avatarUrl={null}
                aria-hidden
              />
            </div>
            <div className="chat-header__info-pill chat-header__info-pill--solo">
              <div className="chat-header__name-wrap chat-header__name-wrap--solo">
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

      <div className="chat-header__actions">
        {vardast.available && !betaCompactTopEnabled && (
          <button
            type="button"
            className="chat-header__vardast"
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
        <div className="chat-header__more-wrap">
          <button
            ref={moreBtnRef}
            type="button"
            className="chat-header__btn chat-header__btn--more"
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
                className="chat-header__more-menu chat-header__more-menu--fixed"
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
                    className="chat-header__more-item"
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
                  className="chat-header__more-item"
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
                  className="chat-header__more-item"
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
                    className="chat-header__more-item"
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
                    className="chat-header__more-item"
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
                    className="chat-header__more-item chat-header__more-item--danger"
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
                    className="chat-header__more-item"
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
                    className="chat-header__more-item"
                    onClick={handleCloseTicket}
                    disabled={closing}
                    aria-label="بستن گفتگو"
                  >
                    {closing ? (
                      <span className="chat-header__more-spinner" aria-hidden />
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
                    className="chat-header__more-item chat-header__more-item--danger"
                    onClick={handleDeleteTicket}
                    disabled={deleting}
                    aria-label="حذف گفتگو"
                  >
                    {deleting ? (
                      <span className="chat-header__more-spinner" aria-hidden />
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
          className="chat-header__btn chat-header__btn--back"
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
