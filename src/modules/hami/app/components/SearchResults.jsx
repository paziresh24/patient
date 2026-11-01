/**
 * SearchResults – نمایش نتایج یکپارچه جستجو
 * بخش کاربران: گفت‌وگوهای هر شخص به‌صورت کارت‌های لیست تیکت (بدون هدر نام کاربر)
 */

import Loading from "@/common/components/atom/loading";
import { useState, useEffect, useCallback, useMemo } from "react";
import { useNavigate } from "../router";
import UserAvatar from "./UserAvatar";
import QuickChatIcon from "./QuickChatIcon";
import ChatsList, { ChatsListWithoutRouter } from "./ChatsList";
import ErrorState from "./ErrorState";
import GlassLoadIndicator from "./GlassLoadIndicator";
import { isBrowserOffline } from "../utils/offline";
import { getPazireshAvatarUrl } from "../utils/pazireshAvatarUrl";
import cn from "@/common/utils/classNames";
import SearchIcon from "@/common/components/icons/search";
import ChevronIcon from "@/common/components/icons/chevron";


/** ChatsList inside search results: same rows as the main list (flat white, hairline separators). */
const RESULTS_CHATS_LIST_CLASS = "flex w-full flex-col items-stretch bg-white p-0";

// Telegram search: a thin grey band names each group of results
// eslint-disable-next-line no-unused-vars
function SearchSectionHeader({ type, label, count }) {
  return (
    <h3 className="m-0 flex items-center justify-between gap-2 bg-slate-50 px-4 py-1.5 text-start text-[14px] font-medium text-slate-500">
      <span className="min-w-0 flex-1">{label}</span>
      {count > 0 && <span className="shrink-0 text-[13px] font-normal text-slate-400">{count.toLocaleString("fa-IR")}</span>}
    </h3>
  );
}

function getTicketTitle(ticket) {
  const id = String(ticket?.id ?? "").replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[d]);
  return ticket?.title || `گفت‌وگو #${id}`;
}

function getUserDisplayName(user) {
  return user?.full_name || user?.name || "بدون نام";
}

/** Normalize flat or grouped user items into { user, tickets }[] */
function normalizeUserGroups(items) {
  if (!items?.length) return [];
  if (items.every((item) => item?.user?.remote_id != null && Array.isArray(item.tickets))) {
    return items;
  }

  const groups = new Map();
  items.forEach((item) => {
    const u = item.user || item;
    if (u?.remote_id == null) return;
    if (!groups.has(u.remote_id)) {
      groups.set(u.remote_id, { user: { ...u }, tickets: [] });
    }
    const group = groups.get(u.remote_id);
    if (item.id != null) {
      const exists = group.tickets.some((t) => t.id === item.id);
      if (!exists) {
        group.tickets.push({
          id: item.id,
          title: item.title || getTicketTitle(item),
          updated_at: item.updated_at || null,
        });
      }
    }
    if (item.user?.quick_chat_enabled || u.quick_chat_enabled) {
      group.user.quick_chat_enabled = true;
    }
  });

  return Array.from(groups.values()).map((g) => ({
    ...g,
    tickets: [...g.tickets].sort(
      (a, b) => Number(b.updated_at || 0) - Number(a.updated_at || 0)
    ),
  }));
}

/** تبدیل گروه‌های کاربر به آیتم‌های قابل نمایش در ChatsList */
function flattenUserGroupsToTickets(groups, currentUserRemoteId) {
  const tickets = [];

  groups.forEach((group) => {
    const user = group?.user;
    if (!user?.remote_id) return;

    const participant = {
      remote_id: user.remote_id,
      full_name: user.full_name || user.name,
      name: user.name,
    };
    const viewerIsParticipant =
      currentUserRemoteId != null &&
      Number(currentUserRemoteId) === Number(user.remote_id);

    (group.tickets || []).forEach((ticket) => {
      if (ticket?.id == null) return;
      tickets.push({
        id: ticket.id,
        title: ticket.title || getTicketTitle(ticket),
        updated_at: ticket.updated_at,
        created_at: ticket.updated_at,
        owner: participant,
        assignee:
          currentUserRemoteId != null && !viewerIsParticipant
            ? { remote_id: Number(currentUserRemoteId) }
            : null,
        _searchParticipant: participant,
        ticket_status: 0,
        seen: true,
      });
    });
  });

  tickets.sort((a, b) => Number(b.updated_at || 0) - Number(a.updated_at || 0));
  return tickets;
}

