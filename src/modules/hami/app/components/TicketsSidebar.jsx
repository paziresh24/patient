/**
 * TicketsSidebar – سایدبار سمت چپ با لیست گفتگوها (مثل TicketList فرانت قدیمی)
 * درخواست به tickets list API می‌زند؛ با کلیک روی هر تیکت، آن تیکت در صفحه نمایش داده می‌شود.
 */

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { flushSync } from "react-dom";
import { useNavigate, useLocation } from "react-router-dom";
import { getApiUrl } from "../api/client";
import { getMyProfile } from "../api/profile";
import { useQuickChatUserOpener } from "../hooks/useQuickChatUserOpener";
import { useCurrentUser } from "../context/CurrentUserContext";
// import { useStories } from "../context/StoriesContext";
import HeaderUserInfo from "./HeaderUserInfo";
import { ExternalPushPreviewAnchor } from "./GlobalExternalAlerts";
import ChatsList from "./ChatsList";
import GlassLoadIndicator from "./GlassLoadIndicator";
import TicketSearchBox from "./TicketSearchBox";
import SearchResults from "./SearchResults";
import QuickChatRecentChoiceModal from "./QuickChatRecentChoiceModal";
import StoriesStrip from "./StoriesStrip";
import ShareTargetBanner from "./ShareTargetBanner";
import { useTicketsListRealtime } from "../hooks/useTicketsListRealtime";
import { publishLocalMessagesRead } from "../api/wsShared";
import { applyLocalReadToTickets } from "../utils/locallyReadTickets";
// import { getAutoReplySettings } from "../api/autoReply";
import {
  loadTicketsSidebarCache,
  loadTicketsSidebarCacheFromStorage,
  saveTicketsSidebarCache,
} from "../utils/ticketsSidebarLocalCache";
import { isBrowserOffline } from "../utils/offline";
import ConnectionStatusLine, { useConnectionLine } from "./ConnectionStatusLine";
import GlobalAudioPlayerBar from "./GlobalAudioPlayerBar";
import { betaDockPlayerEnabled } from "../utils/betaDockPlayer";
import { showErrorToast } from "../utils/notifications";
import toast from "react-hot-toast";
import cn from "@/common/utils/classNames";
import { betaArchiveEnabled } from "../utils/betaArchive";
import { usePullToRefresh } from "../hooks/usePullToRefresh";
import "./TicketsSidebar.css"; // فقط قواعد header-user (HeaderUserInfo) تا آن فایل هم تبدیل شود
import { toUserMessage } from "../utils/userMessage";


// ── Tailwind building blocks ────────────────────────────────────────────────
// glass surface (value comes from messenger-wallpaper.css / beta-flat.css, light fallback inline)
const GLASS_BG =
  "[background:var(--chat-glass-bg,linear-gradient(145deg,rgba(255,255,255,0.92),rgba(236,246,255,0.84)))]";
const GLASS_BORDER = "border border-[color:var(--chat-glass-border,rgba(255,255,255,0.48))]";
const GLASS_BLUR = "[backdrop-filter:blur(14px)_saturate(1.15)]";
// inside the list page (.chat-page--list) the glass is flat: no blur, token shadow
const LIST_FLAT_GLASS =
  "[.chat-page--list_&]:[backdrop-filter:none] [.chat-page--list_&]:shadow-[var(--chat-glass-shadow)]";
const ISLAND_SHADOW = "shadow-[0_2px_14px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.72)]";
const BTN_CORE =
  "flex shrink-0 cursor-pointer items-center justify-center rounded-full p-0 text-slate-500 transition duration-200 enabled:active:scale-95 disabled:cursor-not-allowed disabled:opacity-60";
const BTN_GLASS = cn(
  BTN_CORE,
  "size-[38px] max-[420px]:size-[34px] max-[360px]:size-8 border border-white/45",
  "bg-[linear-gradient(145deg,rgba(255,255,255,0.92),rgba(236,246,255,0.84))]",
  "shadow-[0_2px_10px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.65)]",
  "hover:enabled:bg-[linear-gradient(145deg,rgba(255,255,255,0.72),rgba(255,255,255,0.46))] hover:enabled:text-primary",
  "hover:enabled:shadow-[0_4px_14px_rgba(15,23,42,0.08),inset_0_1px_0_rgba(255,255,255,0.78)]",
  "[.chat-page--list_&]:border-[color:var(--chat-glass-border)] [.chat-page--list_&]:bg-[var(--chat-glass-bg)]",
  "[.chat-page--list_&]:shadow-[var(--chat-glass-shadow)] [.chat-page--list_&]:[backdrop-filter:none]"
);
const BTN_IN_ISLAND = cn(
  BTN_CORE,
  "size-[34px] border-0 bg-transparent shadow-none hover:enabled:bg-white/[0.58] hover:enabled:text-primary active:enabled:bg-white/[0.42]"
);
const ARCHIVE_ROW =
  "flex w-full cursor-pointer items-center gap-3 border-b border-slate-900/[0.06] bg-transparent px-3.5 py-2.5 text-start font-[inherit] text-inherit hover:bg-slate-900/[0.04]";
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

