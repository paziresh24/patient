import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { getApiUrl } from "../api/client";
import { forwardMessagesToTicket } from "../api/messages";
import { publishLocalTicketListPatch } from "../utils/ticketListUpdate";
import { showErrorToast, showSuccessToast } from "../utils/notifications";
import { isBrowserOffline } from "../utils/offline";
import { applyLocalReadToTickets } from "../utils/locallyReadTickets";
import { loadTicketsSidebarCacheFromStorage } from "../utils/ticketsSidebarLocalCache";
import TicketSearchBox from "./TicketSearchBox";
import { SearchResultsWithoutRouter } from "./SearchResults";
import { ChatsListWithoutRouter } from "./ChatsList";
import GlassLoadIndicator from "./GlassLoadIndicator";
import "./ForwardDestinationSheet.css";
import classNames from "@/common/utils/classNames";
import { toUserMessage } from "../utils/userMessage";

const SEARCH_SCOPE_USERS = "users";
const SEARCH_SCOPE_TITLES = "titles";
const RECENT_DEFAULT_LIMIT = 8;

const FORWARD_SEARCH_SCOPE_META = {
  [SEARCH_SCOPE_USERS]: {
    placeholder: "جستجو بر اساس نام کاربر",
    emptyTitle: "کاربری یافت نشد",
    sectionType: "user",
    toggleLabel: "جستجو بر اساس عنوان گفتگو",
  },
  [SEARCH_SCOPE_TITLES]: {
    placeholder: "جستجو بر اساس عنوان گفتگو",
    emptyTitle: "گفتگویی یافت نشد",
    sectionType: "title",
    toggleLabel: "جستجو بر اساس نام کاربر",
  },
};

function filterSearchSections(sections, scope) {
  if (!Array.isArray(sections)) return [];
  const sectionType =
    scope === SEARCH_SCOPE_TITLES
      ? FORWARD_SEARCH_SCOPE_META[SEARCH_SCOPE_TITLES].sectionType
      : FORWARD_SEARCH_SCOPE_META[SEARCH_SCOPE_USERS].sectionType;
  return sections.filter((section) => section.type === sectionType && section.items?.length);
}

function searchResultsHasMore(sections, scope, perPage = 10) {
  if (!Array.isArray(sections) || sections.length === 0) return false;
  const sectionType =
    scope === SEARCH_SCOPE_TITLES
      ? FORWARD_SEARCH_SCOPE_META[SEARCH_SCOPE_TITLES].sectionType
      : FORWARD_SEARCH_SCOPE_META[SEARCH_SCOPE_USERS].sectionType;
  return sections.some(
    (section) => section.type === sectionType && (section.items?.length ?? 0) >= perPage
  );
}

function prepareRecentTickets(tickets, currentUserRemoteId, excludeTicketId, limit = RECENT_DEFAULT_LIMIT) {
  const sorted = sortTicketsForPicker(applyLocalReadToTickets(tickets), currentUserRemoteId);
  return sorted
    .filter((ticket) => Number(ticket.id) !== Number(excludeTicketId))
    .slice(0, limit);
}

function sortTicketsForPicker(list, currentUserRemoteId) {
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
}