function userGroupToTickets(group, currentUserRemoteId) {
  return flattenUserGroupsToTickets([group], currentUserRemoteId);
}

function countUserSectionTickets(groups) {
  return groups.reduce((sum, group) => sum + (group.tickets?.length || 0), 0);
}

function userGroupHasSearchContent(group) {
  return (group.tickets?.length || 0) > 0 || !!group.user?.quick_chat_enabled;
}

/** تبدیل نتیجه جستجو در عنوان/پیام به فرمت ChatsList */
function searchItemToTicket(item) {
  return {
    id: item.id,
    title: item.title || getTicketTitle(item),
    updated_at: item.updated_at,
    created_at: item.created_at || item.updated_at,
    owner: item.owner ?? null,
    assignee: item.assignee ?? null,
    first_message_content: item.snippet || "",
    last_message_content: item.snippet || "",
    ticket_status: item.ticket_status ?? 0,
    seen: true,
  };
}

function SearchListUserAvatar({ user, avatarImages }) {
  if (!user?.remote_id) return null;
  const url =
    avatarImages[user.remote_id] ??
    getPazireshAvatarUrl(user.remote_id);
  return (
    <div className="inline-block">
      <UserAvatar
        remoteId={user.remote_id}
        fullName={getUserDisplayName(user)}
        avatarUrl={url}
        className="size-12"
        style={{ fontSize: 18 }}
      />
    </div>
  );
}

