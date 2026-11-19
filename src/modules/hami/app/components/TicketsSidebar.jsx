/**
 * TicketsSidebar – سایدبار سمت چپ با لیست گفت‌وگوها (مثل TicketList فرانت قدیمی)
 * درخواست به tickets list API می‌زند؛ با کلیک روی هر تیکت، آن تیکت در صفحه نمایش داده می‌شود.
 */

import Loading from "@/common/components/atom/loading";
import { Bell } from "lucide-react";
import NotificationBell from "@/common/components/layouts/notificationBell";
import { useState, useEffect, useLayoutEffect, useCallback, useRef, useMemo } from "react";
import { countUnreadChats, keepLoadedPages, unreadMessagesComplete, unreadTabComplete } from "../utils/unreadTab";
import { pageFrontier, withinFrontier } from "../utils/listFrontier";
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
import TicketSearchBox from "./TicketSearchBox";
import { lazyPart } from "../utils/lazyPart";
import QuickChatRecentChoiceModal from "./QuickChatRecentChoiceModal";
import StoriesStrip from "./StoriesStrip";
import ShareTargetBanner from "./ShareTargetBanner";
import { useTicketsListRealtime } from "../hooks/useTicketsListRealtime";
import { isSupportMode, scopedKey } from "../support/mode";
import { canUse } from "../support/capabilities";
import { normalizeSupportTicket } from "../support/normalizeTicket";
import { useSupportPolling } from "../support/useSupportPolling";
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
import { findTopVisibleTicketRow, readTicketsListAnchor, saveTicketsListAnchor } from "../utils/ticketsListScrollMemory";
import { isBrowserOffline } from "../utils/offline";
import PillTabs from "./PillTabs";
import SupportPhoneCard from "../support/SupportPhoneCard";
import SupportFilterSheet from "../support/SupportFilterSheet";
import { applySupportFilters, countSupportFilters, EMPTY_SUPPORT_FILTERS } from "../support/supportFilters";
import ConnectionStatusLine, { useConnectionLine } from "./ConnectionStatusLine";
import GlobalAudioPlayerBar from "./GlobalAudioPlayerBar";
import { betaDockPlayerEnabled } from "../utils/betaDockPlayer";
import { showErrorToast, showSnackbar } from "../utils/notifications";
import cn from "@/common/utils/classNames";
import { betaArchiveEnabled } from "../utils/betaArchive";
import { usePullToRefresh } from "../hooks/usePullToRefresh";
import SearchIcon from "@/common/components/icons/search";
import CloseIcon from "@/common/components/icons/close";
import BackIcon from "@/common/components/icons/back";
import ChatIcon from "@/common/components/icons/chat";
import ArchiveIcon from "../icons/ArchiveIcon";
import { toUserMessage } from "../utils/userMessage";

const SearchResults = lazyPart(() => import("./SearchResults"));


// ── Tailwind building blocks ────────────────────────────────────────────────
// Site look: flat surfaces, plain 40px round icon buttons (like the app bar actions). No glass / blur / gradients.
const ICON_BTN =
  "flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 text-slate-700 transition-colors duration-150 enabled:active:bg-black/[0.06] disabled:cursor-not-allowed disabled:opacity-60";
const ARCHIVE_ROW =
  // the same size and padding as a chat row (avatar 52px), so the archive row does not look smaller than the chats under it
  "flex min-h-[70px] w-full cursor-pointer items-center gap-[var(--chat-list-item-gap,10px)] border-0 border-b border-solid border-slate-100 bg-white px-[var(--chat-list-item-pad-x,11px)] py-[var(--chat-list-item-pad-y,11px)] text-start font-[inherit] text-[15px] text-slate-900 active:bg-slate-50";
// Block (not flex column): flex + overflow scroll lets rows shrink/skip paint on Chrome mobile with content-visibility.
// The end padding clears the floating bottom nav (--hami-bottom-inset, set by the /_/chats page).
const LIST_SCROLL =
  "block min-h-0 flex-1 basis-0 overflow-y-auto overflow-x-hidden [-webkit-overflow-scrolling:touch] pb-[calc(16px+var(--hami-bottom-inset,0px))]";

const PER_PAGE = 50;
const SCROLL_LOAD_THRESHOLD = 120;
const PROFILE_PROMPT_DISMISSED_KEY = "hami_profile_prompt_dismissed_until";
const PROFILE_PROMPT_DISMISS_MS = 7 * 24 * 60 * 60 * 1000; // 1 week
// const SMART_INTAKE_PROMPT_DISMISSED_KEY = "hami_smart_intake_prompt_dismissed_until";
// const SMART_INTAKE_PROMPT_DISMISS_MS = 7 * 24 * 60 * 60 * 1000; // 1 week

