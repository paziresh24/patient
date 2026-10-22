/**
 * SearchResults – نمایش نتایج یکپارچه جستجو
 * بخش کاربران: گفتگوهای هر شخص به‌صورت کارت‌های لیست تیکت (بدون هدر نام کاربر)
 */

import { useState, useEffect, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import UserAvatar from "./UserAvatar";
import QuickChatIcon from "./QuickChatIcon";
import ChatsList, { ChatsListWithoutRouter } from "./ChatsList";
import GlassLoadIndicator from "./GlassLoadIndicator";
import { isBrowserOffline } from "../utils/offline";
import { getPazireshAvatarUrl } from "../utils/pazireshAvatarUrl";
import cn from "@/common/utils/classNames";

const SECTION_META = {
  user: {
    icon: (
      <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
      </svg>
    ),
  },
  title: {
    icon: (
      <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M4 6h16M4 12h10M4 18h14" />
      </svg>
    ),
  },
  message: {
    icon: (
      <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
      </svg>
    ),
  },
};

const SECTION_TONE = {
  user: { bar: "before:bg-primary", count: "border-primary/15 bg-primary/10 text-primary" },
  title: { bar: "before:bg-indigo-500", count: "border-indigo-500/15 bg-indigo-500/10 text-indigo-500" },
  message: { bar: "before:bg-sky-500", count: "border-sky-500/15 bg-sky-500/10 text-sky-600" },
};

/** ChatsList look inside search results: compact rows (CSS vars + descendants of the ChatsList markup). */
const RESULTS_CHATS_LIST_CLASS = cn(
  "flex w-full flex-col items-stretch p-0",
  "[--chat-list-avatar-size:38px] [--chat-list-avatar-dual-width:57px] [--chat-list-item-pad-y:7px] [--chat-list-item-pad-x:9px]",
  "[--chat-list-item-gap:8px] [--chat-list-content-gap:1px] [--chat-list-actions-size:28px] [--chat-list-time-width:4.1em]",
  "[--chat-list-island-radius:14px] [--chat-list-island-gap:4px] [--chat-list-island-margin-x:10px]",
  "[&_.chats-list__item.modern-ticket-item]:min-h-12 [&_.chats-list__item.modern-ticket-item::before]:bottom-1.5 [&_.chats-list__item.modern-ticket-item::before]:top-1.5",
  "[&_.ticket-title]:text-[11px] [&_.ticket-title]:leading-[1.2] [&_.ticket-time]:text-[10px]",
  "[&_.ticket-preview-text]:min-h-[1.2em] [&_.ticket-preview-text]:gap-1 [&_.ticket-preview-text]:text-[10px]",
  "[&_.ticket-people-wrap]:inline-flex [&_.ticket-people-wrap]:min-w-0 [&_.ticket-people-wrap]:max-w-[min(50%,108px)] [&_.ticket-people-wrap]:shrink-0 [&_.ticket-people-wrap]:items-center",
  "[&_.ticket-people-text]:min-w-0 [&_.ticket-people-text]:overflow-hidden [&_.ticket-people-text]:text-ellipsis [&_.ticket-people-text]:whitespace-nowrap [&_.ticket-people-text]:border-none [&_.ticket-people-text]:bg-none [&_.ticket-people-text]:p-0 [&_.ticket-people-text]:text-[10px] [&_.ticket-people-text]:font-medium [&_.ticket-people-text]:text-slate-500",
  "[&_.ticket-people-sep]:mx-1 [&_.ticket-people-sep]:shrink-0 [&_.ticket-people-sep]:select-none [&_.ticket-people-sep]:text-[10px] [&_.ticket-people-sep]:leading-none [&_.ticket-people-sep]:text-slate-400",
  "[&_.ticket-pin-indicator_svg]:size-[11px] [&_.chat-page-indicator--list]:p-0"
);

const GLASS_CARD_CLASS =
  "border border-white/50 bg-white/90 shadow-card backdrop-blur-[14px]";

function SearchSectionHeader({ type, label, count }) {
  const meta = SECTION_META[type];
  const tone = SECTION_TONE[type] || SECTION_TONE.user;
  return (
    <h3
      className={cn(
        "relative mx-1.5 mb-[5px] mt-0 flex items-center justify-start gap-[5px] border-b border-slate-400/20 pb-1 ps-2 text-start text-[0.625rem] font-extrabold text-slate-400 min-[361px]:mx-2 min-[421px]:mx-2.5 min-[421px]:pb-[5px]",
        "before:absolute before:bottom-1.5 before:start-0 before:top-px before:w-[3px] before:rounded-full before:content-['']",
        tone.bar
      )}
    >
      <span className="inline-flex shrink-0 items-center justify-center text-inherit opacity-90 [&_svg]:size-3" aria-hidden>
        {meta?.icon ?? SECTION_META.message.icon}
      </span>
      <span className="min-w-0 flex-1 tracking-[0.01em] text-slate-500">{label}</span>
      {count > 0 && (
        <span
          className={cn(
            "inline-flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full border px-1 text-[0.5625rem] font-extrabold",
            tone.count
          )}
        >
          {count}
        </span>
      )}
    </h3>
  );
}

function getTicketTitle(ticket) {
  return ticket?.title || `گفتگو #${ticket?.id ?? ""}`;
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
        className="size-[38px]"
        style={{ fontSize: 15 }}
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
        className="group mx-2.5 flex min-h-12 cursor-pointer items-center gap-2 rounded-[14px] border border-primary/20 bg-blue-50 px-[9px] py-[7px] text-start font-[inherit] [-webkit-tap-highlight-color:transparent] hover:bg-blue-100/70 hover:shadow-[0_4px_14px_rgba(56,97,251,0.1)] aria-disabled:pointer-events-none aria-disabled:cursor-wait aria-disabled:opacity-75"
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
        aria-label={`گفتگوی سریع با ${name}`}
      >
        <div className="shrink-0">
          <SearchListUserAvatar
            user={user}
            avatarImages={avatarImages}
          />
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-px">
          <div className="flex items-center justify-between gap-2">
            <h3 className="m-0 min-w-0 flex-1 truncate text-[11px] font-bold leading-[1.2] text-slate-800">
              گفتگوی سریع
            </h3>
            <span
              className="pointer-events-none inline-flex shrink-0 items-center gap-[3px] whitespace-nowrap rounded-full border border-white/20 bg-gradient-to-br from-[#4f73fc] to-primary px-[9px] py-1 text-[0.6875rem] font-bold text-white shadow-[0_2px_8px_rgba(56,97,251,0.32)] group-aria-disabled:opacity-85 max-[420px]:px-2 max-[420px]:py-1.5"
              aria-hidden="true"
            >
              {loading ? (
                <span className="size-3.5 animate-spin rounded-full border-2 border-white/35 border-t-white [animation-duration:0.7s]" />
              ) : (
                <QuickChatIcon size={14} />
              )}
              <span className="leading-none">{loading ? "بررسی..." : "گفتگوی سریع"}</span>
            </span>
          </div>
          <div className="flex min-h-[1.2em] items-center gap-1 text-[10px] text-slate-500">
            <span className="inline-flex max-w-[min(50%,108px)] min-w-0 shrink-0 items-center">
              <span className="min-w-0 truncate text-[10px] font-medium text-slate-500">{name}</span>
              <span className="mx-1 shrink-0 select-none text-[10px] leading-none text-slate-400" aria-hidden="true">
                ·
              </span>
            </span>
            <div className="min-w-0 flex-1 overflow-hidden">
              <span className="block truncate">شروع گفتگوی سریع با این شخص</span>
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

  if (allItemCount === 0) {
    const trimmedQuery = String(searchQuery || "").trim();
    const isIdle = trimmedQuery.length < 3;

    return (
      <div className="search-results motion-content-enter flex flex-1 flex-col items-center justify-center overflow-y-auto px-2.5 pb-[22px] pt-4 text-start min-[421px]:px-3 min-[421px]:pb-7 min-[421px]:pt-5">
        <div className={cn(GLASS_CARD_CLASS, "flex w-[min(100%,280px)] flex-col items-center gap-1.5 rounded-[18px] px-3.5 py-4 text-center min-[421px]:px-4 min-[421px]:py-[18px]")}>
          <div className="mb-0.5 flex size-[52px] items-center justify-center rounded-2xl border border-white/45 bg-white/40 text-primary" aria-hidden>
            {isIdle ? (
              <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.35-4.35" />
              </svg>
            ) : (
              <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.35-4.35" />
                <line x1="8" y1="11" x2="14" y2="11" />
              </svg>
            )}
          </div>
          <p className="m-0 text-center text-sm font-extrabold leading-[1.45] text-slate-900">
            {isIdle ? "جستجو در گفتگوها" : "نتیجه‌ای یافت نشد"}
          </p>
          <p className="m-0 max-w-[240px] text-center text-xs font-medium leading-normal text-slate-500">
            {isIdle
              ? "نام کاربر، عنوان گفتگو یا متن پیام را وارد کنید (حداقل ۳ حرف)"
              : "عبارت دیگری امتحان کنید یا محدوده جستجو را تغییر دهید"}
          </p>
        </div>
      </div>
    );
  }

  let sectionIndex = 0;

  return (
    <div className="search-results motion-content-enter flex-1 overflow-y-auto pb-1.5 pt-0 text-start min-[421px]:pb-2 min-[421px]:pt-0.5" dir="rtl">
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
            />
          </div>
        );
      })}

      {onLoadMore && (loadingMore || canLoadMore) && (
        <div className="flex justify-center px-3 pb-3 pt-1.5">
          {loadingMore ? (
            <GlassLoadIndicator size="sm" label="در حال بارگذاری نتایج" />
          ) : (
            <button type="button" className={cn(GLASS_CARD_CLASS, "inline-flex items-center justify-center gap-[5px] rounded-full px-3.5 py-[7px] text-xs font-bold text-primary shadow-[0_2px_10px_rgba(56,97,251,0.08)] backdrop-blur-[10px] transition duration-150 hover:-translate-y-px hover:brightness-[1.03] active:scale-[0.98]")} onClick={onLoadMore}>
              <span className="inline-flex" aria-hidden>
                <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <polyline points="6 9 12 15 18 9" />
                </svg>
              </span>
              نمایش بیشتر
            </button>
          )}
        </div>
      )}
    </div>
  );
}