function QuickChatNewTicketCard({ user, tickets, loading, onOpen, avatarImages }) {
  const name = getUserDisplayName(user);

  return (
    <div className="flex w-full flex-col">
      <div
        role="button"
        tabIndex={loading ? -1 : 0}
        className="group flex min-h-[70px] cursor-pointer items-center gap-3 border-b border-slate-100 bg-white px-3 py-2.5 text-start font-[inherit] [-webkit-tap-highlight-color:transparent] active:bg-slate-50 aria-disabled:pointer-events-none aria-disabled:cursor-wait aria-disabled:opacity-75"
        onClick={() => {
          if (loading || user?.remote_id == null) return;
          onOpen?.(user, { tickets });
        }}
        onKeyDown={(e) => {
          if (loading) return;
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            if (user?.remote_id != null) onOpen?.(user, { tickets });
          }
        }}
        aria-disabled={loading || undefined}
        aria-label={`گفت‌وگوی سریع با ${name}`}
      >
        <div className="shrink-0">
          <SearchListUserAvatar
            user={user}
            avatarImages={avatarImages}
          />
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-px">
          <div className="flex items-center justify-between gap-2">
            <h3 className="m-0 min-w-0 flex-1 truncate text-[15px] font-medium leading-[1.3] text-slate-900">
              گفت‌وگوی سریع
            </h3>
            <span
              className="pointer-events-none inline-flex shrink-0 items-center gap-[3px] whitespace-nowrap rounded-full bg-primary px-3 py-1 text-xs font-medium text-white group-aria-disabled:opacity-85"
              aria-hidden="true"
            >
              {loading ? (
                <Loading width={20} height={20} />
              ) : (
                <QuickChatIcon size={14} />
              )}
              <span className="leading-none">{loading ? "بررسی..." : "گفت‌وگوی سریع"}</span>
            </span>
          </div>
          <div className="flex min-h-[1.2em] items-center gap-1 text-[13px] text-slate-500">
            <span className="inline-flex max-w-[min(50%,108px)] min-w-0 shrink-0 items-center">
              <span className="min-w-0 truncate text-[13px] font-medium text-slate-500">{name}</span>
              <span className="mx-1 shrink-0 select-none text-[13px] leading-none text-slate-400" aria-hidden="true">
                ·
              </span>
            </span>
            <div className="min-w-0 flex-1 overflow-hidden">
              <span className="block truncate">شروع گفت‌وگوی سریع با این شخص</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function SearchResults(props) {
  const navigate = useNavigate();
  return <SearchResultsContent {...props} navigate={navigate} />;
}

/** For portals/modals outside React Router (requires onSelectTicket). */
export function SearchResultsWithoutRouter(props) {
  return <SearchResultsContent {...props} navigate={null} />;
}

function SearchResultsContent({
  sections = [],
  searchQuery = "",
  activeScope = "all",
  onSelectTicket,
  onOpenQuickChatUser,
  quickChatBusyUserId = null,
  onLoadMore,
  canLoadMore,
  loadingMore = false,
  loadMoreFailed = false,
  error = false,
  onRetry,
  currentUserRemoteId = null,
  currentTicketId = null,
  navigate = null,
}) {
  const [avatarImages, setAvatarImages] = useState({});
  const TicketList = typeof navigate === "function" ? ChatsList : ChatsListWithoutRouter;

  const handleSelect = useCallback(
    (ticketId) => {
      if (onSelectTicket) {
        onSelectTicket(ticketId);
      } else if (typeof navigate === "function") {
        navigate(`/chats/${ticketId}`);
      }
    },
    [onSelectTicket, navigate]
  );

  const sectionsWithSorted = useMemo(() => {
    const processed = sections.map((section) => {
      if (!section.items?.length) return { ...section, items: [] };

      if (section.type === "user") {
        const groups = normalizeUserGroups(section.items);
        groups.sort((a, b) => {
          const aMax = a.tickets[0]?.updated_at ? Number(a.tickets[0].updated_at) : 0;
          const bMax = b.tickets[0]?.updated_at ? Number(b.tickets[0].updated_at) : 0;
          if (bMax !== aMax) return bMax - aMax;
          return getUserDisplayName(a.user).localeCompare(getUserDisplayName(b.user), "fa");
        });
        return { ...section, items: groups, _isUserGroup: true };
      }

      const sorted = [...section.items].sort(
        (a, b) => Number(b.updated_at || 0) - Number(a.updated_at || 0)
      );
      return { ...section, items: sorted };
    });

    if (activeScope !== "all") return processed;

    const sectionOrder = ["user", "title", "message"];
    return [...processed].sort((a, b) => {
      const aIndex = sectionOrder.indexOf(a.type);
      const bIndex = sectionOrder.indexOf(b.type);
      return (aIndex === -1 ? sectionOrder.length : aIndex) - (bIndex === -1 ? sectionOrder.length : bIndex);
    });
  }, [sections, activeScope]);

  const allItemCount = sectionsWithSorted.reduce((sum, s) => {
    if (s._isUserGroup) {
      const ticketCount = countUserSectionTickets(s.items);
      const quickOnlyCount = s.items.filter(
        (group) => group.user?.quick_chat_enabled && !(group.tickets?.length)
      ).length;
      return sum + ticketCount + quickOnlyCount;
    }
    return sum + (s.items?.length || 0);
  }, 0);

  useEffect(() => {
    if (isBrowserOffline()) return;
    setAvatarImages((prev) => {
      const next = { ...prev };
      sectionsWithSorted.forEach((section) => {
        section.items?.forEach((item) => {
          const u = section._isUserGroup ? item.user : (item.owner || item.assignee);
          if (!u?.remote_id || next[u.remote_id] !== undefined) return;
          next[u.remote_id] = getPazireshAvatarUrl(u.remote_id);
        });
      });
      return next;
    });
  }, [sectionsWithSorted]);

  if (error) {
    return <ErrorState message="جستجو انجام نشد." onRetry={onRetry} showRetry={!!onRetry} embedded showBack={false} />;
  }

  if (allItemCount === 0) {
    const trimmedQuery = String(searchQuery || "").trim();
    const isIdle = trimmedQuery.length < 3;

    return (
      <div className="search-results motion-content-enter flex flex-1 flex-col items-center justify-start overflow-y-auto px-4 pb-8 pt-16 text-start">
        <div className="flex w-[min(100%,300px)] flex-col items-center gap-2 text-center">
          <div className="mb-1 flex items-center justify-center text-slate-300" aria-hidden>
            <SearchIcon className="h-12 w-12" />
          </div>
          <p className="m-0 text-center text-[15px] font-medium leading-[1.45] text-slate-900">
            {isIdle ? "جستجو در گفت‌وگوها" : "نتیجه‌ای یافت نشد"}
          </p>
          <p className="m-0 max-w-[260px] text-center text-[13px] leading-normal text-slate-500">
            {isIdle
              ? "نام کاربر، عنوان گفت‌وگو یا متن پیام را وارد کنید (حداقل ۳ حرف)"
              : "عبارت دیگری امتحان کنید یا محدوده جستجو را تغییر دهید"}
          </p>
        </div>
      </div>
    );
  }

  let sectionIndex = 0;

  return (
    <div className="search-results motion-content-enter flex-1 overflow-y-auto pb-2 pt-0 text-start" dir="rtl">
      {sectionsWithSorted.map((section) => {
        if (!section.items?.length) return null;
        const staggerDelay = sectionIndex * 60;
        sectionIndex += 1;

        if (section.type === "user") {
          const groups = section._isUserGroup ? section.items : normalizeUserGroups(section.items);
          const ticketCount = countUserSectionTickets(groups);
          if (!groups.some(userGroupHasSearchContent)) return null;

          return (
            <div
              key={section.type}
              className="motion-search-stagger py-1 pb-0.5 first:pt-0.5"
              style={{ animationDelay: `${staggerDelay}ms` }}
            >
              <SearchSectionHeader
                type={section.type}
                label={section.label}
                count={ticketCount}
              />
              <div className="flex flex-col gap-0.5">
                {groups.map((group) => {
                  const user = group.user;
                  const groupTickets = userGroupToTickets(group, currentUserRemoteId);
                  const hasQuickChat = !!user?.quick_chat_enabled && onOpenQuickChatUser;
                  if (!hasQuickChat && groupTickets.length === 0) return null;

                  const isQuickChatLoading =
                    quickChatBusyUserId != null &&
                    Number(quickChatBusyUserId) === Number(user?.remote_id);

                  return (
                    <div
                      key={user?.remote_id ?? getUserDisplayName(user)}
                      className="flex flex-col"
                    >
                      {hasQuickChat && (
                        <QuickChatNewTicketCard
                          user={user}
                          tickets={group.tickets || []}
                          loading={isQuickChatLoading}
                          onOpen={onOpenQuickChatUser}
                          avatarImages={avatarImages}
                        />
                      )}
                      {groupTickets.length > 0 && (
                        <TicketList
                          tickets={groupTickets}
                          currentTicketId={currentTicketId}
                          onSelectTicket={handleSelect}
                          currentUserRemoteId={currentUserRemoteId}
                          externalAvatarImages={avatarImages}
                          className={RESULTS_CHATS_LIST_CLASS}
                          showWaitingDot={false}
                          partialData
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        }

        const tickets = section.items.map((item) => searchItemToTicket(item));

        return (
          <div
            key={section.type}
            className="motion-search-stagger py-1 first:pt-0.5"
            style={{ animationDelay: `${staggerDelay}ms` }}
          >
            <SearchSectionHeader
              type={section.type}
              label={section.label}
              count={section.items.length}
            />
            <TicketList
              tickets={tickets}
              currentTicketId={currentTicketId}
              onSelectTicket={handleSelect}
              currentUserRemoteId={currentUserRemoteId}
              externalAvatarImages={avatarImages}
              className={RESULTS_CHATS_LIST_CLASS}
              showWaitingDot={false}
              partialData
              highlightQuery={searchQuery}
            />
          </div>
        );
      })}

      {onLoadMore && (loadingMore || canLoadMore) && (
        <div className="flex flex-col items-center gap-2 px-3 pb-3 pt-1.5">
          {loadingMore ? (
            <GlassLoadIndicator label="در حال بارگذاری نتایج" />
          ) : (
            <>
              {loadMoreFailed && <p className="m-0 text-[13px] text-slate-500">ادامه‌ی نتایج بارگذاری نشد.</p>}
              <button type="button" className="inline-flex h-10 cursor-pointer items-center justify-center gap-1 rounded-full border border-slate-200 bg-white px-4 text-sm font-medium text-primary transition-colors active:bg-slate-50 [font-family:inherit]" onClick={onLoadMore}>
                {loadMoreFailed ? null : <ChevronIcon dir="bottom" className="h-2.5 w-1.5" aria-hidden />}
                {loadMoreFailed ? "تلاش دوباره" : "نمایش بیشتر"}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