const toPersianDigitsSafe = (n) => String(n ?? "").replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[d]);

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

/** support: the bell with its «پشتیبانی» category, drawn like the header's other round icon buttons */
function SupportBell() {
  return (
    <NotificationBell
      icon={<Bell size={24} strokeWidth={1.8} aria-hidden />}
      className="relative -me-1.5 flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-slate-700 active:bg-slate-100 [&>span]:!end-1 [&>span]:!right-auto [&>span]:!top-1"
    />
  );
}

function SidebarSearchRefreshIsland({ onOpenSearch }) {
  if (!canUse("search")) return <SupportBell />;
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
    const v = JSON.parse(localStorage.getItem(scopedKey(ARCHIVED_COUNTS_KEY)) || "null");
    return { count: Number(v?.count) || 0, unread: Number(v?.unread) || 0 };
  } catch {
    return { count: 0, unread: 0 };
  }
}
function writeArchivedCounts(count, unread) {
  try {
    localStorage.setItem(scopedKey(ARCHIVED_COUNTS_KEY), JSON.stringify({ count, unread }));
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

// the row's last answer on the device (latest + unread only), so it is in the list's first frame
const SAVED_ANNOUNCEMENTS_KEY = "hami_announcements_row";
function readSavedAnnouncements() {
  if (!canUse("announcements")) return [];
  try {
    const saved = JSON.parse(localStorage.getItem(SAVED_ANNOUNCEMENTS_KEY) || "null");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}
function saveAnnouncements(list) {
  if (!canUse("announcements")) return; // never overwrite Hami's saved row with support's empty one
  try {
    const kept = list
      .filter((a, i) => i === 0 || a.seen_by_viewer === false)
      .map(({ id, title, published_at, seen_by_viewer }) => ({ id, title, published_at, seen_by_viewer }));
    localStorage.setItem(SAVED_ANNOUNCEMENTS_KEY, JSON.stringify(kept));
  } catch {
    // storage full: the row just comes with the first answer
  }
}

/**
 * Page 1 arrived while more pages are on screen: its rows replace their old copies and what is
 * below them stays. A row newer than page 1's last one that page 1 lacks is gone from the list.
 */
function mergeFirstPage(loaded, firstPage, sort) {
  const ids = new Set(firstPage.map((t) => t.id));
  const time = (t) => new Date(t.updated_at || 0).getTime();
  const oldest = time(firstPage[firstPage.length - 1]);
  return sort([...firstPage, ...loaded.filter((t) => !ids.has(t.id) && time(t) < oldest)]);
}


// the list is paged: the server's count, moved by what changed here since it was read
function formatUnreadBadge(tickets, announcementUnread = 0, server = null) {
  const loaded = countUnreadChats(tickets);
  const chats = server ? Math.max(loaded, server.total + loaded - server.loaded) : loaded;
  const count = chats + (announcementUnread > 0 ? 1 : 0);
  if (!count) return null;
  return count > 99 ? "۹۹+" : count.toLocaleString("fa-IR");
}

export default function TicketsSidebar({
  isOpen,
  onClose,
  currentTicketId,
  mode = "overlay", // "overlay" | "fullpage" | "pane"
  onHasAssigneeTicketChange,
  onServerListLoaded,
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
  const restoredListScrollRef = useRef(false);
  const [tickets, setTickets] = useState([]);
  const ticketsRef = useRef(tickets);
  ticketsRef.current = tickets;
  const serverListShownRef = useRef(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  // how far back in time the loaded pages reach (null = the whole list is here, or not known yet)
  const [listFrontier, setListFrontier] = useState(null);
  // starts true: the first frame is the skeleton, never «گفت‌وگویی یافت نشد» before the first answer
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  // a page after the first failed: paging stops here until the retry row is tapped
  const [loadMoreFailed, setLoadMoreFailed] = useState(false);
  const loadMoreFailedRef = useRef(false);
  const markLoadMoreFailed = useCallback((failed) => {
    loadMoreFailedRef.current = failed;
    setLoadMoreFailed(failed);
  }, []);
  const [error, setError] = useState(null);
  const [canParticipate, setCanParticipate] = useState(false);
  const [pinningTicketId, setPinningTicketId] = useState(null);
  // بایگانی (beta): archiveView یعنی پوشه‌ی «بایگانی‌شده‌ها» باز است
  // reloading «?archive=1» is the archive from the first frame, never the main list under its title
  const [archiveView, setArchiveView] = useState(
    () =>
      betaArchiveEnabled &&
      mode === "fullpage" &&
      location.pathname === "/chats" &&
      new URLSearchParams(location.search).get("archive") === "1"
  );
  // تعداد بایگانی‌ها کنار کش فهرست می‌ماند تا ردیف «بایگانی‌شده‌ها» با همان فریم اول بیاید و بعد فهرست را هل ندهد
  const [archivedCount, setArchivedCount] = useState(() => readArchivedCounts().count);
  const [archivedUnreadCount, setArchivedUnreadCount] = useState(() => readArchivedCounts().unread);
  const [serverUnreadChats, setServerUnreadChats] = useState(null);
  useEffect(() => {
    writeArchivedCounts(archivedCount, archivedUnreadCount);
  }, [archivedCount, archivedUnreadCount]);
  const archiveViewRef = useRef(archiveView);
  archiveViewRef.current = archiveView;
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchResult, setSearchResult] = useState(null);
  const [searchNoMore, setSearchNoMore] = useState(false);
  const [searchLoadingMore, setSearchLoadingMore] = useState(false);
  const [searchLoadMoreFailed, setSearchLoadMoreFailed] = useState(false);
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
  // فهرست تازه (beta): دکمه‌ی خوانده‌نشده، روی گفت‌وگوهای بارگذاری‌شده
  // support: the list's filters (keyword / status / period), kept for this page load only
  const [supportFilters, setSupportFilters] = useState(EMPTY_SUPPORT_FILTERS);
  const supportFiltersRef = useRef(supportFilters);
  supportFiltersRef.current = supportFilters;
  const supportFiltered = isSupportMode() && countSupportFilters(supportFilters) > 0;
  const onServerListLoadedRef = useRef(onServerListLoaded);
  onServerListLoadedRef.current = onServerListLoaded;
  const [betaListFilter, setBetaListFilter] = useState("all");
  // Telegram: a chat opened from the unread tab stays there until the tab is left
  const [readInUnreadTab, setReadInUnreadTab] = useState(() => new Set());
  const switchListFilter = useCallback((next) => {
    setBetaListFilter(next);
    // tapping the tab that is already on must not rebuild the list (a new Set did, ~5 s with thousands of chats)
    setReadInUnreadTab((prev) => (prev.size ? new Set() : prev));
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

  // اطلاع‌رسانی پذیرش۲۴: مثل یک گفت‌وگوی واقعی داخل همین لیست می‌نشیند و بر اساس زمانِ
  // آخرین خبر مرتب می‌شود (نه سنجاق‌شده‌ی ثابت) — با پیام تازه در گفت‌وگوی دیگر پایین می‌رود.
  const [announcementList, setAnnouncementList] = useState(readSavedAnnouncements);
  const refreshAnnouncements = useCallback(() => {
    if (!canUse("announcements")) return; // support has no announcements
    fetchAnnouncements().then(setAnnouncementList).catch(() => {});
  }, []);
  useEffect(() => {
    saveAnnouncements(announcementList);
  }, [announcementList]);

  useEffect(() => {
    refreshAnnouncements();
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
      unsubscribe();
      window.removeEventListener(ANNOUNCEMENTS_READ_EVENT, onRead);
    };
  }, [refreshAnnouncements]);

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

  // The unread tab filters the loaded pages. With few or no unread chats near the top it used to page through the
  // whole history (every next page, «loading» all along — minutes for a doctor with years of chats on a slow line).
  // The server says how many unread chats there are: once that many are loaded, there is nothing more to look for.
  // The list never says it has reached the end (totalPages is always page + 1), and it does not send that count,
  // so the unread tab asks the server how many unread messages there are when it opens; once the loaded
  // pages hold them all it stops, and stays stopped for this visit of the tab even as chats get read.
  const unreadTabOn = betaListFilter !== "all" && !archiveView;
  const [serverUnreadMessages, setServerUnreadMessages] = useState(undefined);
  const [unreadTabDone, setUnreadTabDone] = useState(false);
  useEffect(() => {
    setUnreadTabDone(false);
    setServerUnreadMessages(undefined);
    if (!unreadTabOn) return undefined;
    let gone = false;
    fetch(getApiUrl("/tickets/unread-count"), { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const total = Number(d?.total);
        if (!gone) setServerUnreadMessages(Number.isFinite(total) && total >= 0 ? total : null);
      })
      .catch(() => {
        if (!gone) setServerUnreadMessages(null);
      });
    return () => {
      gone = true;
    };
  }, [unreadTabOn]);
  const unreadMessagesLoaded = unreadMessagesComplete(betaListFilter, archiveView, serverUnreadMessages, tickets);
  useEffect(() => {
    if (unreadMessagesLoaded) setUnreadTabDone(true);
  }, [unreadMessagesLoaded]);
  const unreadAllLoaded =
    unreadTabComplete(betaListFilter, archiveView, serverUnreadChats, tickets) ||
    (unreadTabOn && (serverUnreadMessages === undefined || unreadMessagesLoaded || unreadTabDone));
  const unreadAllLoadedRef = useRef(false);
  unreadAllLoadedRef.current = unreadAllLoaded;

  const displayTickets = useMemo(() => {
    const base =
      betaListFilter !== "all"
        ? tickets.filter((t) => Number(t.unread_count) > 0 || t.marked_unread === true || readInUnreadTab.has(t.id))
        : tickets;
    // «همه» while older pages are still to come: a row older than the loaded pages reach waits for the page
    // that gets to its date, instead of sitting at the bottom and sinking with every page (see listFrontier)
    const inReach = (list) => (betaListFilter === "all" ? withinFrontier(list, listFrontier) : list);
    // while the list itself loads, the skeleton shows instead of this lone row
    if (archiveView || !announcementTicket || (loading && tickets.length === 0)) return inReach(base);
    if (betaListFilter !== "all" && announcementUnread === 0) return base;
    return inReach(sortTickets([...base, announcementTicket]));
  }, [tickets, betaListFilter, archiveView, announcementTicket, announcementUnread, sortTickets, loading, readInUnreadTab, listFrontier]);

  // هر فهرست حافظه‌ی خودش را دارد؛ جابه‌جایی بین اصلی و بایگانی فوری است
  const saveList = useCallback((list, more, pageNum) => {
    if (archiveViewRef.current) void saveTicketsArchiveCache(list, more, pageNum);
    else saveTicketsToStorage(list, more, pageNum);
  }, []);

  // برگشتن از یک گفتگو به لیست، مثل تلگرام: همان‌جایی که بودیم، نه بالای لیست.
  // لنگر همان تیکتی است که بالای دید بود، نه یک عدد خامِ اسکرول — چون ردیف‌های
  // بالای لیست (مثلاً خبرِ اطلاع‌رسانی) ممکن است با تأخیر لود شوند و جا را عوض کنند.
  // لیست اول از کش محلی رنده می‌شود و چند لحظه بعد با پاسخ تازه‌ی سرور دوباره مرتب
  // می‌شود؛ پس تا ۲ ثانیه‌ی اول با هر تغییر لیست دوباره لنگر را اعمال می‌کنیم.
  const restoreDeadlineRef = useRef(0);
  useEffect(() => {
    if (isSearchOpen || restoredListScrollRef.current) return undefined;
    const anchor = readTicketsListAnchor();
    if (!anchor) {
      restoredListScrollRef.current = true;
      return undefined;
    }
    if (!restoreDeadlineRef.current) restoreDeadlineRef.current = Date.now() + 2000;
    let cancelled = false;
    let timeoutId = null;
    const tryRestore = () => {
      if (cancelled) return;
      const el = listRef.current;
      const row = el?.querySelector(`[data-ticket-row-id="${anchor.ticketId}"]`);
      if (el && row) {
        const listTop = el.getBoundingClientRect().top;
        el.scrollTop += row.getBoundingClientRect().top - listTop - anchor.offset;
      }
      if (Date.now() > restoreDeadlineRef.current) {
        restoredListScrollRef.current = true;
        return;
      }
      timeoutId = setTimeout(tryRestore, 120);
    };
    tryRestore();
    return () => {
      cancelled = true;
      if (timeoutId) clearTimeout(timeoutId);
    };
  }, [isSearchOpen, displayTickets]);

  const persistTickets = useCallback((nextTickets) => {
    saveList(nextTickets, hasMoreRef.current, pageRef.current);
  }, [saveList]);

  // یک گفت‌وگوی کاملاً تازه (مثلاً از یک نوبت تازه‌گرفته‌شده) در فهرست محلی نیست؛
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
    // a first page that failed never takes away the rows already on screen
    const showFallback = (message) => {
      if (ticketsRef.current.length) return;
      const fallback = loadFallback();
      if (fallback?.tickets?.length) {
        setTickets(sortTicketsRef.current(applyLocalReadToTickets(fallback.tickets)));
        setError(null);
      } else {
        setError(message);
        setTickets([]);
      }
    };

    if (isBrowserOffline()) {
      if (isFirstPage) {
        const fallback = ticketsRef.current.length
          ? null
          : loadFallback() ??
            (archiveViewRef.current ? null : await loadTicketsSidebarCache({ allowStale: true }));
        if (fallback?.tickets?.length) {
          setTickets(sortTicketsRef.current(applyLocalReadToTickets(fallback.tickets)));
          setHasMore(fallback.hasMore);
          setPage(fallback.currentPage);
          pageRef.current = fallback.currentPage;
          hasMoreRef.current = fallback.hasMore;
          setError(null);
        } else if (!ticketsRef.current.length) {
          setError("اتصال اینترنت برقرار نیست و فهرست گفت‌وگوها روی دستگاه ذخیره نشده است.");
        }
        setLoading(false);
        loadingNextRef.current = false;
      } else {
        markLoadMoreFailed(true);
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
      const filtered = isSupportMode() && countSupportFilters(supportFiltersRef.current) > 0;
      if (filtered) applySupportFilters(params, supportFiltersRef.current);
      const url = getApiUrl(`/tickets?${params.toString()}`);
      const res = await fetch(url, {
        method: "GET",
        credentials: "include",
        headers: { "Cache-Control": "no-cache" },
      });
      const text = await res.text();
      if (switchedAway()) return;
      if (!res.ok) {
        if (isFirstPage) showFallback("بارگذاری گفت‌وگوها ناموفق بود.");
        else markLoadMoreFailed(true);
        return;
      }
      if (!text || !text.trim()) {
        if (isFirstPage) setTickets([]);
        setHasMore(false);
        hasMoreRef.current = false;
        setListFrontier(null);
        return;
      }
      const data = JSON.parse(text);
      const list = data.status === "OK" && Array.isArray(data.data) ? data.data.map(normalizeSupportTicket) : [];
      const totalPages = data.totalPages ?? (list.length >= PER_PAGE ? 999 : 1);
      const more = pageNum < totalPages;
      // return, reconnect, unknown chat while scrolled deep: the pages already loaded stay — only pages this
      // visit fetched. Pages restored from the device's saved list are replaced, as hami-front does: kept, their
      // old rows (stale unread counts on months-old closed chats) outlived every refresh and filled the unread tab.
      const keepPages = keepLoadedPages({ isFirstPage, more, page: pageRef.current, restoredFromDevice: cachedTicketsShownRef.current });
      if (!keepPages) {
        setHasMore(more);
        hasMoreRef.current = more;
        markLoadMoreFailed(false);
        // a fresh page 1 starts the frontier over; every next page can only reach further back
        const reach = pageFrontier(list);
        setListFrontier((prev) => (!more ? null : isFirstPage || prev == null || reach == null ? reach : Math.min(prev, reach)));
      }
      const sortedList = sortTicketsRef.current(applyLocalReadToTickets(list));
      const firstPageList = keepPages
        ? mergeFirstPage(ticketsRef.current, sortedList, sortTicketsRef.current)
        : sortedList;
      if (isFirstPage && !inArchive && data.unread_chats_count !== undefined) {
        setServerUnreadChats({ total: Number(data.unread_chats_count) || 0, loaded: countUnreadChats(firstPageList) });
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
        setTickets(firstPageList);
        if (!inArchive && !filtered) onServerListLoadedRef.current?.(firstPageList);
        // a filtered page is not the list: the phone keeps the unfiltered one for the next visit
        if (!filtered) saveList(firstPageList, hasMoreRef.current, keepPages ? pageRef.current : 1);
        cachedTicketsShownRef.current = false;
        serverListShownRef.current = true;
      } else {
        const have = new Set(ticketsRef.current.map((t) => t.id));
        const toAdd = sortedList.filter((t) => t.id != null && !have.has(t.id));
        const merged = sortTicketsRef.current([...ticketsRef.current, ...toAdd]);
        setTickets(merged);
        // on the device too, or coming back from a chat starts again from page 1
        if (!filtered) saveList(merged, more, pageNum);
        // the badge adds the server's total to what is loaded beyond `loaded`: appended rows are part of it
        if (!inArchive) setServerUnreadChats((s) => (s ? { ...s, loaded: s.loaded + countUnreadChats(toAdd) } : s));
      }
      if (!keepPages) {
        setPage(pageNum);
        pageRef.current = pageNum;
      }
    } catch (err) {
      console.error("TicketsSidebar fetch error:", err);
      if (!switchedAway()) {
        if (isFirstPage) showFallback("خطا در دریافت گفت‌وگوها.");
        else markLoadMoreFailed(true);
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
  }, [markLoadMoreFailed]);

  fetchTicketsRef.current = fetchTickets;
  // Support has no WebSocket: the list asks for its first page every so often
  useSupportPolling(() => fetchTicketsRef.current?.(1), 20000, isOpen && isSupportMode());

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
      } else {
        showErrorToast(toUserMessage(data?.message, wasPinned ? "لغو سنجاق انجام نشد." : "سنجاق کردن انجام نشد."));
      }
    } catch (err) {
      console.error("Pin toggle error:", err);
      showErrorToast(wasPinned ? "لغو سنجاق انجام نشد." : "سنجاق کردن انجام نشد.");
    } finally {
      setPinningTicketId(null);
    }
  }, [pinningTicketId, fetchTickets, sortTickets]);

  // بایگانیِ چند گفت‌وگو با هم: فوراً از فهرست می‌روند، درخواست‌ها هم‌زمان و در پس‌زمینه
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

    // برگرداندنِ گفت‌وگوها سرِ جای قبلی‌شان در فهرست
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
        const failedCount = failed.length.toLocaleString("fa-IR");
        if (toArchive) {
          showErrorToast(failed.length === items.length ? "بایگانی انجام نشد." : `${failedCount} گفت‌وگو بایگانی نشد.`);
        } else {
          showErrorToast(
            failed.length === items.length ? "برگرداندن از بایگانی انجام نشد." : `${failedCount} گفت‌وگو از بایگانی برنگشت.`
          );
        }
      }
    });

    const n = items.length.toLocaleString("fa-IR");
    const text = toArchive
      ? items.length > 1 ? `${n} گفت‌وگو بایگانی شد` : "بایگانی شد"
      : items.length > 1 ? `${n} گفت‌وگو از بایگانی بیرون آمد` : "از بایگانی بیرون آمد";
    showSnackbar(text, {
      duration: 4000,
      action: {
        label: "برگرداندن",
        onClick: () => {
          undone = true;
          restore(items);
          items.forEach((x) => send(x, !toArchive));
        },
      },
    });
  }, []);

  // one chat from the menu: the same instant move and undo as many
  const handleArchiveToggle = useCallback((ticket) => handleArchiveBulk([ticket]), [handleArchiveBulk]);

  const openArchiveView = useCallback((open) => {
    archiveViewRef.current = open;
    setArchiveView(open);
    markLoadMoreFailed(false);
    const cached = open ? loadTicketsArchiveCache() : loadTicketsSidebarCacheFromStorage({ allowStale: true });
    const shown = cached?.tickets?.length ? cached : null;
    const nextTickets = shown ? sortTicketsRef.current(applyLocalReadToTickets(shown.tickets)) : [];
    ticketsRef.current = nextTickets;
    setTickets(nextTickets);
    setHasMore(shown ? shown.hasMore : true);
    hasMoreRef.current = shown ? shown.hasMore : true;
    setPage(shown ? shown.currentPage : 1);
    pageRef.current = shown ? shown.currentPage : 1;
    setLoading(true); // with nothing kept yet, the skeleton until the list arrives; never «گفت‌وگویی یافت نشد»
    cachedTicketsShownRef.current = !!shown;
    fetchTickets(1);
  }, [fetchTickets, markLoadMoreFailed]);
  // در موبایل بایگانی آدرس خودش را دارد (/chats?archive=1)، پس برگشت از گفت‌وگو دوباره به همان‌جا می‌رسد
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
    const handler = (e) => {
      cachedTicketsShownRef.current = false;
      // a deleted chat deep in the list is not in page 1: it leaves here, not with the merge
      const removedId = e?.detail?.removedId;
      if (removedId != null) setTickets((prev) => prev.filter((t) => t.id !== removedId));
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
      if (Date.now() - lastRefresh < 5000) return;
      lastRefresh = Date.now();
      fetchTickets(1);
      refreshAnnouncements();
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
  }, [isOpen, fetchTickets, refreshAnnouncements]);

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

    const syncCached = archiveViewRef.current
      ? loadTicketsArchiveCache()
      : loadTicketsSidebarCacheFromStorage() ?? loadTicketsSidebarCacheFromStorage({ allowStale: true });
    applyCached(syncCached);

    void loadTicketsSidebarCache({ allowStale: true }).then((cached) => {
      // a late read is the main list: never over the archive or a newer answer from the server
      if (cancelled || archiveViewRef.current || serverListShownRef.current || !cached?.tickets?.length) return;
      if (!syncCached?.tickets?.length) {
        applyCached(cached);
      }
    });

    setLoadingMore(false);
    loadingNextRef.current = false;
    hasMoreRef.current = syncCached?.hasMore ?? true;
    // offline it answers from the device, or with the offline state when nothing is saved
    fetchTickets(1);
    return () => {
      cancelled = true;
    };
  }, [isOpen, fetchTickets, sortTickets]);

  // the top row is remembered once the scroll settles (and again when a chat is opened): finding it walks and
  // measures every row and writes sessionStorage, which on every scroll event made long lists stutter on phones
  const anchorTimerRef = useRef(null);
  useEffect(() => () => clearTimeout(anchorTimerRef.current), []);
  const handleListScroll = useCallback(() => {
    const el = listRef.current;
    if (!el) return;
    clearTimeout(anchorTimerRef.current);
    anchorTimerRef.current = setTimeout(() => {
      const anchor = listRef.current ? findTopVisibleTicketRow(listRef.current) : null;
      if (anchor) saveTicketsListAnchor(anchor.ticketId, anchor.offset);
    }, 150);
    if (loading) return;
    if (!hasMore || loadingNextRef.current || loadMoreFailedRef.current || unreadAllLoadedRef.current) return;
    // ChatsList still has loaded rows to draw: no next page yet
    if (el.hasAttribute("data-rows-pending")) return;
    const { scrollTop, scrollHeight, clientHeight } = el;
    const nearBottom = scrollHeight - clientHeight <= scrollTop + SCROLL_LOAD_THRESHOLD;
    if (nearBottom) {
      fetchTickets(pageRef.current + 1);
    }
  }, [hasMore, loading, fetchTickets]);

  useEffect(() => {
    if (!isOpen || !hasMore || loading || loadMoreFailed || loadingNextRef.current || unreadAllLoaded) return;
    let observer = null;
    const id = setTimeout(() => {
      const listEl = listRef.current;
      const sentinelEl = sentinelRef.current;
      if (!listEl || !sentinelEl) return;
      observer = new IntersectionObserver(
        (entries) => {
          const [e] = entries;
          if (!e?.isIntersecting) return;
          if (!hasMoreRef.current || loadingNextRef.current || loadMoreFailedRef.current) return;
          if (unreadAllLoadedRef.current) return;
          if (listEl.hasAttribute("data-rows-pending")) return;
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
  }, [isOpen, hasMore, loading, loadingMore, loadMoreFailed, tickets.length, fetchTickets, unreadAllLoaded]);

  const retryNextPage = useCallback(() => {
    markLoadMoreFailed(false);
    fetchTickets(pageRef.current + 1);
  }, [fetchTickets, markLoadMoreFailed]);

  const handleSelectTicket = (ticketId) => {
    const anchor = listRef.current ? findTopVisibleTicketRow(listRef.current) : null;
    if (anchor) saveTicketsListAnchor(anchor.ticketId, anchor.offset);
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
    refreshAnnouncements();
    window.dispatchEvent(new CustomEvent("storyListRefresh", { detail: { force: true } }));
  }, [fetchTickets, refreshAnnouncements]);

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
    flushSync(() => setIsSearchOpen(true));
    searchBoxRef.current?.focus();
  }, []);

  // search opens clean every time, like Telegram
  const closeSearchInternal = useCallback(() => {
    setIsSearchOpen(false);
    setSearchLoading(false);
    setSearchLoadingMore(false);
    setSearchLoadMoreFailed(false);
    setSearchResult(null);
    setSearchNoMore(false);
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

  // «پروفایل خود را تکمیل کنید» دیگر بالای لیست گفت‌وگوها نشان داده نمی‌شود (مالک، ۱۲ آبان)
  const showProfileBanner = false;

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
      <div className="tickets-sidebar__list-top flex shrink-0 flex-col [.hami-selecting_&]:pointer-events-none">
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
              className="relative flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 text-slate-400 before:absolute before:-inset-0.5 active:bg-black/[0.06]"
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
            <span className="flex size-[52px] flex-none items-center justify-center rounded-full bg-slate-100 text-slate-500" aria-hidden>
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
        aria-label="لیست گفت‌وگوها"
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
            // invisible, not hidden: it keeps its height, so the list's top padding and the rows stay put
            className="tickets-sidebar__header-island pointer-events-auto box-border min-w-0 max-w-full overflow-visible [.hami-selecting_&]:invisible"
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
                <h2 className="m-0 min-w-0 flex-1 text-start text-base font-medium text-slate-900">
                  {connectionLine ? <ConnectionStatusLine line={connectionLine} /> : "بایگانی‌شده‌ها"}
                </h2>
              </>
            ) : isListLayout ? (
              <div className="flex w-full min-w-0 flex-col">
                {/* title on the start side, the search button on the end side, the folder chips under them */}
                <div className="flex h-14 items-center justify-between gap-2">
                  <h2 className={cn("tickets-sidebar__beta-title m-0 min-w-0 truncate text-start text-[20px] font-semibold text-slate-900", connectionLine && "!overflow-visible")}>
                    {connectionLine ? (
                      <ConnectionStatusLine line={connectionLine} />
                    ) : (
                      isSupportMode() ? "پشتیبانی" : "گفت‌وگوها"
                    )}
                  </h2>
                  {canUse("search") ? (
                  <button
                    type="button"
                    onClick={handleOpenSearch}
                    className="-me-1.5 flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-slate-700 active:bg-slate-100"
                    aria-label="جستجو"
                    title="جستجو"
                  >
                    <SearchIcon className="h-6 w-6" />
                  </button>
                  ) : (
                  // support has no search: its filters and notifications (with the site's) take the place
                  <div className="-me-1.5 flex items-center">
                    <SupportFilterSheet
                      value={supportFilters}
                      onChange={(next) => {
                        supportFiltersRef.current = next;
                        setSupportFilters(next);
                        handleRefresh();
                      }}
                    />
                    <SupportBell />
                  </div>
                  )}
                </div>
                {isSupportMode() && <SupportPhoneCard />}
                {/* support: one list, no «همه / خوانده‌نشده» filter */}
                {!isSupportMode() && (
                <PillTabs
                  className="mb-2 mt-0.5"
                  label="فیلتر گفت‌وگوها"
                  value={betaListFilter === "unread" ? "unread" : "all"}
                  onChange={switchListFilter}
                  items={[
                    { id: "all", label: "همه" },
                    { id: "unread", label: "خوانده‌نشده", badge: formatUnreadBadge(tickets, announcementUnread, serverUnreadChats) },
                  ]}
                />
                )}
              </div>
            ) : (
              <>
                <div className="flex min-w-0 flex-1 items-center gap-2.5 [&>div]:min-w-0 [&>div]:overflow-hidden">
                  <div>
                    <h2 className="m-0 min-w-0 truncate text-xl font-bold leading-[1.3] text-slate-900">پیام‌ها</h2>
                    <span className="block text-xs text-slate-500">لیست گفت‌وگوهای شما</span>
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
              onSearchStart={() => {
                setSearchLoading(true);
                setSearchLoadMoreFailed(false);
              }}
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
              }}
              onSearchClear={() => {
                setSearchLoading(false);
                setSearchLoadingMore(false);
                setSearchLoadMoreFailed(false);
                setSearchResult(null);
                setSearchNoMore(false);
              }}
            />
            <div className={cn("tickets-sidebar__search-results scrollbar-auto-hide motion-content-enter", LIST_SCROLL)} ref={listRef}>
              {searchLoading && (!searchResult || searchResult.error) ? (
                <div className="flex justify-center pt-16">
                  <Loading title="در حال جستجو" />
                </div>
              ) : (
                <SearchResults
                  sections={searchResult?.sections ?? []}
                  searchQuery={searchResult?.query ?? ""}
                  activeScope={searchResult?.scope || "all"}
                  currentUserRemoteId={currentUserRemoteId}
                  currentTicketId={currentTicketId}
                  error={!!searchResult?.error}
                  onRetry={() => searchBoxRef.current?.retry()}
                  canLoadMore={!searchNoMore}
                  loadingMore={searchLoadingMore}
                  loadMoreFailed={searchLoadMoreFailed}
                  onLoadMore={async () => {
                    if (!searchResult?.query || searchLoadingMore || searchNoMore) return;
                    const nextPage = (searchResult?.page || 1) + 1;
                    try {
                      setSearchLoadingMore(true);
                      setSearchLoadMoreFailed(false);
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
                        setSearchLoadMoreFailed(true);
                        return;
                      }
                      const data = await res.json().catch(() => null);
                      const payload = data?.status === "OK" && data?.data ? data.data : null;
                      if (!payload || !Array.isArray(payload.sections)) {
                        setSearchLoadMoreFailed(true);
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
                      setSearchLoadMoreFailed(true);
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
            // the gap this opens is under the absolute header, so its loader is drawn that much lower
            className="relative top-[var(--tickets-sidebar-header-height,64px)] z-10 flex flex-none items-center justify-center overflow-hidden"
            style={{ height: ptr.pullDistance, transition: ptr.isDragging ? "none" : "height 0.22s ease" }}
            aria-hidden
          >
            <span className="inline-flex" style={{ opacity: ptrBusy ? 1 : 0.35 + ptr.progress * 0.65 }}>
              <Loading />
            </span>
          </div>
        )}
        {!isSearchOpen && (
          <ChatsList
            tickets={displayTickets}
            loading={loading && tickets.length === 0}
            loadingMore={loadingMore}
            loadMoreError={loadMoreFailed}
            onRetryMore={retryNextPage}
            // the unread tab filters what is loaded: with nothing to show yet, the next pages decide
            emptyText={
              archiveView
                ? "گفت‌وگوی بایگانی‌شده‌ای ندارید."
                : supportFiltered
                  ? "با فیلترهای انتخاب شده، گفتگویی وجود ندارد."
                  : betaListFilter !== "all"
                  ? "خوانده‌نشده‌ای ندارید."
                  : undefined
            }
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
            rowsResetKey={`${betaListFilter}|${archiveView ? "archive" : "main"}`}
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