function SidebarSearchRefreshIsland({ onOpenSearch, onRefresh, loading, ticketsCount }) {
  return (
    <div
      className={cn(
        "tickets-sidebar__actions-island inline-flex shrink-0 items-center gap-0 rounded-full p-0.5",
        GLASS_BG,
        GLASS_BORDER,
        GLASS_BLUR,
        "shadow-[0_2px_10px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.72)]",
        LIST_FLAT_GLASS
      )}
    >
      <button
        type="button"
        className={cn("tickets-sidebar__btn", BTN_IN_ISLAND)}
        onClick={onOpenSearch}
        aria-label="جستجو"
        title="جستجو"
      >
        <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="11" cy="11" r="8" />
          <path d="m21 21-4.35-4.35" />
        </svg>
      </button>
    </div>
  );
}

function saveTicketsToStorage(tickets, hasMore, currentPage) {
  void saveTicketsSidebarCache(tickets, hasMore, currentPage);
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
  const [archivedCount, setArchivedCount] = useState(0);
  const archiveViewRef = useRef(false);
  archiveViewRef.current = archiveView;
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchResult, setSearchResult] = useState(null);
  const [searchNoMore, setSearchNoMore] = useState(false);
  const [searchLoadingMore, setSearchLoadingMore] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [profileSections, setProfileSections] = useState(null); // { short, long, tags, links }
  const [profileBannerDismissed, setProfileBannerDismissed] = useState(false);
  // فهرست تازه (beta): دکمه‌ی خوانده‌نشده، روی گفتگوهای بارگذاری‌شده
  const [betaListFilter, setBetaListFilter] = useState("all");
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

  const persistTickets = useCallback((nextTickets) => {
    saveTicketsToStorage(nextTickets, hasMoreRef.current, pageRef.current);
  }, []);

  useTicketsListRealtime({
    setTickets,
    sortTickets,
    currentTicketId,
    currentUserRemoteId,
    onTicketsChange: persistTickets,
    enabled: isOpen,
  });

  useEffect(() => {
    if (!isOpen || !currentTicketId) return;
    publishLocalMessagesRead(Number(currentTicketId));
  }, [isOpen, currentTicketId]);

  const fetchTickets = useCallback(async (pageNum) => {
    const isFirstPage = pageNum === 1;

    if (isBrowserOffline()) {
      if (isFirstPage) {
        const fallback =
          loadTicketsSidebarCacheFromStorage({ allowStale: true }) ??
          (await loadTicketsSidebarCache({ allowStale: true }));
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
      if (!res.ok) {
        if (isFirstPage) {
          const fallback = loadTicketsSidebarCacheFromStorage({ allowStale: true });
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
      if (isFirstPage && betaArchiveEnabled && !inArchive && data.archived_count !== undefined) {
        setArchivedCount(Number(data.archived_count) || 0);
      }
      if (isFirstPage) {
        setTickets(sortedList);
        // فهرست بایگانی جای فهرست اصلی در حافظه‌ی دستگاه نمی‌نشیند
        if (!inArchive) saveTicketsToStorage(sortedList, totalPages > 1, 1);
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
      if (isFirstPage) {
        const fallback = loadTicketsSidebarCacheFromStorage({ allowStale: true });
        if (fallback?.tickets?.length) {
          setTickets(sortTicketsRef.current(applyLocalReadToTickets(fallback.tickets)));
          setError(null);
        } else {
          setError("خطا در دریافت گفتگوها.");
          setTickets([]);
        }
      }
    } finally {
      if (isFirstPage) {
        setLoading(false);
        loadingNextRef.current = false;
      } else {
        setLoadingMore(false);
        loadingNextRef.current = false;
      }
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    fetch(`${getApiUrl("/permissions/can-participate")}`, { credentials: "include" })
      .then((res) => (res.ok ? res.json() : { can_participate: false }))
      .then((data) => setCanParticipate(Boolean(data?.can_participate)))
      .catch(() => setCanParticipate(false));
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
          saveTicketsToStorage(sorted, hasMoreRef.current, pageRef.current);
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
    try {
      const res = await fetch(getApiUrl(`/tickets/${ticket.id}/archive`), {
        method: toArchive ? "POST" : "DELETE",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.status !== "OK") {
        showErrorToast(toUserMessage(data?.message, "بایگانی انجام نشد."));
        return;
      }
      cachedTicketsShownRef.current = false;
      setTickets((prev) => {
        const next = prev.filter((t) => t.id !== ticket.id);
        if (!archiveViewRef.current) saveTicketsToStorage(next, hasMoreRef.current, pageRef.current);
        return next;
      });
      setArchivedCount((c) => Math.max(0, c + (toArchive ? 1 : -1)));
    } catch (err) {
      console.error("Archive toggle error:", err);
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
      if (!archiveViewRef.current) saveTicketsToStorage(next, hasMoreRef.current, pageRef.current);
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
        if (!archiveViewRef.current) saveTicketsToStorage(merged, hasMoreRef.current, pageRef.current);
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
    setTickets([]);
    cachedTicketsShownRef.current = false;
    fetchTickets(1);
  }, [fetchTickets]);

  useEffect(() => {
    const handler = () => {
      cachedTicketsShownRef.current = false;
      fetchTickets(1);
    };
    window.addEventListener("ticketsListRefresh", handler);
    return () => window.removeEventListener("ticketsListRefresh", handler);
  }, [fetchTickets]);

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
          saveTicketsToStorage(sorted, hasMoreRef.current, pageRef.current);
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

  const handleCloseSearch = useCallback(() => {
    setIsSearchOpen(false);
    setSearchLoading(false);
  }, []);

  const active = isListLayout ? true : isOpen;

  useEffect(() => {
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
          <div
            className={cn(
              "mx-2.5 mb-2 flex shrink-0 items-center gap-3 rounded-[var(--chat-glass-radius,22px)] px-3 py-2.5",
              GLASS_BG,
              GLASS_BORDER,
              ISLAND_SHADOW
            )}
            role="region" aria-label="پیام پروفایل">
            <div className="w-20 shrink-0" aria-hidden>
              <div className="flex h-2 w-full overflow-hidden rounded-full bg-black/[0.08]">
                <div className="h-full shrink-0 rounded-s-full bg-yellow-500 transition-[width] duration-200" style={{ width: "25%" }} />
                <div className="flex min-w-0 flex-1">
                  <span
                    className={cn("min-w-0 flex-1 border-s border-black/[0.12] bg-transparent transition-colors first:border-s-0", filledCount >= 1 && "rounded-none border-s-0 bg-yellow-500")}
                  />
                  <span
                    className={cn("min-w-0 flex-1 border-s border-black/[0.12] bg-transparent transition-colors first:border-s-0", filledCount >= 2 && "rounded-none border-s-0 bg-yellow-500")}
                  />
                  <span
                    className={cn("min-w-0 flex-1 border-s border-black/[0.12] bg-transparent transition-colors first:border-s-0", filledCount >= 3 && "rounded-none border-s-0 bg-yellow-500")}
                  />
                  <span
                    className={cn("min-w-0 flex-1 border-s border-black/[0.12] bg-transparent transition-colors first:border-s-0", filledCount >= 4 && "rounded-none border-s-0 bg-yellow-500")}
                  />
                </div>
              </div>
            </div>
            <p className="m-0 min-w-0 flex-1 text-[0.9rem] font-medium text-slate-800">پروفایل خود را در حامی تکمیل کنید</p>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                className="cursor-pointer rounded-lg border-0 bg-primary px-3.5 py-2 text-[0.8rem] font-medium text-white hover:bg-blue-600"
                onClick={() => navigate("/chat-profile")}
              >
                تکمیل پروفایل
              </button>
              <button
                type="button"
                className="flex size-8 cursor-pointer items-center justify-center rounded-lg border-0 bg-transparent p-0 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                onClick={() => {
                  try {
                    localStorage.setItem(PROFILE_PROMPT_DISMISSED_KEY, String(Date.now() + PROFILE_PROMPT_DISMISS_MS));
                  } catch (_) {}
                  setProfileBannerDismissed(true);
                }}
                aria-label="بستن"
                title="بستن (تا یک هفته نمایش داده نمی‌شود)"
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>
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
        {betaArchiveEnabled && !isSearchOpen && (archiveView ? (
          <button type="button" className={cn(ARCHIVE_ROW, "text-primary")} onClick={() => openArchiveView(false)}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M9 6l6 6-6 6" />
            </svg>
            <span className="flex-1 font-medium">بایگانی‌شده‌ها</span>
          </button>
        ) : archivedCount > 0 ? (
          <button type="button" className={ARCHIVE_ROW} onClick={() => openArchiveView(true)}>
            <span className="flex size-12 flex-none items-center justify-center rounded-full bg-slate-400 text-white" aria-hidden>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="4" width="18" height="4" rx="1" />
                <path d="M5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8" />
                <path d="M10 12h4" />
              </svg>
            </span>
            <span className="flex-1 font-medium">بایگانی‌شده‌ها</span>
            <span className="min-w-[22px] rounded-[11px] bg-slate-400 px-[7px] text-center text-xs leading-[22px] text-white">{archivedCount.toLocaleString("fa-IR")}</span>
          </button>
        ) : null)}
        {!archiveView && <StoriesStrip />}
          </>
        )}
      </div>
    );
  }, [isListLayout, isSearchOpen, showProfileBanner, showSmartIntakeBanner, profileSections, navigate, archiveView, archivedCount, openArchiveView]);

  if (!active) return null;

  return (
    <>
      {mode === "overlay" && (
        <div
          className="fixed inset-0 z-[900] bg-black/40 min-[1081px]:[.chat-page_&]:absolute motion-overlay-enter"
          onClick={onClose}
          aria-hidden="true"
        />
      )}
      <aside
        className={cn(
          "tickets-sidebar",
          isListLayout
            ? [
                `tickets-sidebar--${mode}`,
                "relative flex h-full w-full max-w-none flex-auto flex-col overflow-hidden bg-transparent shadow-none",
                "[&_.stories-strip]:pb-1.5 [&_.chats-list-skeleton]:bg-transparent",
              ]
            : [
                "motion-sheet-enter fixed inset-y-0 start-0 z-[901] flex flex-col overflow-hidden",
                "w-[min(320px,92vw)] max-w-[320px] min-[550px]:w-[min(400px,85vw)] min-[550px]:max-w-[400px]",
                "ps-[env(safe-area-inset-right,0px)] bg-[var(--color-bg-primary,#fff)] shadow-[-4px_0_20px_rgba(0,0,0,0.12)]",
                "min-[1081px]:[.chat-page_&]:absolute",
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
            "tickets-sidebar__top-overlay pointer-events-auto absolute inset-x-0 top-0 z-20 [&>*]:relative [&>*]:z-[1]",
            "pt-[max(12px,calc(env(safe-area-inset-top)+8px))] max-[767px]:pt-[max(14px,calc(env(safe-area-inset-top)+10px))]",
            isListLayout ? "px-2.5" : "px-2",
            mode === "pane" && "min-[1081px]:px-2"
          )}
          ref={topOverlayRef}
        >
          <div
            className={cn(
              "tickets-sidebar__header-island pointer-events-auto box-border min-w-0 max-w-full overflow-visible rounded-full",
              GLASS_BG,
              GLASS_BORDER,
              GLASS_BLUR,
              ISLAND_SHADOW,
              LIST_FLAT_GLASS
            )}
            ref={headerIslandRef}
          >
            <div
              className={cn(
                "box-border flex min-w-0 max-w-full shrink-0 items-center justify-between gap-2 overflow-visible bg-transparent px-3 pb-2 pt-[9px]",
                "max-[767px]:py-1.5 max-[420px]:gap-1.5 max-[420px]:px-2 max-[360px]:px-1.5",
                mode === "pane" && "min-[1081px]:gap-2 min-[1081px]:px-2.5 min-[1081px]:py-2"
              )}
            >
            {isSearchOpen ? (
              <>
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <span className="tickets-sidebar__title-icon flex size-8 shrink-0 items-center justify-center rounded-[10px] border border-white/45 bg-white/35 text-primary shadow-[inset_0_1px_0_rgba(255,255,255,0.55)]" aria-hidden>
                    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <circle cx="11" cy="11" r="8" />
                      <path d="m21 21-4.35-4.35" />
                    </svg>
                  </span>
                  <h2 className="m-0 shrink-0 text-start text-[0.9375rem] font-bold text-slate-800">جستجو</h2>
                </div>
                <span className="min-w-0 flex-1" />
                <button
                  type="button"
                  className={cn("tickets-sidebar__btn", BTN_GLASS)}
                  onClick={handleCloseSearch}
                  aria-label="بازگشت به لیست"
                  title="بازگشت"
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
              </>
            ) : isListLayout ? (
              <>
                <h2 className="tickets-sidebar__beta-title m-0 min-w-0 text-lg font-bold text-slate-800">
                  {connectionLine ? (
                    <ConnectionStatusLine line={connectionLine} className="connection-line--title" />
                  ) : (
                    "پیام‌ها"
                  )}
                </h2>
                <div className="flex shrink-0 items-center gap-2">
                  {(() => {
                    const unreadCount = tickets.filter((t) => Number(t.unread_count) > 0 || t.marked_unread === true).length;
                    const on = betaListFilter === "unread";
                    return (
                      <button
                        type="button"
                        aria-pressed={on}
                        className={cn(
                          "tickets-sidebar__beta-chip inline-flex flex-none cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-[5px] text-[13px]",
                          on ? "is-on border-primary bg-primary text-white" : "border-slate-200 bg-white text-slate-700"
                        )}
                        onClick={() => setBetaListFilter(on ? "all" : "unread")}
                      >
                        خوانده‌نشده
                        {unreadCount > 0 ? (
                          <span className={cn("tickets-sidebar__beta-chip-count min-w-[18px] rounded-full px-[5px] text-center text-[11px] leading-[18px]", on ? "bg-white text-primary" : "bg-primary text-white")}>
                            {unreadCount > 99 ? "99+" : unreadCount.toLocaleString("fa-IR")}
                          </span>
                        ) : null}
                      </button>
                    );
                  })()}
                  <SidebarSearchRefreshIsland
                    onOpenSearch={handleOpenSearch}
                    onRefresh={handleRefresh}
                    loading={loading}
                    ticketsCount={tickets.length}
                  />
                  <HeaderUserInfo />
                </div>
              </>
            ) : (
              <>
                <div className="flex min-w-0 flex-1 items-center gap-2.5 [&>div]:min-w-0 [&>div]:overflow-hidden">
                  <span className="tickets-sidebar__title-icon flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-gradient-to-br from-primary/[0.12] to-primary/[0.06] text-primary max-[420px]:size-8" aria-hidden>
                    <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                    </svg>
                  </span>
                  <div>
                    <h2 className="m-0 mb-0.5 min-w-0 truncate text-base font-bold leading-[1.2] text-slate-800 max-[420px]:text-[0.9375rem]">پیام‌ها</h2>
                    <span className="block text-xs font-medium text-slate-400">لیست گفتگوهای شما</span>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <SidebarSearchRefreshIsland
                    onOpenSearch={handleOpenSearch}
                    onRefresh={handleRefresh}
                    loading={loading}
                    ticketsCount={tickets.length}
                  />
                  <button
                    type="button"
                    className={cn("tickets-sidebar__btn", BTN_GLASS, "hover:enabled:text-slate-800")}
                    onClick={onClose}
                    aria-label="بستن"
                    title="بستن"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <line x1="18" y1="6" x2="6" y2="18" />
                      <line x1="6" y1="6" x2="18" y2="18" />
                    </svg>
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
        <div className="tickets-sidebar__body flex min-h-0 flex-auto flex-col overflow-hidden">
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
                  <GlassLoadIndicator size="md" label="در حال جستجو" />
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
            <span
              className={cn("size-[22px] rounded-full border-[2.2px] border-primary border-t-transparent", ptrBusy && "animate-[spin_0.8s_linear_infinite]")}
              style={ptrBusy ? undefined : { transform: `rotate(${Math.round(ptr.progress * 300)}deg)`, opacity: 0.35 + ptr.progress * 0.65 }}
            />
          </div>
        )}
        {!isSearchOpen && (
          <ChatsList
            tickets={
              betaListFilter !== "all"
                ? tickets.filter((t) =>
                    // «خوانده‌نشده»: پیامِ نخوانده دارد، یا پزشک خودش علامتِ خوانده‌نشده زده
                    Number(t.unread_count) > 0 || t.marked_unread === true
                  )
                : tickets
            }
            loading={loading}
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
