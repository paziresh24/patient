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
import "./SearchResults.css";
import "./ChatsList.css";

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

function SearchSectionHeader({ type, label, count }) {
  const meta = SECTION_META[type];
  return (
    <h3 className={`search-results__section-header search-results__section-header--${type}`}>
      <span className="search-results__section-header-icon" aria-hidden>
        {meta?.icon ?? SECTION_META.message.icon}
      </span>
      <span className="search-results__section-header-label">{label}</span>
      {count > 0 && (
        <span className="search-results__section-header-count">{count}</span>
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
    <div className="ticket-avatar-wrap">
      <UserAvatar
        remoteId={user.remote_id}
        fullName={getUserDisplayName(user)}
        avatarUrl={url}
        className="ticket-avatar"
        style={{ fontSize: 15 }}
      />
    </div>
  );
}

function QuickChatNewTicketCard({ user, tickets, loading, onOpen, avatarImages }) {
  const name = getUserDisplayName(user);

  return (
    <div className="chats-list search-results__chats-list">
      <div
        role="button"
        tabIndex={loading ? -1 : 0}
        className="chats-list__item modern-ticket-item search-results__new-chat-item"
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
        <div className="ticket-avatar-wrapper">
          <SearchListUserAvatar
            user={user}
            avatarImages={avatarImages}
          />
        </div>
        <div className="ticket-content">
          <div className="ticket-header">
            <div className="ticket-title-row">
              <h3 className="ticket-title">
                <span className="ticket-title-text">گفتگوی سریع</span>
              </h3>
              <div className="ticket-header-right">
                <span className="search-user-group__chat-btn search-results__new-chat-cta" aria-hidden="true">
                  {loading ? (
                    <span className="search-user-group__chat-btn-spinner" />
                  ) : (
                    <QuickChatIcon size={14} />
                  )}
                  <span className="search-user-group__chat-btn-label">
                    {loading ? "بررسی..." : "گفتگوی سریع"}
                  </span>
                </span>
              </div>
            </div>
          </div>
          <div className="ticket-preview-text">
            <span className="ticket-people-wrap">
              <span className="ticket-people-text">{name}</span>
              <span className="ticket-people-sep" aria-hidden="true">
                ·
              </span>
            </span>
            <div className="ticket-preview-text__clip">
              <span className="ticket-preview-text-content">شروع گفتگوی سریع با این شخص</span>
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
      <div className="search-results search-results--empty motion-content-enter">
        <div className="search-results__empty-card">
          <div className="search-results__empty-icon" aria-hidden>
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
          <p className="search-results__empty-message">
            {isIdle ? "جستجو در گفتگوها" : "نتیجه‌ای یافت نشد"}
          </p>
          <p className="search-results__empty-hint">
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
    <div className="search-results search-results--rtl motion-content-enter" dir="rtl">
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
              className="search-results__section search-results__section--users motion-search-stagger"
              style={{ animationDelay: `${staggerDelay}ms` }}
            >
              <SearchSectionHeader
                type={section.type}
                label={section.label}
                count={ticketCount}
              />
              <div className="search-results__user-blocks">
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
                      className="search-results__user-block"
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
                          className="search-results__chats-list chats-list"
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
            className="search-results__section motion-search-stagger"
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
              className="search-results__chats-list chats-list"
            />
          </div>
        );
      })}

      {onLoadMore && (loadingMore || canLoadMore) && (
        <div className="search-results__load-more-wrap">
          {loadingMore ? (
            <GlassLoadIndicator size="sm" label="در حال بارگذاری نتایج" />
          ) : (
            <button type="button" className="search-results__load-more-btn" onClick={onLoadMore}>
              <span className="search-results__load-more-icon" aria-hidden>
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
