/**
 * اطلاع‌رسانی پذیرش۲۴: یک کانالِ تلگرامی که خودِ صفحه‌ی گفتگوست، نه تقلیدی از آن.
 * اطلاعیه‌ها به شکلِ پیام‌های دریافتیِ «پذیرش۲۴» به همان MessageList گفتگو داده می‌شوند (حباب، دم،
 * تاریخِ بین پیام‌ها، متن و لینک و ایموجیِ اپل، عکس و گالریِ داخلِ برنامه، منوی لمس/کلیک راست با نوار
 * ری‌اکشن). فرقِ کانال: کادر نوشتن ندارد، ری‌اکشن‌ها با شمارش و تعداد بازدید در حباب، و مدیرها
 * نوشتن/ویرایش/حذف دارند.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import classNames from "@/common/utils/classNames";
import Modal from "@/common/components/atom/modal";
import Button from "@/common/components/atom/button";
import { ShareIcon } from "@/common/components/icons/share";
import EditIcon from "@/common/components/icons/edit";
import TrashIcon from "@/common/components/icons/trash";
import UsersIcon from "@/common/components/icons/users";
import { useNavigate } from "../router";
import {
  applyAnnouncementEvent,
  applyReaction,
  deleteAnnouncement,
  fetchAnnouncements,
  fetchCanWriteAnnouncement,
  markAnnouncementRead,
  notifyAnnouncementsRead,
  reactToAnnouncement,
} from "../api/announcements";
import { subscribeToAnnouncements } from "../api/wsShared";
import { showErrorToast, showSuccessToast } from "../utils/notifications";
import { clearChatScroll, findTopVisibleMessage, readChatScroll, saveChatScroll } from "../utils/chatScrollMemory";
import { APP_BASE_TITLE, formatChatPageTitle, setDocumentTitle } from "../utils/pageTitle";
import { useBrowserBackToClose } from "../hooks/useBrowserBackToClose";
import { useTopOverlayHeight } from "../hooks/useTopOverlayHeight";
import AnnouncementsHeader, { ANNOUNCEMENTS_PAGE_CLASS, TOP_OVERLAY_CLASS } from "./AnnouncementsHeader";
import MessageList from "./MessageList";
import ImageGallery from "./ImageGallery";
import GlassLoadIndicator from "./GlassLoadIndicator";

const CHANNEL_TITLE = "اطلاع‌رسانی پذیرش۲۴";
/** کلیدِ جای خواندنِ کانال در همان حافظه‌ی جای خواندنِ گفتگوها */
const SCROLL_MEMORY_KEY = "announcements";
/** فرستنده‌ی همه‌ی پست‌ها؛ شناسه‌ی صفر یعنی آواتاری گرفته نمی‌شود و همه یک دسته‌اند. */
const CHANNEL_SENDER = { remote_id: 0, full_name: "پذیرش۲۴", name: "پذیرش۲۴", hide_avatar: true };

const AUDIENCE_LABEL = {
  all: "همه",
  doctors: "درمانگران",
  patients: "کاربران",
};

function itemDate(item) {
  return item.published_at || item.created_at || null;
}

