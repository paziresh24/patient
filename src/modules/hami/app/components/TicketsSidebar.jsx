/**
 * TicketsSidebar – سایدبار سمت چپ با لیست گفتگوها (مثل TicketList فرانت قدیمی)
 * درخواست به tickets list API می‌زند؛ با کلیک روی هر تیکت، آن تیکت در صفحه نمایش داده می‌شود.
 */

import Loading from "@/common/components/atom/loading";
import { useState, useEffect, useLayoutEffect, useCallback, useRef, useMemo } from "react";
import { getSessionCheck } from "../boot";
import { useBrowserBackToClose } from "../hooks/useBrowserBackToClose";
import { flushSync } from "react-dom";
import { useNavigate, useLocation } from "../router";
import { noteChatOpenedFromList } from "../utils/chatReturn";
import { getApiUrl } from "../api/client";
import { getMyProfile } from "../api/profile";
import { useQuickChatUserOpener } from "../hooks/useQuickChatUserOpener";
import { useCurrentUser } from "../context/CurrentUserContext";
// import { useStories } from "../context/StoriesContext";
import { ExternalPushPreviewAnchor } from "./GlobalExternalAlerts";
import ChatsList from "./ChatsList";
import GlassLoadIndicator from "./GlassLoadIndicator";
import TicketSearchBox from "./TicketSearchBox";
import SearchResults from "./SearchResults";
import QuickChatRecentChoiceModal from "./QuickChatRecentChoiceModal";
import StoriesStrip from "./StoriesStrip";
import ShareTargetBanner from "./ShareTargetBanner";
import { useTicketsListRealtime } from "../hooks/useTicketsListRealtime";
import { publishLocalMessagesRead, subscribeToAnnouncements, subscribeToConnectionRestored } from "../api/wsShared";
import { ANNOUNCEMENTS_READ_EVENT, applyAnnouncementEvent, fetchAnnouncements } from "../api/announcements";
import { applyLocalReadToTickets } from "../utils/locallyReadTickets";
// import { getAutoReplySettings } from "../api/autoReply";
import {
  loadTicketsSidebarCache,
  loadTicketsSidebarCacheFromStorage,
  saveTicketsSidebarCache,
  loadTicketsArchiveCache,
  saveTicketsArchiveCache,
} from "../utils/ticketsSidebarLocalCache";
import { isBrowserOffline } from "../utils/offline";
import PillTabs from "./PillTabs";
import ConnectionStatusLine, { useConnectionLine } from "./ConnectionStatusLine";
import GlobalAudioPlayerBar from "./GlobalAudioPlayerBar";
import { betaDockPlayerEnabled } from "../utils/betaDockPlayer";
import { showErrorToast } from "../utils/notifications";
import toast from "react-hot-toast";
import cn from "@/common/utils/classNames";
import { betaArchiveEnabled } from "../utils/betaArchive";
import { usePullToRefresh } from "../hooks/usePullToRefresh";
import SearchIcon from "@/common/components/icons/search";
import CloseIcon from "@/common/components/icons/close";
import BackIcon from "@/common/components/icons/back";
import ChatIcon from "@/common/components/icons/chat";
import ArchiveIcon from "../icons/ArchiveIcon";
import { toUserMessage } from "../utils/userMessage";


// ── Tailwind building blocks ────────────────────────────────────────────────
// Site look: flat surfaces, plain 40px round icon buttons (like the app bar actions). No glass / blur / gradients.
const ICON_BTN =
  "flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 text-slate-700 transition-colors duration-150 enabled:active:bg-black/[0.06] disabled:cursor-not-allowed disabled:opacity-60";
const ARCHIVE_ROW =
  "flex w-full cursor-pointer items-center gap-3 border-0 border-b border-solid border-slate-100 bg-white px-4 py-2.5 text-start font-[inherit] text-[15px] text-slate-900 active:bg-slate-50";
// Block (not flex column): flex + overflow scroll lets rows shrink/skip paint on Chrome mobile with content-visibility.
// The end padding clears the floating bottom nav (--hami-bottom-inset, set by the /_/chats page).
const LIST_SCROLL =
  "block min-h-0 flex-1 basis-0 overflow-y-auto overflow-x-hidden [-webkit-overflow-scrolling:touch] pb-[calc(16px+var(--hami-bottom-inset,0px))]";

const PER_PAGE = 50;
const SCROLL_LOAD_THRESHOLD = 120;
const SEARCH_CACHE_KEY = "hami_ticket_search";
const PROFILE_PROMPT_DISMISSED_KEY = "hami_profile_prompt_dismissed_until";
const PROFILE_PROMPT_DISMISS_MS = 7 * 24 * 60 * 60 * 1000; // 1 week
// const SMART_INTAKE_PROMPT_DISMISSED_KEY = "hami_smart_intake_prompt_dismissed_until";
// const SMART_INTAKE_PROMPT_DISMISS_MS = 7 * 24 * 60 * 60 * 1000; // 1 week

const toPersianDigitsSafe = (n) => String(n ?? "").replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[d]);

function loadSearchFromStorage() {
  try {
    const raw = sessionStorage.getItem(SEARCH_CACHE_KEY);
    if (!raw) return null;
    const cached = JSON.parse(raw);
    if (!cached || (!cached.sections && cached.query === undefined)) return null;
    return {
      sections: Array.isArray(cached.sections) ? cached.sections : [],
      query: typeof cached.query === "string" ? cached.query : "",
      scope: typeof cached.scope === "string" ? cached.scope : "all",
      page: Number.isFinite(cached.page) ? cached.page : 1,
    };
  } catch (e) {
    return null;
  }
}

function saveSearchToStorage(sections, query, scope, page) {
  try {
    sessionStorage.setItem(
      SEARCH_CACHE_KEY,
      JSON.stringify({
        sections: sections || [],
        query: query || "",
        scope: scope || "all",
        page: page || 1,
      })
    );
  } catch (e) {
    // ignore
  }
}

/** آیا احتمالاً صفحهٔ بعدی نتیجه دارد (بر اساس پر بودن صفحهٔ فعلی) */
function searchResultsHasMore(sections, scope = "all", perPage = 10) {
  if (!Array.isArray(sections) || sections.length === 0) return false;

  const relevantTypes =
    scope === "users"
      ? ["user"]
      : scope === "titles"
        ? ["title"]
        : scope === "messages"
          ? ["message"]
          : ["title", "user", "message"];

  return sections.some(
    (section) =>
      relevantTypes.includes(section.type) && (section.items?.length ?? 0) >= perPage
  );
}

function SidebarSearchRefreshIsland({ onOpenSearch }) {
  return (
    <div className="tickets-sidebar__actions-island inline-flex shrink-0 items-center">
      <button
        type="button"
        className={cn("tickets-sidebar__btn", ICON_BTN)}
        onClick={onOpenSearch}
        aria-label="جستجو"
        title="جستجو"
      >
        <SearchIcon className="h-6 w-6" />
      </button>
    </div>
  );
}

const ARCHIVED_COUNTS_KEY = "hami_archived_counts";
function readArchivedCounts() {
  if (!betaArchiveEnabled || typeof window === "undefined") return { count: 0, unread: 0 };
  try {
    const v = JSON.parse(localStorage.getItem(ARCHIVED_COUNTS_KEY) || "null");
    return { count: Number(v?.count) || 0, unread: Number(v?.unread) || 0 };
  } catch {
    return { count: 0, unread: 0 };
  }
}
function writeArchivedCounts(count, unread) {
  try {
    localStorage.setItem(ARCHIVED_COUNTS_KEY, JSON.stringify({ count, unread }));
  } catch {
    /* storage full or blocked: the row just shows after the first load, as before */
  }
}