export default function ForwardDestinationSheet({
  message,
  messages: messagesProp,
  excludeTicketId,
  currentUserRemoteId,
  initialRecentTickets = [],
  onClose,
  onForwarded,
}) {
  const messagesToForward = useMemo(() => {
    if (Array.isArray(messagesProp) && messagesProp.length > 0) return messagesProp;
    if (message) return [message];
    return [];
  }, [message, messagesProp]);
  const forwardCount = messagesToForward.length;
  const prepareRecent = useCallback(
    (tickets) =>
      prepareRecentTickets(tickets, currentUserRemoteId, excludeTicketId, RECENT_DEFAULT_LIMIT),
    [currentUserRemoteId, excludeTicketId]
  );

  const [forwardingTicketId, setForwardingTicketId] = useState(null);
  const [searchResult, setSearchResult] = useState(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchLoadingMore, setSearchLoadingMore] = useState(false);
  const [searchNoMore, setSearchNoMore] = useState(false);
  const [searchScope, setSearchScope] = useState(SEARCH_SCOPE_USERS);
  const [recentTickets, setRecentTickets] = useState(() => prepareRecent(initialRecentTickets));
  const [recentLoading, setRecentLoading] = useState(
    () => prepareRecent(initialRecentTickets).length === 0
  );
  const [recentError, setRecentError] = useState(null);
  const listRef = useRef(null);
  const recentListRef = useRef(null);
  const searchBoxRef = useRef(null);

  const searchQuery = searchResult?.query?.trim() || "";
  const isSearchActive = searchQuery.length >= 3;
  const scopeMeta = FORWARD_SEARCH_SCOPE_META[searchScope] || FORWARD_SEARCH_SCOPE_META[SEARCH_SCOPE_USERS];
  const searchSections = useMemo(
    () => filterSearchSections(searchResult?.sections, searchScope),
    [searchResult?.sections, searchScope]
  );
  const hasResults = searchSections.some((s) => s.items?.length);

  const handleToggleSearchScope = useCallback(() => {
    setSearchScope((prev) =>
      prev === SEARCH_SCOPE_USERS ? SEARCH_SCOPE_TITLES : SEARCH_SCOPE_USERS
    );
    setSearchNoMore(false);
  }, []);

  const fetchRecentTickets = useCallback(async () => {
    const cached = loadTicketsSidebarCacheFromStorage({ allowStale: true });
    if (cached?.tickets?.length) {
      setRecentTickets(prepareRecent(cached.tickets));
      setRecentError(null);
    }

    if (isBrowserOffline()) {
      if (!cached?.tickets?.length) {
        setRecentError("اتصال اینترنت برقرار نیست و لیست گفتگو ذخیره نشده است.");
      }
      setRecentLoading(false);
      return;
    }

    setRecentLoading((prev) => prev || prepareRecent(cached?.tickets ?? []).length === 0);
    setRecentError(null);

    try {
      const params = new URLSearchParams();
      params.set("page", "1");
      params.set("per_page", String(RECENT_DEFAULT_LIMIT + 2));
      params.set("hostname", window.location.hostname || "");
      const res = await fetch(getApiUrl(`/tickets?${params.toString()}`), {
        method: "GET",
        credentials: "include",
        headers: { "Cache-Control": "no-cache" },
      });
      const text = await res.text();
      if (!res.ok) {
        setRecentTickets((prev) => {
          if (!prev.length) setRecentError("بارگذاری گفتگوها ناموفق بود.");
          return prev;
        });
        return;
      }
      if (!text?.trim()) {
        setRecentTickets([]);
        return;
      }
      const data = JSON.parse(text);
      const list = data.status === "OK" && Array.isArray(data.data) ? data.data : [];
      setRecentTickets(prepareRecent(list));
      setRecentError(null);
    } catch {
      setRecentTickets((prev) => {
        if (!prev.length) setRecentError("بارگذاری گفتگوها ناموفق بود.");
        return prev;
      });
    } finally {
      setRecentLoading(false);
    }
  }, [prepareRecent]);

  useEffect(() => {
    fetchRecentTickets();
  }, [fetchRecentTickets]);

  const handleSelectTicket = useCallback(
    async (ticketId) => {
      const destId = Number(ticketId);
      const messageIds = messagesToForward
        .map((m) => Number(m?.id))
        .filter((id) => id && !Number.isNaN(id));
      if (!destId || messageIds.length === 0 || destId === Number(excludeTicketId)) return;
      if (forwardingTicketId != null) return;

      setForwardingTicketId(destId);
      try {
        const result = await forwardMessagesToTicket(messageIds, destId);
        if (!result.ok) {
          showErrorToast(toUserMessage(result.message, "بازارسال پیام انجام نشد."));
          return;
        }

        const lastSourceMessage = messagesToForward[messagesToForward.length - 1];
        const wsMessage =
          result.data?.message ??
          (Array.isArray(result.data?.messages) && result.data.messages.length > 0
            ? result.data.messages[result.data.messages.length - 1]?.message
            : null);
        const previewContent =
          wsMessage?.body ?? lastSourceMessage?.body ?? lastSourceMessage?.content ?? null;
        const firstAttachment = Array.isArray(wsMessage?.attachments)
          ? wsMessage.attachments[0]
          : Array.isArray(lastSourceMessage?.attachments)
            ? lastSourceMessage.attachments[0]
            : null;

        publishLocalTicketListPatch(destId, {
          event: "new_message",
          message: wsMessage,
          last_message_content: previewContent,
          sender_remote_id: currentUserRemoteId,
          last_message_attachment: firstAttachment
            ? {
                filename: firstAttachment.filename || firstAttachment.name || null,
                mimetype: firstAttachment.mimetype || null,
              }
            : undefined,
        });

        showSuccessToast(
          result.message ||
            (forwardCount > 1
              ? `${forwardCount} پیام با موفقیت بازارسال شد.`
              : "پیام با موفقیت بازارسال شد.")
        );
        onForwarded?.({ ticketId: destId, message: wsMessage, count: forwardCount });
        onClose?.();
      } catch {
        showErrorToast("بازارسال پیام انجام نشد. لطفاً دوباره تلاش کنید.");
      } finally {
        setForwardingTicketId(null);
      }
    },
    [
      messagesToForward,
      forwardCount,
      excludeTicketId,
      forwardingTicketId,
      currentUserRemoteId,
      onClose,
      onForwarded,
    ]
  );

  const handleLoadMore = useCallback(async () => {
    if (!searchResult?.query || searchLoadingMore || searchNoMore) return;
    const nextPage = (searchResult?.page || 1) + 1;
    try {
      setSearchLoadingMore(true);
      const params = new URLSearchParams();
      params.set("q", searchResult.query);
      params.set("hostname", window.location.hostname || "");
      params.set("scope", searchResult.scope || searchScope);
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
      setSearchResult((prev) => ({
        ...prev,
        page: nextPage,
        sections: filterSearchSections(payload.sections, searchResult.scope || searchScope),
        scope: searchResult.scope || searchScope,
      }));
      setSearchNoMore(
        !searchResultsHasMore(payload.sections, searchResult.scope || searchScope, payload.per_page || 10)
      );
    } finally {
      setSearchLoadingMore(false);
    }
  }, [searchResult, searchLoadingMore, searchNoMore, searchScope]);

  return (
    <div className="forward-destination-sheet relative flex h-full max-h-full min-h-0 w-full flex-auto flex-col overflow-hidden bg-transparent" dir="rtl">
      <div className="forward-destination-sheet__header flex shrink-0 items-start justify-between gap-3 border-b border-slate-900/[0.08] px-4 pb-3 pt-4">
        <div className="forward-destination-sheet__header-text min-w-0">
          <h2 className="forward-destination-sheet__title m-0 text-base font-semibold text-slate-900 [[data-theme=dark]_&]:text-slate-100">
            {forwardCount > 1 ? `بازارسال ${forwardCount} پیام` : "بازارسال به گفتگو"}
          </h2>
        </div>
        <button
          type="button"
          className="forward-destination-sheet__close inline-flex size-[34px] shrink-0 cursor-pointer items-center justify-center rounded-[10px] border-0 bg-slate-900/5 text-slate-500 enabled:hover:bg-slate-900/10 [[data-theme=dark]_&]:bg-white/5 [[data-theme=dark]_&]:text-slate-400"
          onClick={onClose}
          aria-label="بستن"
          disabled={forwardingTicketId != null}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </div>

      <div className="forward-destination-sheet__search shrink-0 px-3 pb-0 pt-1.5">
        <div className="forward-destination-sheet__search-row flex items-center gap-2 [&_.ticket-search-box]:min-w-0 [&_.ticket-search-box]:flex-1 [&_.ticket-search-box]:p-0">
          <TicketSearchBox
            ref={searchBoxRef}
            initialQuery={searchResult?.query}
            initialScope={searchScope}
            fixedScope={searchScope}
            hideScopes
            variant="compact"
            placeholder={scopeMeta.placeholder}
            onSearchStart={() => setSearchLoading(true)}
            onSearchResult={(data) => {
              setSearchLoading(false);
              setSearchLoadingMore(false);
              const payload = data || { sections: [], query: "", scope: searchScope, page: 1 };
              const activeScope = payload.scope || searchScope;
              setSearchResult({
                ...payload,
                scope: activeScope,
                sections: filterSearchSections(payload.sections, activeScope),
              });
              setSearchNoMore(
                !searchResultsHasMore(
                  payload.sections,
                  activeScope,
                  payload.per_page || 10
                )
              );
            }}
            onSearchClear={() => {
              setSearchLoading(false);
              setSearchLoadingMore(false);
              setSearchResult(null);
              setSearchNoMore(false);
            }}
          />
          <button
            type="button"
            className={classNames(
              "forward-destination-sheet__scope-toggle inline-flex size-[38px] shrink-0 cursor-pointer items-center justify-center rounded-xl border shadow-[0_1px_2px_rgba(15,23,42,0.04),inset_0_1px_0_rgba(255,255,255,0.85)] transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-55",
              searchScope === SEARCH_SCOPE_TITLES
                ? "forward-destination-sheet__scope-toggle--titles border-primary/25 bg-primary/10 text-primary"
                : "border-slate-900/[0.12] bg-white/70 text-slate-500 enabled:hover:border-primary/30 enabled:hover:bg-white/95 enabled:hover:text-primary"
            )}
            onClick={handleToggleSearchScope}
            aria-label={scopeMeta.toggleLabel}
            title={scopeMeta.toggleLabel}
            disabled={forwardingTicketId != null}
          >
            {searchScope === SEARCH_SCOPE_USERS ? (
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                <path d="M4 6h16M4 12h10M4 18h14" />
              </svg>
            ) : (
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="4" />
                <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
                <path d="M16 3.13a4 4 0 0 1 0 7.75" />
              </svg>
            )}
          </button>
        </div>
      </div>

      <div className="forward-destination-sheet__list flex min-h-0 flex-1 basis-0 flex-col overflow-hidden pb-3 pt-1 [&_.search-results]:min-h-0 [&_.search-results]:flex-1 [&_.search-results]:basis-0 [&_.search-results]:overflow-y-auto [&_.search-results]:px-1" ref={listRef}>
        {searchLoading && isSearchActive ? (
          <div className="forward-destination-sheet__loading flex items-center justify-center px-4 py-8">
            <GlassLoadIndicator size="md" label="در حال جستجو" />
          </div>
        ) : isSearchActive ? (
          !hasResults ? (
            <div className="forward-destination-sheet__empty flex flex-col items-center justify-center px-5 pb-9 pt-7 text-center text-slate-500 [[data-theme=dark]_&]:text-slate-400">
              <p className="forward-destination-sheet__empty-title m-0 text-[0.9rem] font-semibold text-slate-900 [[data-theme=dark]_&]:text-slate-100">{scopeMeta.emptyTitle}</p>
              <p className="forward-destination-sheet__empty-hint mb-0 mt-1.5 text-[0.78rem] font-medium">عبارت دیگری امتحان کنید</p>
            </div>
          ) : (
            <SearchResultsWithoutRouter
              sections={searchSections}
              searchQuery={searchQuery}
              activeScope={searchScope}
              currentUserRemoteId={currentUserRemoteId}
              currentTicketId={excludeTicketId}
              canLoadMore={!searchNoMore}
              loadingMore={searchLoadingMore}
              onSelectTicket={handleSelectTicket}
              onLoadMore={handleLoadMore}
            />
          )
        ) : (
          <>
            <p className="forward-destination-sheet__section-label m-0 shrink-0 px-4 pb-2 pt-1 text-[0.72rem] font-semibold text-slate-500 [[data-theme=dark]_&]:text-slate-400">آخرین گفتگوها</p>
            <ChatsListWithoutRouter
              tickets={recentTickets}
              loading={recentLoading && recentTickets.length === 0}
              error={recentError}
              currentTicketId={excludeTicketId}
              onSelectTicket={handleSelectTicket}
              onRetry={fetchRecentTickets}
              listRef={recentListRef}
              className="forward-destination-sheet__chats-list scrollbar-auto-hide flex min-h-0 flex-1 basis-0 flex-col overflow-y-auto overflow-x-hidden px-1 [-webkit-overflow-scrolling:touch]"
              currentUserRemoteId={currentUserRemoteId}
            />
          </>
        )}
      </div>

      {forwardingTicketId != null && (
        <div className="forward-destination-sheet__busy absolute inset-0 z-[2] flex items-center justify-center bg-white/80 backdrop-blur-[2px] [[data-theme=dark]_&]:bg-slate-900/80" aria-live="polite">
          <GlassLoadIndicator size="sm" label="در حال بازارسال…" />
        </div>
      )}
    </div>
  );
}