function escapeHtml(text) {
  return String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/** عنوانِ پررنگ و بعد متن، به همان زبانِ متنِ پیام‌ها (formatMessageBody لینک و ایموجی را می‌سازد). */
function announcementBody(item) {
  const title = String(item.title || "").trim();
  const body = escapeHtml(item.body || "");
  return title ? `<b>${escapeHtml(title)}</b>${body ? `\n${body}` : ""}` : body;
}

function absoluteUrl(url) {
  if (!url) return null;
  try {
    return new URL(url, window.location.href).href;
  } catch {
    return null;
  }
}

function imageAttachment(item) {
  const url = absoluteUrl(item.image_url);
  if (!url) return [];
  const filename = decodeURIComponent(new URL(url).pathname.split("/").pop() || "") || `paziresh24-${item.id}.jpg`;
  return [
    {
      // شناسه‌ی غیرعددی: کش عکس به نشانیِ همین عکس بسته است (عکسِ ویرایش‌شده نشانیِ تازه دارد)
      id: `announcement:${url}`,
      url,
      filename,
      mimetype: "image/jpeg",
      ...(item.image_width && item.image_height ? { width: item.image_width, height: item.image_height } : {}),
    },
  ];
}

// خودِ متن و عکس اطلاعیه به اشتراک گذاشته می‌شود، نه لینک صفحه (صفحه برای غیرعضو باز نمی‌شود).
async function shareAnnouncement(item) {
  const text = `${item.title}\n\n${item.body}\n\nپذیرش۲۴`;
  let files;
  if (item.image_url && navigator.canShare) {
    try {
      const res = await fetch(item.image_url);
      const blob = await res.blob();
      const ext = (blob.type.split("/")[1] || "jpg").replace("jpeg", "jpg");
      files = [new File([blob], `paziresh24-${item.id}.${ext}`, { type: blob.type || "image/jpeg" })];
    } catch {
      files = undefined;
    }
  }
  if (navigator.share) {
    try {
      if (files && navigator.canShare?.({ files, text })) {
        await navigator.share({ title: item.title, text, files });
      } else {
        await navigator.share({ title: item.title, text });
      }
      return;
    } catch (err) {
      if (err?.name === "AbortError") return;
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    showSuccessToast("متن اطلاعیه کپی شد.");
    return;
  } catch {
    // مرورگرهای قدیمی یا صفحه‌ی غیر https: راهِ قدیمیِ کپی، مثل اشتراکِ گفتگو در ChatHeader
  }
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  try {
    if (!document.execCommand("copy")) throw new Error("copy failed");
    showSuccessToast("متن اطلاعیه کپی شد.");
  } catch {
    showErrorToast("اشتراک‌گذاری روی این دستگاه ممکن نشد.");
  } finally {
    document.body.removeChild(ta);
  }
}

export default function AnnouncementsPage() {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [canWrite, setCanWrite] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [myRemoteId, setMyRemoteId] = useState(null);
  const [unreadAnchor, setUnreadAnchor] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [topOverlayRef, topOverlayHeight] = useTopOverlayHeight();
  const [composeRef, composeHeight] = useTopOverlayHeight(0);
  const listRef = useRef(null);
  const messageListRef = useRef(null);
  const positionedRef = useRef(false);
  const stickToBottomRef = useRef(true);
  const showScrollToBottomRef = useRef(false);
  const [showScrollToBottom, setShowScrollToBottom] = useState(false);
  const [isListScrolling, setIsListScrolling] = useState(false);
  const scrollingTimerRef = useRef(null);
  const scrollMemoryTimerRef = useRef(null);

  useEffect(() => {
    setDocumentTitle(formatChatPageTitle(CHANNEL_TITLE));
    return () => setDocumentTitle(APP_BASE_TITLE);
  }, []);

  useEffect(
    () => () => {
      if (scrollingTimerRef.current) clearTimeout(scrollingTimerRef.current);
      if (scrollMemoryTimerRef.current) clearTimeout(scrollMemoryTimerRef.current);
    },
    []
  );

  const markSeen = useCallback((list) => {
    const unseen = list.filter((a) => a.seen_by_viewer === false);
    if (!unseen.length) return;
    const ids = unseen.map((a) => Number(a.id));
    Promise.allSettled(unseen.map((a) => markAnnouncementRead(a.id))).then(() => notifyAnnouncementsRead(ids));
  }, []);

  const load = useCallback(
    async ({ first = false } = {}) => {
      try {
        const list = await fetchAnnouncements();
        setItems(list);
        setError(null);
        if (first) {
          // مثل گفتگو: «N پیام خوانده‌نشده» بالای اولین خبرِ ندیده
          const unseen = list
            .filter((a) => a.seen_by_viewer === false)
            .sort((a, b) => new Date(itemDate(a) || 0).getTime() - new Date(itemDate(b) || 0).getTime());
          if (unseen.length && unseen.length < list.length) setUnreadAnchor({ key: unseen[0].id, count: unseen.length });
        }
        markSeen(list);
      } catch (err) {
        setError({ status: err?.status, message: err?.message || "دریافت اطلاعیه‌ها ناموفق بود." });
      } finally {
        setLoading(false);
      }
    },
    [markSeen]
  );

  useEffect(() => {
    let cancelled = false;
    load({ first: true });
    fetchCanWriteAnnouncement()
      .then((data) => {
        if (cancelled) return;
        setCanWrite(!!data.can_write);
        setIsAdmin(!!data.is_admin);
        setMyRemoteId(data.remote_id ?? null);
      })
      .catch(() => {});
    // خبرِ تازه، ویرایش یا حذف در همین لحظه روی کانالِ باز دیده شود.
    const unsubscribe = subscribeToAnnouncements((evt) => {
      setItems((prev) => applyAnnouncementEvent(prev, evt));
      if (evt.type === "announcement") markSeen([{ id: evt.id, seen_by_viewer: false }]);
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [load, markSeen]);

  const retryLoad = useCallback(() => {
    setLoading(true);
    load({ first: !positionedRef.current });
  }, [load]);
  const resync = useCallback(() => load(), [load]);

  const canManage = useCallback(
    (item) => isAdmin || (myRemoteId != null && Number(item.author_remote_id) === Number(myRemoteId)),
    [isAdmin, myRemoteId]
  );

  // قدیمی‌ترین بالا، تازه‌ترین پایین؛ هر خبر یک پیامِ دریافتی از «پذیرش۲۴»
  const messages = useMemo(
    () =>
      [...items]
        .sort((a, b) => new Date(itemDate(a) || 0).getTime() - new Date(itemDate(b) || 0).getTime())
        .map((item) => ({
          id: item.id,
          body: announcementBody(item),
          created_at: itemDate(item),
          sender_remote_id: 0,
          user: CHANNEL_SENDER,
          attachments: imageAttachment(item),
          view_count: item.view_count ?? 0,
          reactions: item.reactions,
          _channelBadge: canManage(item) ? `برای ${AUDIENCE_LABEL[item.audience] || item.audience}` : null,
        })),
    [items, canManage]
  );

  const findItem = useCallback((id) => itemsRef.current.find((it) => Number(it.id) === Number(id)) ?? null, []);
  const removeItem = useCallback((id) => setItems((prev) => prev.filter((it) => Number(it.id) !== Number(id))), []);
  const setItemReactions = useCallback(
    (id, reactions) => setItems((prev) => prev.map((it) => (Number(it.id) === Number(id) ? { ...it, reactions } : it))),
    []
  );

  const handleReact = useCallback(
    async (message, emojiKey) => {
      const item = findItem(message.id);
      if (!item) return;
      const previous = item.reactions;
      setItemReactions(item.id, applyReaction(previous, emojiKey));
      try {
        const updated = await reactToAnnouncement(item.id, emojiKey);
        if (updated) setItemReactions(item.id, updated);
      } catch (err) {
        if (err?.status === 404) {
          removeItem(item.id);
          showErrorToast("این اطلاعیه دیگر در دسترس نیست.");
          return;
        }
        setItemReactions(item.id, previous);
        showErrorToast(err?.message || "ثبت ری‌اکشن ناموفق بود.");
      }
    },
    [findItem, removeItem, setItemReactions]
  );

  const confirmDelete = async () => {
    const item = deleteTarget;
    setDeleteTarget(null);
    if (!item) return;
    try {
      await deleteAnnouncement(item.id);
      removeItem(item.id);
      showSuccessToast("اطلاعیه حذف شد.");
    } catch (err) {
      showErrorToast(err?.message || "حذف اطلاعیه ناموفق بود.");
    }
  };

  // ── گالریِ عکس: همان گالریِ داخلِ برنامه‌ی گفتگو، با همه‌ی عکس‌های کانال ──
  const [galleryImages, setGalleryImages] = useState([]);
  const [galleryIndex, setGalleryIndex] = useState(0);
  const [isGalleryOpen, setIsGalleryOpen] = useState(false);

  const handleImageClick = useCallback(
    (attachment) => {
      const all = [];
      messages.forEach((msg) => {
        (msg.attachments || []).forEach((img) => {
          all.push({ ...img, _messageId: msg.id, sourceUrl: img.url });
        });
      });
      const index = all.findIndex((img) => String(img.id) === String(attachment.id));
      if (index >= 0) all[index] = { ...all[index], ...attachment, _messageId: all[index]._messageId, sourceUrl: all[index].sourceUrl };
      setGalleryImages(all);
      setGalleryIndex(index >= 0 ? index : 0);
      setIsGalleryOpen(true);
    },
    [messages]
  );

  const closeGalleryInternal = useCallback(() => {
    messageListRef.current?.closeActionsMenu?.();
    setIsGalleryOpen(false);
    setGalleryImages([]);
    setGalleryIndex(0);
  }, []);
  const closeGallery = useBrowserBackToClose(isGalleryOpen, closeGalleryInternal);
  const nextImage = useCallback(() => setGalleryIndex((prev) => Math.min(prev + 1, galleryImages.length - 1)), [galleryImages.length]);
  const prevImage = useCallback(() => setGalleryIndex((prev) => Math.max(prev - 1, 0)), []);

  useEffect(() => {
    if (isGalleryOpen) messageListRef.current?.closeActionsMenu?.();
  }, [galleryIndex, isGalleryOpen]);

  const handleGalleryOpenMessageActions = useCallback(
    (attachment, event) => {
      const message = messages.find((m) => Number(m.id) === Number(attachment?._messageId));
      if (message) messageListRef.current?.openActionsMenuForMessage?.(message, event);
    },
    [messages]
  );

  // ── منوی پیام: کپی و نوار ری‌اکشن از خودِ MessageList؛ اشتراک و (برای مدیرها) ویرایش/حذف از کانال ──
  const channel = useMemo(
    () => ({
      onReact: handleReact,
      menuItems: (message) => {
        const item = findItem(message.id);
        if (!item) return [];
        const list = [
          {
            key: "share",
            label: "اشتراک‌گذاری",
            icon: <ShareIcon className="h-4 w-4" aria-hidden />,
            onClick: () => shareAnnouncement(item),
          },
        ];
        if (canManage(item)) {
          list.push(
            {
              key: "edit",
              label: "ویرایش",
              icon: <EditIcon className="h-4 w-4" aria-hidden />,
              onClick: () => navigate(`/chats/announcements/create?edit=${item.id}`, { state: { edit: item } }),
            },
            {
              key: "delete",
              label: "حذف",
              danger: true,
              icon: <TrashIcon className="h-4 w-4" aria-hidden />,
              onClick: () => setDeleteTarget(item),
            }
          );
        }
        return list;
      },
    }),
    [handleReact, findItem, canManage, navigate]
  );

  // ── اسکرول، مثل گفتگو: باز شدن روی اولین خبرِ ندیده یا جای خواندنِ قبلی یا آخرین خبر ──
  const scrollToBottom = useCallback(() => {
    const el = listRef.current;
    if (!el) return;
    const apply = () => {
      el.scrollTop = Math.max(0, el.scrollHeight - el.clientHeight);
    };
    apply();
    requestAnimationFrame(() => {
      apply();
      requestAnimationFrame(apply);
    });
    stickToBottomRef.current = true;
    showScrollToBottomRef.current = false;
    setShowScrollToBottom(false);
  }, []);

  useLayoutEffect(() => {
    const el = listRef.current;
    if (!el || loading || !messages.length) return;
    if (positionedRef.current) {
      if (stickToBottomRef.current) scrollToBottom();
      return;
    }
    positionedRef.current = true;
    const placeAt = (key, offset) => {
      const place = () => {
        const t = el.querySelector(`[data-message-id="${CSS.escape(String(key))}"]`);
        if (!t) return;
        el.scrollTop += t.getBoundingClientRect().top - (el.getBoundingClientRect().top + 72) - offset;
      };
      const t = el.querySelector(`[data-message-id="${CSS.escape(String(key))}"]`);
      if (!t) return false;
      place();
      requestAnimationFrame(() => {
        place();
        requestAnimationFrame(place);
      });
      stickToBottomRef.current = false;
      return true;
    };
    if (unreadAnchor && placeAt(unreadAnchor.key, 36)) return;
    const saved = readChatScroll(SCROLL_MEMORY_KEY);
    if (saved && placeAt(saved.key, saved.offset)) return;
    scrollToBottom();
  }, [loading, messages, unreadAnchor, topOverlayHeight, composeHeight, scrollToBottom]);

  // عکس‌ها بعد از رسیدن قد می‌گیرند؛ اگر پایینِ کانال بودیم، پایین بمانیم.
  useEffect(() => {
    const el = listRef.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(() => {
      if (positionedRef.current && stickToBottomRef.current) el.scrollTop = Math.max(0, el.scrollHeight - el.clientHeight);
    });
    Array.from(el.children).forEach((child) => ro.observe(child));
    return () => ro.disconnect();
  }, [loading, messages.length]);

  const handleScroll = (e) => {
    const el = e.currentTarget;
    if (!isListScrolling) setIsListScrolling(true);
    if (scrollingTimerRef.current) clearTimeout(scrollingTimerRef.current);
    scrollingTimerRef.current = setTimeout(() => {
      setIsListScrolling(false);
      scrollingTimerRef.current = null;
    }, 1200);
    const { scrollTop, scrollHeight, clientHeight } = el;
    stickToBottomRef.current = scrollTop + clientHeight >= scrollHeight - 2;
    // همان قاعده‌ی گفتگو: دکمه‌ی «برو به پایین» بیرون از ۱۰٪ پایین
    const nextShow = scrollTop + clientHeight < scrollHeight * 0.9;
    if (showScrollToBottomRef.current !== nextShow) {
      showScrollToBottomRef.current = nextShow;
      setShowScrollToBottom(nextShow);
    }
    if (scrollMemoryTimerRef.current) clearTimeout(scrollMemoryTimerRef.current);
    scrollMemoryTimerRef.current = setTimeout(() => {
      scrollMemoryTimerRef.current = null;
      if (!positionedRef.current) return;
      if (el.scrollTop + el.clientHeight >= el.scrollHeight - 24) {
        clearChatScroll(SCROLL_MEMORY_KEY);
        return;
      }
      const top = findTopVisibleMessage(el, 72);
      if (top) saveChatScroll(SCROLL_MEMORY_KEY, top.key, top.offset);
    }, 400);
  };

  const headerMenu = [
    canWrite && {
      key: "create",
      label: "نوشتن اطلاعیه‌ی تازه",
      onClick: () => navigate("/chats/announcements/create"),
      icon: <EditIcon />,
    },
    isAdmin && {
      key: "manage",
      label: "صف تأیید و نویسنده‌ها",
      onClick: () => navigate("/chats/announcements/manage"),
      icon: <UsersIcon />,
    },
  ].filter(Boolean);

  const subtitle = loading ? "در حال بارگذاری..." : items.length ? `${items.length.toLocaleString("fa-IR")} اطلاعیه` : "کانال رسمی";

  return (
    <div
      className={ANNOUNCEMENTS_PAGE_CLASS}
      dir="rtl"
      style={{ "--top-overlay-height": `${topOverlayHeight}px`, "--compose-height": `${composeHeight}px` }}
    >
      <div className={TOP_OVERLAY_CLASS} ref={topOverlayRef}>
        <AnnouncementsHeader subtitle={subtitle} menuItems={headerMenu} onBack={() => navigate("/chats")} showUnreadElsewhere />
      </div>
      <div className="chat-page__body absolute inset-0 z-[1] overflow-hidden">
        {showScrollToBottom && (
          <button
            type="button"
            className="motion-pop-in motion-interactive absolute bottom-[calc(var(--compose-height,0px)_+_10px)] start-2 z-10 flex size-[43px] cursor-pointer items-center justify-center overflow-visible rounded-full border-0 bg-white text-slate-500 shadow-[0_1px_3px_rgba(0,0,0,0.15)] transition active:bg-slate-100"
            onClick={scrollToBottom}
            aria-label="برو به پایین"
            title="برو به پایین"
          >
            <svg className="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M5 9l7 7 7-7" />
            </svg>
          </button>
        )}
        <div
          className={classNames(
            "chat-page__list scrollbar-auto-hide flex h-full min-h-0 flex-col overflow-y-auto overflow-x-hidden bg-transparent px-0 pb-[calc(var(--compose-height,0px)_+_16px)] pt-[calc(var(--top-overlay-height,72px)_+_4px)] [-webkit-overflow-scrolling:touch] [scroll-behavior:auto] [&>.message-list]:mt-auto",
            { "scrollbar-auto-hide--active": isListScrolling }
          )}
          ref={listRef}
          onScroll={handleScroll}
        >
          {loading && !items.length ? (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden>
              <GlassLoadIndicator size="sm" label="در حال بارگذاری اطلاعیه‌ها" />
            </div>
          ) : (
            <MessageList
              ref={messageListRef}
              channel={channel}
              messages={messages}
              unreadAnchor={unreadAnchor}
              isInitialLoading={loading && !items.length}
              onImageClick={handleImageClick}
              onReconnectSync={resync}
              loadError={error && !items.length ? error : null}
              onRetryLoad={retryLoad}
              loadRetrying={loading}
              starterError="هنوز اطلاعیه‌ای منتشر نشده."
              onActionsMenuItemSelect={closeGallery}
            />
          )}
        </div>
        {/* کانال کادر نوشتن ندارد؛ نویسنده‌ها مثل مدیرِ کانالِ تلگرام از پایین می‌نویسند */}
        <div
          ref={composeRef}
          className={classNames(
            "pointer-events-none absolute inset-x-0 bottom-0 z-20 flex justify-center px-1.5 pb-[calc(10px+env(safe-area-inset-bottom,0px))] [&>*]:pointer-events-auto [&>*]:relative [&>*]:z-[1]",
            canWrite &&
              "pt-1 before:pointer-events-none before:absolute before:inset-x-0 before:-top-6 before:bottom-0 before:z-0 before:bg-[linear-gradient(to_top,rgba(239,239,244,0.85),rgba(239,239,244,0))] before:content-['']"
          )}
        >
          {canWrite && (
            <button
              type="button"
              className="flex h-[46px] w-full max-w-[560px] cursor-pointer items-center justify-center gap-2 rounded-full border-0 bg-white text-[15px] font-medium text-primary shadow-[0_1px_3px_rgba(0,0,0,0.12)] active:bg-slate-100 [&_svg]:h-5 [&_svg]:w-5"
              onClick={() => navigate("/chats/announcements/create")}
            >
              <EditIcon aria-hidden />
              <span>نوشتن اطلاعیه</span>
            </button>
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
          onOpenMessageActions={handleGalleryOpenMessageActions}
        />
      )}
      <Modal isOpen={!!deleteTarget} onClose={() => setDeleteTarget(null)} name="delete-announcement" title="حذف اطلاعیه">
        <p className="m-0 mb-5 text-sm leading-7 text-slate-700">این اطلاعیه برای همه حذف می‌شود.</p>
        <div className="flex gap-3">
          <Button theme="error" className="flex-1" onClick={confirmDelete}>
            حذف
          </Button>
          <Button variant="secondary" className="flex-1" onClick={() => setDeleteTarget(null)}>
            انصراف
          </Button>
        </div>
      </Modal>
    </div>
  );
}