function saveTicketsToStorage(tickets, hasMore, currentPage) {
  void saveTicketsSidebarCache(tickets, hasMore, currentPage);
}

const PROFILE_SECTIONS_KEY = "hami:profile-sections";
function readSavedProfileSections() {
  try {
    const saved = JSON.parse(localStorage.getItem(PROFILE_SECTIONS_KEY) || "null");
    return saved && typeof saved === "object" ? saved : null;
  } catch {
    return null;
  }
}

const countUnreadChats = (tickets) =>
  tickets.filter((t) => Number(t.unread_count) > 0 || t.marked_unread === true).length;

// the list is paged: the server's count, moved by what changed here since it was read
function formatUnreadBadge(tickets, announcementUnread = 0, server = null) {
  const loaded = countUnreadChats(tickets);
  const chats = server ? Math.max(loaded, server.total + loaded - server.loaded) : loaded;
  const count = chats + (announcementUnread > 0 ? 1 : 0);
  if (!count) return null;
  return count > 99 ? "99+" : count.toLocaleString("fa-IR");
}

export default function TicketsSidebar({
  isOpen,
  onClose,
  currentTicketId,
  mode = "overlay", // "overlay" | "fullpage" | "pane"
  onHasAssigneeTicketChange,
}) {
  const connectionLine = useConnectionLine();
  const isListLayout = mode === "fullpage" || mode === "pane";
  const navigate = useNavigate();
  const location = useLocation();
  const { remoteId: currentUserRemoteId } = useCurrentUser();
  // const { canPost } = useStories();
  const onAfterQuickChatNavigate = useCallback(() => {
    if (mode === "overlay" && onClose) onClose();
  }, [mode, onClose]);
  const {
    quickChatChoice,
    setQuickChatChoice,
    quickChatCreating,
    quickChatBusyUserId,
    handleOpenQuickChatUser,
    handleQuickChatCreateAndOpen,
    handleContinueRecentChat,
  } = useQuickChatUserOpener({ onAfterNavigate: onAfterQuickChatNavigate });
  const listRef = useRef(null);
  const sentinelRef = useRef(null);
  const searchBoxRef = useRef(null);
  const topOverlayRef = useRef(null);
  const headerIslandRef = useRef(null);
  const [topOverlayHeight, setTopOverlayHeight] = useState(64);
  const loadingNextRef = useRef(false);
  const hasMoreRef = useRef(true);
  const pageRef = useRef(1);
  const cachedTicketsShownRef = useRef(false);
  const [tickets, setTickets] = useState([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(null);
  const [canParticipate, setCanParticipate] = useState(false);
  const [pinningTicketId, setPinningTicketId] = useState(null);
  // بایگانی (beta): archiveView یعنی پوشه‌ی «بایگانی‌شده‌ها» باز است
  const [archiveView, setArchiveView] = useState(false);
  // تعداد بایگانی‌ها کنار کش فهرست می‌ماند تا ردیف «بایگانی‌شده‌ها» با همان فریم اول بیاید و بعد فهرست را هل ندهد
  const [archivedCount, setArchivedCount] = useState(() => readArchivedCounts().count);
  const [archivedUnreadCount, setArchivedUnreadCount] = useState(() => readArchivedCounts().unread);
  const [serverUnreadChats, setServerUnreadChats] = useState(null);
  useEffect(() => {
    writeArchivedCounts(archivedCount, archivedUnreadCount);
  }, [archivedCount, archivedUnreadCount]);
  const archiveViewRef = useRef(false);
  archiveViewRef.current = archiveView;
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchResult, setSearchResult] = useState(null);
  const [searchNoMore, setSearchNoMore] = useState(false);
  const [searchLoadingMore, setSearchLoadingMore] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  // { short, long, tags, links } — the last answer is kept on the device, so the «complete your
  // profile» banner is in the list's first frame instead of pushing every row down when it arrives
  const [profileSections, setProfileSectionsState] = useState(readSavedProfileSections);
  const setProfileSections = useCallback((sections) => {
    setProfileSectionsState(sections);
    try {
      localStorage.setItem(PROFILE_SECTIONS_KEY, JSON.stringify(sections));
    } catch {
      // storage full: the banner still works for this page
    }
  }, []);
  const [profileBannerDismissed, setProfileBannerDismissed] = useState(false);
  // فهرست تازه (beta): دکمه‌ی خوانده‌نشده، روی گفتگوهای بارگذاری‌شده
  const [betaListFilter, setBetaListFilter] = useState("all");
  // Telegram: a chat opened from the unread tab stays there until the tab is left
  const [readInUnreadTab, setReadInUnreadTab] = useState(() => new Set());
  const switchListFilter = useCallback((next) => {
    setBetaListFilter(next);
    setReadInUnreadTab(new Set());
  }, []);
  // const [smartIntakeBannerDismissed, setSmartIntakeBannerDismissed] = useState(false);
  // /** null = هنوز چک نشده؛ true/false = وضعیت دستیار هوشمند */
  // const [smartIntakeEnabled, setSmartIntakeEnabled] = useState(null);

  /** مرتب‌سازی: سنجاق → درخواست بازگشایی (اساینی، غیرسنجاق) → بقیه؛ هر بخش بر اساس updated_at */
  const sortTickets = useCallback((list) => {
    const reopenPending = [];
    const pinned = [];
    const normal = [];
    const byUpdated = (a, b) =>
      new Date(b.updated_at || 0).getTime() - new Date(a.updated_at || 0).getTime();

    (list || []).forEach((t) => {
      const isAssignee =
        currentUserRemoteId != null &&
        t.assignee?.remote_id != null &&
        Number(t.assignee.remote_id) === Number(currentUserRemoteId);
      const isReopen = isAssignee && t.reopen_request_pending === true;
      if (t.is_pinned) pinned.push(t);
      else if (isReopen) reopenPending.push(t);
      else normal.push(t);
    });

    pinned.sort(byUpdated);
    reopenPending.sort(byUpdated);
    normal.sort(byUpdated);
    return [...pinned, ...reopenPending, ...normal];
  }, [currentUserRemoteId]);

  const sortTicketsRef = useRef(sortTickets);
  sortTicketsRef.current = sortTickets;

  // اطلاع‌رسانی پذیرش۲۴: مثل یک گفتگوی واقعی داخل همین لیست می‌نشیند و بر اساس زمانِ
  // آخرین خبر مرتب می‌شود (نه سنجاق‌شده‌ی ثابت) — با پیام تازه در گفتگوی دیگر پایین می‌رود.
  const [announcementList, setAnnouncementList] = useState([]);

  useEffect(() => {
    let cancelled = false;
    fetchAnnouncements()
      .then((list) => {
        if (!cancelled) setAnnouncementList(list);
      })
      .catch(() => {});
    const unsubscribe = subscribeToAnnouncements((evt) => {
      setAnnouncementList((prev) => applyAnnouncementEvent(prev, evt));
    });
    // صفحه‌ی خبرها باز شد و خوانده‌ها ثبت شد: نشانِ نخوانده همین‌جا صفر شود.
    const onRead = (e) => {
      const ids = e.detail?.ids;
      setAnnouncementList((prev) =>
        prev.map((a) => (!ids || ids.includes(Number(a.id)) ? { ...a, seen_by_viewer: true } : a))
      );
    };
    window.addEventListener(ANNOUNCEMENTS_READ_EVENT, onRead);
    return () => {
      cancelled = true;
      unsubscribe();
      window.removeEventListener(ANNOUNCEMENTS_READ_EVENT, onRead);
    };
  }, []);

  const latestAnnouncement = announcementList[0] || null;
  const announcementUnread = useMemo(
    () => announcementList.filter((a) => a.seen_by_viewer === false).length,
    [announcementList]
  );

  const announcementTicket = useMemo(() => {
    if (!latestAnnouncement) return null;
    return {
      id: "announcement",
      __isAnnouncement: true,
      title: "اطلاع‌رسانی پذیرش۲۴",
      updated_at: latestAnnouncement.published_at,
      created_at: latestAnnouncement.published_at,
      last_message_content: latestAnnouncement.title,
      unread_count: announcementUnread,
      owner: null,
      assignee: null,
      is_pinned: false,
      pinned: 0,
      reopen_request_pending: false,
      ticket_status: 0,
    };
  }, [latestAnnouncement, announcementUnread]);

  const displayTickets = useMemo(() => {
    const base =
      betaListFilter !== "all"
        ? tickets.filter((t) => Number(t.unread_count) > 0 || t.marked_unread === true || readInUnreadTab.has(t.id))
        : tickets;
    // while the list itself loads, the skeleton shows instead of this lone row
    if (archiveView || !announcementTicket || (loading && tickets.length === 0)) return base;
    if (betaListFilter !== "all" && announcementUnread === 0) return base;
    return sortTickets([...base, announcementTicket]);
  }, [tickets, betaListFilter, archiveView, announcementTicket, announcementUnread, sortTickets, loading, readInUnreadTab]);

  // هر فهرست حافظه‌ی خودش را دارد؛ جابه‌جایی بین اصلی و بایگانی فوری است
  const saveList = useCallback((list, more, pageNum) => {
    if (archiveViewRef.current) void saveTicketsArchiveCache(list, more, pageNum);
    else saveTicketsToStorage(list, more, pageNum);
  }, []);

  const persistTickets = useCallback((nextTickets) => {
    saveList(nextTickets, hasMoreRef.current, pageRef.current);
  }, [saveList]);

  // یک گفتگوی کاملاً تازه (مثلاً از یک نوبت تازه‌گرفته‌شده) در فهرست محلی نیست؛
  // به‌جای نادیده گرفتن رویداد، صفحه‌ی اول را دوباره می‌گیریم تا بدون رفرش دستی دیده شود.
  const fetchTicketsRef = useRef(null);
  const refreshingForUnknownTicketRef = useRef(false);
  const handleUnknownTicket = useCallback(() => {
    if (refreshingForUnknownTicketRef.current) return;
    refreshingForUnknownTicketRef.current = true;
    Promise.resolve(fetchTicketsRef.current?.(1)).finally(() => {
      refreshingForUnknownTicketRef.current = false;
    });
  }, []);

  useTicketsListRealtime({
    setTickets,
    sortTickets,
    currentTicketId,
    currentUserRemoteId,
    onTicketsChange: persistTickets,
    onUnknownTicket: handleUnknownTicket,
    enabled: isOpen,
  });

  useEffect(() => {
    if (!isOpen || !currentTicketId) return;
    publishLocalMessagesRead(Number(currentTicketId));
  }, [isOpen, currentTicketId]);

  const fetchTickets = useCallback(async (pageNum) => {
    const isFirstPage = pageNum === 1;
    const loadFallback = () =>
      archiveViewRef.current ? loadTicketsArchiveCache() : loadTicketsSidebarCacheFromStorage({ allowStale: true });
    // پاسخی که برای فهرست قبلی رسیده، فهرستی را که الان باز است عوض نمی‌کند
    const view = archiveViewRef.current;
    const switchedAway = () => view !== archiveViewRef.current;

    if (isBrowserOffline()) {
      if (isFirstPage) {
        const fallback =
          loadFallback() ??
          (archiveViewRef.current ? null : await loadTicketsSidebarCache({ allowStale: true }));
        if (fallback?.tickets?.length) {
          setTickets(sortTicketsRef.current(applyLocalReadToTickets(fallback.tickets)));
          setHasMore(fallback.hasMore);
          setPage(fallback.currentPage);
          pageRef.current = fallback.currentPage;
          hasMoreRef.current = fallback.hasMore;
          setError(null);
        } else {
          setError("اتصال اینترنت برقرار نیست و لیست گفتگو ذخیره نشده است.");
        }
        setLoading(false);
        loadingNextRef.current = false;
      }
      return;
    }

    if (isFirstPage) {
      setLoading(true);
      setError(null);
      loadingNextRef.current = false;
    } else {
      loadingNextRef.current = true;
      setLoadingMore(true);
    }
    try {
      const params = new URLSearchParams();
      params.set("page", String(pageNum));
      params.set("per_page", String(PER_PAGE));
      params.set("hostname", window.location.hostname || "");
      const inArchive = betaArchiveEnabled && archiveViewRef.current;
      if (betaArchiveEnabled) params.set("archived", inArchive ? "only" : "exclude");
      const url = getApiUrl(`/tickets?${params.toString()}`);
      const res = await fetch(url, {
        method: "GET",
        credentials: "include",
        headers: { "Cache-Control": "no-cache" },
      });
      const text = await res.text();
      if (switchedAway()) return;
      if (!res.ok) {
        if (isFirstPage) {
          const fallback = loadFallback();
          if (fallback?.tickets?.length) {
            setTickets(sortTicketsRef.current(applyLocalReadToTickets(fallback.tickets)));
            setError(null);
          } else {
            setError("بارگذاری گفتگوها ناموفق بود.");
            setTickets([]);
          }
        }
        return;
      }
      if (!text || !text.trim()) {
        if (isFirstPage) setTickets([]);
        setHasMore(false);
        hasMoreRef.current = false;
        return;
      }
      const data = JSON.parse(text);
      const list = data.status === "OK" && Array.isArray(data.data) ? data.data : [];
      const totalPages = data.totalPages ?? (list.length >= PER_PAGE ? 999 : 1);
      const more = pageNum < totalPages;
      setHasMore(more);
      hasMoreRef.current = more;
      const sortedList = sortTicketsRef.current(applyLocalReadToTickets(list));
      if (isFirstPage && !inArchive && data.unread_chats_count !== undefined) {
        setServerUnreadChats({ total: Number(data.unread_chats_count) || 0, loaded: countUnreadChats(sortedList) });
      }
      if (isFirstPage && betaArchiveEnabled && !inArchive && data.archived_count !== undefined) {
        setArchivedCount(Number(data.archived_count) || 0);
        setArchivedUnreadCount(Number(data.archived_unread_count) || 0);
      }
      // بایگانی‌ای که هنوز روی دستگاه نیست از قبل گرفته می‌شود تا ورود اول هم منتظر نماند
      if (isFirstPage && betaArchiveEnabled && !inArchive && Number(data.archived_count) > 0 && !loadTicketsArchiveCache()) {
        params.set("archived", "only");
        void fetch(getApiUrl(`/tickets?${params.toString()}`), { credentials: "include" })
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
            if (d?.status !== "OK" || !Array.isArray(d.data)) return;
            void saveTicketsArchiveCache(d.data, (d.totalPages ?? 1) > 1, 1);
          })
          .catch(() => {});
      }
      if (isFirstPage) {
        setTickets(sortedList);
        saveList(sortedList, totalPages > 1, 1);
        cachedTicketsShownRef.current = false;
      } else {
        setTickets((prev) => {
          const prevIds = new Set(prev.map((t) => t.id));
          const toAdd = list.filter((t) => t.id != null && !prevIds.has(t.id));
          return sortTicketsRef.current([...prev, ...toAdd]);
        });
      }
      setPage(pageNum);
      pageRef.current = pageNum;
    } catch (err) {
      console.error("TicketsSidebar fetch error:", err);
      if (isFirstPage && !switchedAway()) {
        const fallback = loadFallback();
        if (fallback?.tickets?.length) {
          setTickets(sortTicketsRef.current(applyLocalReadToTickets(fallback.tickets)));
          setError(null);
        } else {
          setError("خطا در دریافت گفتگوها.");
          setTickets([]);
        }
      }
    } finally {
      if (switchedAway()) {
        if (!isFirstPage) setLoadingMore(false);
      } else if (isFirstPage) {
        setLoading(false);
        loadingNextRef.current = false;
      } else {
        setLoadingMore(false);
        loadingNextRef.current = false;
      }
    }
  }, []);

  fetchTicketsRef.current = fetchTickets;

  useEffect(() => {
    if (!isOpen) return;
    // the same answer AuthGate waited for (one request per page load, started with the page)
    getSessionCheck().then(({ canParticipate }) => setCanParticipate(canParticipate));
  }, [isOpen]);

  const handlePinToggle = useCallback(async (ticket) => {
    if (!ticket?.id || pinningTicketId != null) return;
    setPinningTicketId(ticket.id);
    const wasPinned = !!ticket.is_pinned;
    const nextPinned = !wasPinned;
    try {
      const res = await fetch(getApiUrl(`/tickets/${ticket.id}/pin`), {
        method: wasPinned ? "DELETE" : "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && (data.status === "OK" || data.status === "SUCCESS")) {
        cachedTicketsShownRef.current = false;
        setTickets((prev) => {
          const updated = prev.map((t) =>
            t.id === ticket.id ? { ...t, is_pinned: nextPinned, pinned_at: data?.data?.pinned_at ?? t.pinned_at } : t
          );
          const sorted = sortTickets(updated);
          saveList(sorted, hasMoreRef.current, pageRef.current);
          return sorted;
        });
      }
    } catch (err) {
      console.error("Pin toggle error:", err);
    } finally {
      setPinningTicketId(null);
    }
  }, [pinningTicketId, fetchTickets, sortTickets]);

  const handleArchiveToggle = useCallback(async (ticket) => {
    if (!ticket?.id) return;
    const toArchive = !archiveViewRef.current;
    // فوراً از فهرست برود؛ اگر سرور رد کرد سرِ جای قبلی برمی‌گردد
    let snapshot = [];
    cachedTicketsShownRef.current = false;
    setTickets((prev) => {
      snapshot = prev;
      const next = prev.filter((t) => t.id !== ticket.id);
      saveList(next, hasMoreRef.current, pageRef.current);
      return next;
    });
    setArchivedCount((c) => Math.max(0, c + (toArchive ? 1 : -1)));
    const rollback = () => {
      setTickets((prev) => {
        if (prev.some((t) => t.id === ticket.id)) return prev;
        const merged = snapshot.filter((t) => t.id === ticket.id || prev.some((p) => p.id === t.id));
        prev.forEach((t) => {
          if (!merged.some((m) => m.id === t.id)) merged.unshift(t);
        });
        saveList(merged, hasMoreRef.current, pageRef.current);
        return merged;
      });
      setArchivedCount((c) => Math.max(0, c + (toArchive ? -1 : 1)));
    };
    try {
      const res = await fetch(getApiUrl(`/tickets/${ticket.id}/archive`), {
        method: toArchive ? "POST" : "DELETE",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.status !== "OK") {
        rollback();
        showErrorToast(toUserMessage(data?.message, "بایگانی انجام نشد."));
      }
    } catch (err) {
      console.error("Archive toggle error:", err);
      rollback();
      showErrorToast("بایگانی انجام نشد.");
    }
  }, []);

  // بایگانیِ چند گفتگو با هم: فوراً از فهرست می‌روند، درخواست‌ها هم‌زمان و در پس‌زمینه
  const handleArchiveBulk = useCallback((list) => {
    const items = (list || []).filter((t) => t?.id);
    if (!items.length) return;
    const toArchive = !archiveViewRef.current;
    const ids = new Set(items.map((t) => t.id));
    let snapshot = [];
    cachedTicketsShownRef.current = false;
    setTickets((prev) => {
      snapshot = prev;
      const next = prev.filter((t) => !ids.has(t.id));
      saveList(next, hasMoreRef.current, pageRef.current);
      return next;
    });
    setArchivedCount((c) => Math.max(0, c + (toArchive ? items.length : -items.length)));

    // برگرداندنِ گفتگوها سرِ جای قبلی‌شان در فهرست
    const restore = (back) => {
      if (!back.length) return;
      const backIds = new Set(back.map((t) => t.id));
      setTickets((prev) => {
        const have = new Set(prev.map((t) => t.id));
        const merged = snapshot.filter((t) => have.has(t.id) || backIds.has(t.id));
        prev.forEach((t) => {
          if (!merged.some((m) => m.id === t.id)) merged.unshift(t);
        });
        saveList(merged, hasMoreRef.current, pageRef.current);
        return merged;
      });
      setArchivedCount((c) => Math.max(0, c + (toArchive ? -back.length : back.length)));
    };

    const send = (ticket, archive) =>
      fetch(getApiUrl(`/tickets/${ticket.id}/archive`), {
        method: archive ? "POST" : "DELETE",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
      })
        .then((res) => res.json().catch(() => ({})).then((data) => res.ok && data.status === "OK"))
        .catch(() => false);

    let undone = false;
    Promise.all(items.map((t) => send(t, toArchive))).then((oks) => {
      if (undone) return;
      const failed = items.filter((_, i) => !oks[i]);
      if (failed.length) {
        restore(failed);
        showErrorToast(
          failed.length === items.length
            ? "بایگانی انجام نشد."
            : `${failed.length.toLocaleString("fa-IR")} گفتگو بایگانی نشد.`
        );
      }
    });

    const n = items.length.toLocaleString("fa-IR");
    const text = toArchive
      ? items.length > 1 ? `${n} گفتگو بایگانی شد` : "بایگانی شد"
      : items.length > 1 ? `${n} گفتگو از بایگانی بیرون آمد` : "از بایگانی بیرون آمد";
    toast(
      (t) => (
        <span className="flex w-full items-center gap-3">
          <span>{text}</span>
          <button
            type="button"
            className="ms-auto cursor-pointer border-0 bg-transparent font-semibold text-primary"
            onClick={() => {
              undone = true;
              restore(items);
              items.forEach((x) => send(x, !toArchive));
              toast.dismiss(t.id);
            }}
          >
            برگرداندن
          </button>
        </span>
      ),
      { duration: 4000 }
    );
  }, []);

  const openArchiveView = useCallback((open) => {
    archiveViewRef.current = open;
    setArchiveView(open);
    const cached = open ? loadTicketsArchiveCache() : loadTicketsSidebarCacheFromStorage({ allowStale: true });
    const shown = cached?.tickets?.length ? cached : null;
    setTickets(shown ? sortTicketsRef.current(applyLocalReadToTickets(shown.tickets)) : []);
    setHasMore(shown ? shown.hasMore : true);
    hasMoreRef.current = shown ? shown.hasMore : true;
    setPage(shown ? shown.currentPage : 1);
    pageRef.current = shown ? shown.currentPage : 1;
    setLoading(true); // with nothing kept yet, the skeleton until the list arrives; never «گفتگویی یافت نشد»
    cachedTicketsShownRef.current = !!shown;
    fetchTickets(1);
  }, [fetchTickets]);
  // در موبایل بایگانی آدرس خودش را دارد (/chats?archive=1)، پس برگشت از گفتگو دوباره به همان‌جا می‌رسد
  const archiveRouted = mode === "fullpage";
  const archivePushedRef = useRef(false);
  useEffect(() => {
    if (!archiveRouted || !betaArchiveEnabled || location.pathname !== "/chats") return;
    const want = new URLSearchParams(location.search).get("archive") === "1";
    if (want !== archiveViewRef.current) openArchiveView(want);
  }, [archiveRouted, location.pathname, location.search, openArchiveView]);
  const enterArchive = () => {
    if (!archiveRouted) return openArchiveView(true);
    archivePushedRef.current = true;
    navigate("/chats?archive=1");
  };
  const leaveArchive = () => {
    if (!archiveRouted) return openArchiveView(false);
    if (archivePushedRef.current) navigate(-1);
    else navigate("/chats", { replace: true });
    archivePushedRef.current = false;
  };
  // دسکتاپ: دکمهٔ برگشت مرورگر از بایگانی به فهرست اصلی برمی‌گردد
  useBrowserBackToClose(!archiveRouted && archiveView, () => openArchiveView(false), "archive");

  useEffect(() => {
    const handler = () => {
      cachedTicketsShownRef.current = false;
      fetchTickets(1);
    };
    window.addEventListener("ticketsListRefresh", handler);
    return () => window.removeEventListener("ticketsListRefresh", handler);
  }, [fetchTickets]);

  // پیام‌هایی که وقتی برنامه پشت صفحه بود یا اتصال قطع بود رسیده‌اند از رویداد لحظه‌ای جا می‌مانند:
  // با برگشتن به برنامه و وصل شدن دوباره، فهرست (و کش دستگاه) از سرور تازه می‌شود
  useEffect(() => {
    if (!isOpen) return undefined;
    let lastRefresh = Date.now();
    const refresh = () => {
      if (archiveViewRef.current || Date.now() - lastRefresh < 5000) return;
      lastRefresh = Date.now();
      fetchTickets(1);
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    const unsubRestored = subscribeToConnectionRestored(refresh);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      unsubRestored?.();
    };
  }, [isOpen, fetchTickets]);

  useEffect(() => {
    const handler = (e) => {
      const ticketId = Number(e?.detail?.ticketId);
      const title = e?.detail?.title;
      if (!ticketId || !title) return;
      setTickets((prev) => {
        let changed = false;
        const next = prev.map((t) => {
          if (Number(t.id) === ticketId) {
            changed = true;
            return { ...t, title };
          }
          return t;
        });
        if (changed) {
          const sorted = sortTickets(next);
          saveList(sorted, hasMoreRef.current, pageRef.current);
          return sorted;
        }
        return prev;
      });
    };
    window.addEventListener("hami_ticket_title_updated", handler);
    return () => window.removeEventListener("hami_ticket_title_updated", handler);
  }, [sortTickets]);

  // اگر حداقل یک تیکت اساین کاربر فعلی است، به والد بده (برای نمایش دکمه/مودال پروفایل)
  useEffect(() => {
    if (currentUserRemoteId == null) return;
    setTickets((prev) => (prev.length ? sortTickets(prev) : prev));
  }, [currentUserRemoteId, sortTickets]);

  useEffect(() => {
    if (typeof onHasAssigneeTicketChange !== "function" || currentUserRemoteId == null) return;
    const has = tickets.some(
      (t) => t?.assignee?.remote_id != null && Number(t.assignee.remote_id) === Number(currentUserRemoteId)
    );
    onHasAssigneeTicketChange(has);
  }, [tickets, currentUserRemoteId, onHasAssigneeTicketChange]);

  // یک هفته بستن بنر پروفایل را در localStorage ذخیره کن
  useEffect(() => {
    try {
      const until = localStorage.getItem(PROFILE_PROMPT_DISMISSED_KEY);
      if (until != null) {
        const t = parseInt(until, 10);
        if (!Number.isNaN(t) && t > Date.now()) setProfileBannerDismissed(true);
      }
    } catch (_) {}
  }, []);

  // // یک هفته بستن بنر دعوت به دستیار هوشمند
  // useEffect(() => {
  //   try {
  //     const until = localStorage.getItem(SMART_INTAKE_PROMPT_DISMISSED_KEY);
  //     if (until != null) {
  //       const t = parseInt(until, 10);
  //       if (!Number.isNaN(t) && t > Date.now()) setSmartIntakeBannerDismissed(true);
  //     }
  //   } catch (_) {}
  // }, []);

  // // وضعیت فعال بودن دستیار هوشمند (فقط برای canPost)
  // useEffect(() => {
  //   if (!isListLayout || !canPost || smartIntakeBannerDismissed) {
  //     return;
  //   }
  //   let cancelled = false;
  //   getAutoReplySettings()
  //     .then((data) => {
  //       if (cancelled) return;
  //       setSmartIntakeEnabled(!!data?.smart_intake_enabled);
  //     })
  //     .catch(() => {
  //       if (!cancelled) setSmartIntakeEnabled(null);
  //     });
  //   return () => {
  //     cancelled = true;
  //   };
  // }, [isListLayout, canPost, smartIntakeBannerDismissed, location.pathname]);

  // در fullpage اگر کاربر حداقل یک تیکت اساینه، پروفایل را چک کن برای بنر
  const hasAssigneeTicket = tickets.some(
    (t) => t?.assignee?.remote_id != null && Number(t.assignee.remote_id) === Number(currentUserRemoteId)
  );
  useEffect(() => {
    if (!isListLayout || !currentUserRemoteId || !hasAssigneeTicket) return;
    let cancelled = false;
    getMyProfile()
      .then((data) => {
        if (cancelled) return;
        setProfileSections({
          short: !!(data?.short_description && String(data.short_description).trim()),
          long: !!(data?.long_description && String(data.long_description).trim()),
          tags: Array.isArray(data?.tags) && data.tags.length > 0,
          links: Array.isArray(data?.links) && data.links.length > 0,
        });
      })
      .catch(() => {
        if (!cancelled) setProfileSections({ short: false, long: false, tags: false, links: false });
      });
    return () => { cancelled = true; };
  }, [isListLayout, currentUserRemoteId, hasAssigneeTicket]);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;

    const applyCached = (cached) => {
      if (cached?.tickets?.length) {
        setTickets(sortTickets(applyLocalReadToTickets(cached.tickets)));
        setHasMore(cached.hasMore);
        setPage(cached.currentPage);
        pageRef.current = cached.currentPage;
        setError(null);
        hasMoreRef.current = cached.hasMore;
        cachedTicketsShownRef.current = true;
        return true;
      }
      setPage(1);
      pageRef.current = 1;
      setHasMore(true);
      hasMoreRef.current = true;
      cachedTicketsShownRef.current = false;
      return false;
    };

    const syncCached =
      loadTicketsSidebarCacheFromStorage() ??
      loadTicketsSidebarCacheFromStorage({ allowStale: true });
    applyCached(syncCached);

    void loadTicketsSidebarCache({ allowStale: true }).then((cached) => {
      if (cancelled || !cached?.tickets?.length) return;
      if (!syncCached?.tickets?.length) {
        applyCached(cached);
      }
    });

    setLoadingMore(false);
    loadingNextRef.current = false;
    hasMoreRef.current = syncCached?.hasMore ?? true;
    if (!isBrowserOffline()) {
      fetchTickets(1);
    }
    return () => {
      cancelled = true;
    };
  }, [isOpen, fetchTickets, sortTickets]);

  const handleListScroll = useCallback(() => {
    const el = listRef.current;
    if (!el || loading) return;
    if (!hasMore || loadingNextRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = el;
    const nearBottom = scrollHeight - clientHeight <= scrollTop + SCROLL_LOAD_THRESHOLD;
    if (nearBottom) {
      fetchTickets(pageRef.current + 1);
    }
  }, [hasMore, loading, fetchTickets]);

  useEffect(() => {
    if (!isOpen || !hasMore || loading || loadingNextRef.current) return;
    let observer = null;
    const id = setTimeout(() => {
      const listEl = listRef.current;
      const sentinelEl = sentinelRef.current;
      if (!listEl || !sentinelEl) return;
      observer = new IntersectionObserver(
        (entries) => {
          const [e] = entries;
          if (!e?.isIntersecting) return;
          if (!hasMoreRef.current || loadingNextRef.current) return;
          fetchTickets(pageRef.current + 1);
        },
        { root: listEl, rootMargin: "200px 0px", threshold: 0 }
      );
      observer.observe(sentinelEl);
    }, 100);
    return () => {
      clearTimeout(id);
      if (observer) observer.disconnect();
    };
  }, [isOpen, hasMore, loading, loadingMore, tickets.length, fetchTickets]);

  const handleSelectTicket = (ticketId) => {
    noteChatOpenedFromList();
    if (betaListFilter === "unread") setReadInUnreadTab((prev) => new Set(prev).add(ticketId));
    navigate(`/chats/${ticketId}`);
    if (mode === "overlay" && onClose) onClose();
  };

  const handleRefresh = useCallback(() => {
    cachedTicketsShownRef.current = false;
    pageRef.current = 1;
    hasMoreRef.current = true;
    setPage(1);
    setHasMore(true);
    fetchTickets(1);
    window.dispatchEvent(new CustomEvent("storyListRefresh", { detail: { force: true } }));
  }, [fetchTickets]);

  // کشیدن فهرست به پایین برای تازه کردن، مثل تلگرام (به‌جای دکمه‌ی بروزرسانی)
  const [ptrBusy, setPtrBusy] = useState(false);
  const ptrStartedAtRef = useRef(0);
  useEffect(() => {
    if (!ptrBusy) return undefined;
    const elapsed = Date.now() - ptrStartedAtRef.current;
    if (!loading && elapsed > 400) {
      setPtrBusy(false);
      return undefined;
    }
    const t = window.setTimeout(() => setPtrBusy((b) => (b && !loading ? false : b)), Math.max(450 - elapsed, 50));
    const cap = window.setTimeout(() => setPtrBusy(false), 10000);
    return () => {
      window.clearTimeout(t);
      window.clearTimeout(cap);
    };
  }, [ptrBusy, loading]);
  const ptr = usePullToRefresh({
    scrollRef: listRef,
    enabled: !isSearchOpen,
    isRefreshing: ptrBusy,
    attachKey: isSearchOpen ? "search" : "list",
    onRefresh: () => {
      ptrStartedAtRef.current = Date.now();
      setPtrBusy(true);
      handleRefresh();
    },
  });

  const handleOpenSearch = useCallback(() => {
    const cached = loadSearchFromStorage();
    flushSync(() => {
      setIsSearchOpen(true);
      if (cached?.sections?.length || cached?.query) {
        setSearchResult({
          sections: cached.sections || [],
          query: cached.query || "",
          scope: cached.scope || "all",
          page: cached.page || 1,
        });
        setSearchNoMore(
          !searchResultsHasMore(cached.sections || [], cached.scope || "all", 10)
        );
      } else {
        setSearchResult(null);
        setSearchNoMore(false);
      }
    });
    searchBoxRef.current?.focus();
  }, []);

  const closeSearchInternal = useCallback(() => {
    setIsSearchOpen(false);
    setSearchLoading(false);
  }, []);
  // Telegram: the phone's back button closes search (it used to leave the messenger)
  const handleCloseSearch = useBrowserBackToClose(isSearchOpen, closeSearchInternal);

  const active = isListLayout ? true : isOpen;

  // before paint: the list's top padding matches the header in the same frame (closing search moved the rows 42px)
  useLayoutEffect(() => {
    if (!active) return;
    const overlay = topOverlayRef.current;
    const island = headerIslandRef.current;
    if (!overlay || !island) return;

    const updateHeight = () => {
      const overlayTop = overlay.getBoundingClientRect().top;
      // نوار پخش زیر سرصفحه جزو همان بالا است و جایش در فهرست نگه داشته می‌شود
      const islandBottom = betaDockPlayerEnabled
        ? Math.max(island.getBoundingClientRect().bottom, overlay.getBoundingClientRect().bottom)
        : island.getBoundingClientRect().bottom;
      const h = islandBottom - overlayTop;
      if (h > 0) setTopOverlayHeight(Math.ceil(h));
    };

    updateHeight();
    const ro = new ResizeObserver(updateHeight);
    ro.observe(overlay);
    ro.observe(island);
    return () => ro.disconnect();
  }, [active, isSearchOpen, mode]);

  const showProfileBanner =
    isListLayout &&
    !isSearchOpen &&
    hasAssigneeTicket &&
    profileSections &&
    (!profileSections.short ||
      !profileSections.long ||
      !profileSections.tags ||
      !profileSections.links) &&
    !profileBannerDismissed;

  // const showSmartIntakeBanner =
  //   isListLayout &&
  //   !isSearchOpen &&
  //   !!canPost &&
  //   !smartIntakeBannerDismissed &&
  //   smartIntakeEnabled === false;
  const showSmartIntakeBanner = false;

  const listTopContent = useMemo(() => {
    const filledCount = profileSections
      ? [profileSections.short, profileSections.long, profileSections.tags, profileSections.links].filter(Boolean)
          .length
      : 0;
    return (
      <div className="tickets-sidebar__list-top flex shrink-0 flex-col">
        <ShareTargetBanner />
        {!isListLayout ? null : (
          <>
        <ExternalPushPreviewAnchor variant="sidebar" />
        {showProfileBanner && (
          // Telegram's suggestion row («Set your birthday…»): bold title, grey line, a close at the end; the row opens it
          <div
            className="relative flex shrink-0 cursor-pointer items-center gap-3 bg-white py-2.5 pe-2 ps-4 after:absolute after:bottom-0 after:end-0 after:start-4 after:h-px after:bg-black/[0.06] active:bg-slate-50"
            role="button"
            tabIndex={0}
            aria-label="تکمیل پروفایل"
            onClick={() => navigate("/chat-profile")}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") navigate("/chat-profile");
            }}
          >
            <div className="min-w-0 flex-1">
              <p className="m-0 text-[15px] font-semibold leading-5 text-slate-900">پروفایل خود را تکمیل کنید</p>
              <p className="m-0 mt-0.5 truncate text-[13px] leading-[18px] text-slate-500">
                {toPersianDigitsSafe(filledCount)} از ۴ بخش کامل شده؛ بیماران راحت‌تر شما را پیدا می‌کنند
              </p>
            </div>
            <button
              type="button"
              className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 text-slate-400 active:bg-black/[0.06]"
              onClick={(e) => {
                e.stopPropagation();
                try {
                  localStorage.setItem(PROFILE_PROMPT_DISMISSED_KEY, String(Date.now() + PROFILE_PROMPT_DISMISS_MS));
                } catch (_) {}
                setProfileBannerDismissed(true);
              }}
              aria-label="بستن"
              title="بستن (تا یک هفته نمایش داده نمی‌شود)"
            >
              <CloseIcon className="h-5 w-5" />
            </button>
          </div>
        )}
        {/* {showSmartIntakeBanner && (
          <div
            className="tickets-sidebar__smart-intake-banner"
            role="region"
            aria-label="پیام فعال‌سازی دستیار هوشمند"
          >
            <p className="tickets-sidebar__smart-intake-banner-text">
              دستیار هوشمند خود را فعال کنید
            </p>
            <div className="tickets-sidebar__smart-intake-banner-actions">
              <button
                type="button"
                className="tickets-sidebar__smart-intake-banner-btn"
                onClick={() => {
                  navigate("/chats/settings/auto-reply");
                }}
              >
                فعال‌سازی
              </button>
              <button
                type="button"
                className="tickets-sidebar__smart-intake-banner-close"
                onClick={() => {
                  try {
                    localStorage.setItem(
                      SMART_INTAKE_PROMPT_DISMISSED_KEY,
                      String(Date.now() + SMART_INTAKE_PROMPT_DISMISS_MS)
                    );
                  } catch (_) {}
                  setSmartIntakeBannerDismissed(true);
                }}
                aria-label="بستن"
                title="بستن (تا یک هفته نمایش داده نمی‌شود)"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>
          </div>
        )} */}
        {betaArchiveEnabled && !isSearchOpen && !archiveView && betaListFilter === "all" && archivedCount > 0 && (
          <button type="button" className={ARCHIVE_ROW} onClick={enterArchive}>
            <span className="flex size-12 flex-none items-center justify-center rounded-full bg-slate-100 text-slate-500" aria-hidden>
              <ArchiveIcon className="h-6 w-6" />
            </span>
            <span className="flex-1 font-medium">بایگانی‌شده‌ها</span>
            {archivedUnreadCount > 0 ? (
              <span className="min-w-[22px] rounded-full bg-slate-100 px-[7px] text-center text-xs leading-[22px] text-slate-600">{archivedUnreadCount.toLocaleString("fa-IR")}</span>
            ) : null}
          </button>
        )}
        {!archiveView && <StoriesStrip />}
          </>
        )}
      </div>
    );
  }, [isListLayout, isSearchOpen, showProfileBanner, showSmartIntakeBanner, profileSections, navigate, archiveView, archivedCount, archivedUnreadCount, openArchiveView, betaListFilter]);

  if (!active) return null;

  return (
    <>
      {mode === "overlay" && (
        <div
          className="fixed inset-0 z-[900] bg-black/40 [@media(min-width:1081px)]:[.chat-page_&]:absolute motion-overlay-enter"
          onClick={onClose}
          aria-hidden="true"
        />
      )}
      <aside
        data-hide-bottom-nav={archiveView || isSearchOpen ? "" : undefined}
        className={cn(
          "tickets-sidebar",
          isListLayout
            ? [
                `tickets-sidebar--${mode}`,
                "flex h-full w-full max-w-none flex-auto flex-col overflow-hidden bg-white shadow-none",
                // the archive is a page of its own
                archiveView && mode === "fullpage" ? "tickets-sidebar--archive fixed inset-0 z-[60]" : "relative",
                "[&_.stories-strip]:pb-1.5 [&_.chats-list-skeleton]:bg-transparent",
              ]
            : [
                "motion-sheet-enter fixed inset-y-0 start-0 z-[901] flex flex-col overflow-hidden",
                "w-[min(320px,92vw)] max-w-[320px] [@media(min-width:550px)]:w-[min(400px,85vw)] [@media(min-width:550px)]:max-w-[400px]",
                "ps-[env(safe-area-inset-right,0px)] bg-[var(--color-bg-primary,#fff)] shadow-[-4px_0_20px_rgba(0,0,0,0.12)]",
                "[@media(min-width:1081px)]:[.chat-page_&]:absolute",
              ]
        )}
        dir="rtl"
        role={mode === "overlay" ? "dialog" : "region"}
        aria-label="لیست گفتگوها"
        style={{
          "--tickets-sidebar-header-height": `${topOverlayHeight}px`,
        }}
      >
        <div
          className={cn(
            "tickets-sidebar__top-overlay pointer-events-auto absolute inset-x-0 top-0 z-20 bg-white before:!hidden after:!hidden [&>*]:relative [&>*]:z-[1]",
            "pt-[env(safe-area-inset-top,0px)]",
            isListLayout ? "px-0" : "px-2"
          )}
          ref={topOverlayRef}
        >
          <div
            className="tickets-sidebar__header-island pointer-events-auto box-border min-w-0 max-w-full overflow-visible [.hami-selecting_&]:!hidden"
            ref={headerIslandRef}
          >
            <div className={cn("box-border flex min-w-0 max-w-full shrink-0 justify-between gap-2 overflow-visible", isListLayout && !isSearchOpen && !archiveView ? "px-3 pb-0" : "h-14 items-center px-2.5")}>
            {isSearchOpen ? (
              <>
                <button
                  type="button"
                  className={cn("tickets-sidebar__btn -ms-2.5 h-12 w-12", ICON_BTN)}
                  onClick={handleCloseSearch}
                  aria-label="بازگشت به لیست"
                  title="بازگشت"
                >
                  <BackIcon className="h-6 w-6" />
                </button>
                <h2 className="m-0 min-w-0 flex-1 text-start text-base font-medium text-slate-900">جستجو</h2>
              </>
            ) : archiveView ? (
              <>
                <button
                  type="button"
                  className={cn("tickets-sidebar__btn -ms-2.5 h-12 w-12", ICON_BTN)}
                  onClick={leaveArchive}
                  aria-label="بازگشت"
                  title="بازگشت"
                >
                  <BackIcon className="h-6 w-6" />
                </button>
                <h2 className="m-0 min-w-0 flex-1 text-start text-base font-medium text-slate-900">بایگانی‌شده‌ها</h2>
              </>
            ) : isListLayout ? (
              <div className="flex w-full min-w-0 flex-col">
                {/* title on the start side, the search button on the end side, the folder chips under them */}
                <div className="flex h-14 items-center justify-between gap-2">
                  <h2 className="tickets-sidebar__beta-title m-0 min-w-0 truncate text-start text-[20px] font-semibold text-slate-900">
                    {connectionLine ? (
                      <ConnectionStatusLine line={connectionLine} />
                    ) : (
                      "گفت‌وگوها"
                    )}
                  </h2>
                  <button
                    type="button"
                    onClick={handleOpenSearch}
                    className="-me-1.5 flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-slate-700 active:bg-slate-100"
                    aria-label="جستجو"
                    title="جستجو"
                  >
                    <SearchIcon className="h-6 w-6" />
                  </button>
                </div>
                <PillTabs
                  className="mb-2 mt-0.5"
                  label="فیلتر گفتگوها"
                  value={betaListFilter === "unread" ? "unread" : "all"}
                  onChange={switchListFilter}
                  items={[
                    { id: "all", label: "همه" },
                    { id: "unread", label: "خوانده‌نشده", badge: formatUnreadBadge(tickets, announcementUnread, serverUnreadChats) },
                  ]}
                />
              </div>
            ) : (
              <>
                <div className="flex min-w-0 flex-1 items-center gap-2.5 [&>div]:min-w-0 [&>div]:overflow-hidden">
                  <div>
                    <h2 className="m-0 min-w-0 truncate text-xl font-bold leading-[1.3] text-slate-900">پیام‌ها</h2>
                    <span className="block text-xs text-slate-500">لیست گفتگوهای شما</span>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <SidebarSearchRefreshIsland
                    onOpenSearch={handleOpenSearch}
                    onRefresh={handleRefresh}
                    loading={loading && tickets.length === 0}
                    ticketsCount={tickets.length}
                  />
                  <button
                    type="button"
                    className={cn("tickets-sidebar__btn", ICON_BTN)}
                    onClick={onClose}
                    aria-label="بستن"
                    title="بستن"
                  >
                    <CloseIcon className="h-5 w-5" />
                  </button>
                </div>
              </>
            )}
            </div>
          </div>
          {!currentTicketId ? (
            <GlobalAudioPlayerBar className="global-audio-player-bar--list" />
          ) : null}
        </div>
        <div className="tickets-sidebar__body flex min-h-0 flex-auto flex-col overflow-hidden after:!hidden">
        {isSearchOpen && (
          <div className="motion-search-enter flex min-h-0 flex-1 basis-0 flex-col gap-1 pt-[calc(var(--tickets-sidebar-header-height,64px)+6px)]">
            <TicketSearchBox
              ref={searchBoxRef}
              initialQuery={searchResult?.query}
              initialScope={searchResult?.scope || "all"}
              onSearchStart={() => setSearchLoading(true)}
              onSearchResult={(data) => {
                setSearchLoading(false);
                setSearchLoadingMore(false);
                const payload = data || { sections: [], query: "", scope: "all", page: 1 };
                setSearchResult(payload);
                setSearchNoMore(
                  !searchResultsHasMore(
                    payload.sections,
                    payload.scope || "all",
                    payload.per_page || 10
                  )
                );
                saveSearchToStorage(payload.sections, payload.query, payload.scope, payload.page);
              }}
              onSearchClear={() => {
                setSearchLoading(false);
                setSearchLoadingMore(false);
                setSearchResult(null);
                setSearchNoMore(false);
                saveSearchToStorage([], "", "all", 1);
              }}
            />
            <div className={cn("tickets-sidebar__search-results scrollbar-auto-hide motion-content-enter", LIST_SCROLL)} ref={listRef}>
              {searchLoading && !searchResult ? (
                <div className="search-results__loading">
                  <GlassLoadIndicator label="در حال جستجو" />
                </div>
              ) : (
                <SearchResults
                  sections={searchResult?.sections ?? []}
                  searchQuery={searchResult?.query ?? ""}
                  activeScope={searchResult?.scope || "all"}
                  currentUserRemoteId={currentUserRemoteId}
                  currentTicketId={currentTicketId}
                  canLoadMore={!searchNoMore}
                  loadingMore={searchLoadingMore}
                  onLoadMore={async () => {
                    if (!searchResult?.query || searchLoadingMore || searchNoMore) return;
                    const nextPage = (searchResult?.page || 1) + 1;
                    try {
                      setSearchLoadingMore(true);
                      const params = new URLSearchParams();
                      params.set("q", searchResult.query);
                      params.set("hostname", window.location.hostname || "");
                      params.set("scope", searchResult.scope || "all");
                      params.set("page", String(nextPage));
                      const url = getApiUrl(`/tickets/search?${params.toString()}`);
                      const res = await fetch(url, {
                        method: "GET",
                        credentials: "include",
                        headers: { "Cache-Control": "no-cache" },
                      });
                      if (!res.ok) {
                        setSearchNoMore(true);
                        return;
                      }
                      const data = await res.json().catch(() => null);
                      const payload = data?.status === "OK" && data?.data ? data.data : null;
                      if (!payload || !Array.isArray(payload.sections)) {
                        setSearchNoMore(true);
                        return;
                      }
                      const newSections = payload.sections;
                      const mergedSections = (searchResult.sections || []).map((oldSection) => {
                        const incoming = newSections.find((s) => s.type === oldSection.type);
                        if (!incoming || !incoming.items?.length) return oldSection;
                        const existingItems = oldSection.items || [];
                        if (oldSection.type === "user" && (searchResult.scope === "users" || searchResult.scope === "all")) {
                          const mergeUserGroups = (existing, incoming) => {
                            const byUser = new Map();
                            const addGroup = (group) => {
                              const id = group?.user?.remote_id ?? group?.remote_id;
                              if (id == null) return;
                              if (!byUser.has(id)) {
                                byUser.set(id, group.user ? group : { user: group, tickets: group.tickets || [] });
                                return;
                              }
                              const prev = byUser.get(id);
                              const ticketIds = new Set((prev.tickets || []).map((t) => t.id));
                              (group.tickets || []).forEach((t) => {
                                if (t?.id != null && !ticketIds.has(t.id)) {
                                  prev.tickets = [...(prev.tickets || []), t];
                                  ticketIds.add(t.id);
                                }
                              });
                              prev.user = { ...prev.user, ...(group.user || group) };
                            };
                            (existing || []).forEach(addGroup);
                            (incoming || []).forEach(addGroup);
                            return Array.from(byUser.values()).map((g) => ({
                              ...g,
                              tickets: [...(g.tickets || [])].sort(
                                (a, b) => Number(b.updated_at || 0) - Number(a.updated_at || 0)
                              ),
                            }));
                          };
                          return {
                            ...oldSection,
                            items: mergeUserGroups(existingItems, incoming.items),
                          };
                        }
                        const existingIds = new Set(existingItems.map((it) => it.id).filter((id) => id != null));
                        const toAdd = incoming.items.filter((it) => it.id != null && !existingIds.has(it.id));
                        return { ...oldSection, items: [...existingItems, ...toAdd] };
                      });
                      const anyNew =
                        newSections.some((s) => Array.isArray(s.items) && s.items.length > 0);
                      setSearchResult({
                        ...searchResult,
                        sections: mergedSections,
                        page: nextPage,
                      });
                      saveSearchToStorage(mergedSections, searchResult.query, searchResult.scope, nextPage);
                      if (!anyNew) {
                        setSearchNoMore(true);
                      } else {
                        setSearchNoMore(
                          !searchResultsHasMore(
                            newSections,
                            searchResult.scope || "all",
                            payload.per_page || searchResult.per_page || 10
                          )
                        );
                      }
                    } catch {
                      setSearchNoMore(true);
                    } finally {
                      setSearchLoadingMore(false);
                    }
                  }}
                  onSelectTicket={(ticketId) => {
                    handleSelectTicket(ticketId);
                  }}
                  onOpenQuickChatUser={handleOpenQuickChatUser}
                  quickChatBusyUserId={quickChatBusyUserId}
                />
              )}
            </div>
          </div>
        )}
        {!isSearchOpen && ptr.showIndicator && (
          <div
            className="flex flex-none items-center justify-center overflow-hidden"
            style={{ height: ptr.pullDistance, transition: ptr.isDragging ? "none" : "height 0.22s ease" }}
            aria-hidden
          >
            {ptrBusy ? (
              <Loading />
            ) : (
              <span
                className="size-[22px] rounded-full border-[2.2px] border-primary border-t-transparent"
                style={{ transform: `rotate(${Math.round(ptr.progress * 300)}deg)`, opacity: 0.35 + ptr.progress * 0.65 }}
              />
            )}
          </div>
        )}
        {!isSearchOpen && (
          <ChatsList
            tickets={displayTickets}
            loading={loading && tickets.length === 0}
            loadingMore={loadingMore}
            error={error}
            currentTicketId={currentTicketId}
            onSelectTicket={handleSelectTicket}
            onRetry={handleRefresh}
            listRef={listRef}
            onScroll={handleListScroll}
            sentinelRef={sentinelRef}
            className={cn(
              "tickets-sidebar__list scrollbar-auto-hide",
              LIST_SCROLL,
              "pt-[calc(var(--tickets-sidebar-header-height,64px)+4px)]",
              isListLayout && "bg-transparent"
            )}
            canParticipate={canParticipate}
            currentUserRemoteId={currentUserRemoteId}
            onPinToggle={archiveView ? null : handlePinToggle}
            pinningTicketId={pinningTicketId}
            onArchiveToggle={betaArchiveEnabled ? handleArchiveToggle : null}
            onArchiveBulk={betaArchiveEnabled ? handleArchiveBulk : null}
            archiveView={archiveView}
            topContent={listTopContent}
          />
        )}
        </div>
      </aside>
      <QuickChatRecentChoiceModal
        isOpen={!!quickChatChoice}
        user={quickChatChoice?.user}
        recentTicket={quickChatChoice?.recentTicket}
        creating={quickChatCreating}
        onClose={() => {
          if (!quickChatCreating) setQuickChatChoice(null);
        }}
        onContinue={handleContinueRecentChat}
        onCreateNew={() => {
          const remoteId = quickChatChoice?.user?.remote_id;
          if (remoteId != null) handleQuickChatCreateAndOpen(remoteId);
        }}
      />
    </>
  );
}
