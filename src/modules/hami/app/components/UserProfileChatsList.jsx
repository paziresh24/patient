import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { fetchTicketsWithPerson } from "../utils/fetchTicketsWithPerson";
import { formatPersianDateSmart } from "../utils/persianDate";
import { toPersianDigits } from "../utils/persianDate";
import { getChatListPreviewPlainText } from "../utils/chatListPreview";

function getTicketTitle(ticket) {
  return ticket?.title?.trim() || `گفتگو #${ticket.id}`;
}

function getTicketPreview(ticket) {
  const raw = ticket?.last_message_content || ticket?.first_message_content || "";
  const text = getChatListPreviewPlainText(raw, 72);
  if (text) return text;
  if (ticket?.last_message_attachment) return "پیوست";
  return "بدون پیام";
}

function SharedChatsEmptyIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="26"
      height="26"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
      <path d="M8 10h.01" />
      <path d="M12 10h.01" />
      <path d="M16 10h.01" />
    </svg>
  );
}

export default function UserProfileChatsList({
  personRemoteId,
  currentTicketId = null,
  onClose,
  onTicketsLoaded,
}) {
  const navigate = useNavigate();
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (personRemoteId == null) {
      setTickets([]);
      setLoading(false);
      onTicketsLoaded?.([]);
      return undefined;
    }

    let cancelled = false;
    setLoading(true);
    fetchTicketsWithPerson(personRemoteId)
      .then((list) => {
        if (!cancelled) {
          const next = Array.isArray(list) ? list : [];
          setTickets(next);
          onTicketsLoaded?.(next);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setTickets([]);
          onTicketsLoaded?.([]);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [personRemoteId, onTicketsLoaded]);

  const handleSelect = (ticketId) => {
    navigate(`/chats/${ticketId}`);
    onClose?.();
  };

  const hasTickets = tickets.length > 0;

  return (
    <section className="user-profile-card__chats-group" aria-label="گفتگوهای مشترک">
      <header className="user-profile-card__group-header">
        <span className="user-profile-card__group-title">گفتگوهای مشترک</span>
        {!loading && (
          <span
            className={`user-profile-card__group-count${
              !hasTickets ? " user-profile-card__group-count--muted" : ""
            }`}
          >
            {toPersianDigits(tickets.length)}
          </span>
        )}
      </header>

      {loading ? (
        <div className="user-profile-card__chats-card user-profile-card__chats-card--loading">
          <span className="profile-page__loading-dot" aria-hidden />
          <span>در حال بارگذاری گفتگوهای مشترک...</span>
        </div>
      ) : !hasTickets ? (
        <div className="user-profile-card__chats-card user-profile-card__chats-card--empty">
          <div className="user-profile-card__chats-empty-icon" aria-hidden>
            <SharedChatsEmptyIcon />
          </div>
          <p className="user-profile-card__chats-empty-title">گفتگوی مشترکی ندارید</p>
        </div>
      ) : (
        <div className="user-profile-card__chats-list">
          {tickets.map((ticket) => {
            const isActive =
              currentTicketId != null && Number(currentTicketId) === Number(ticket.id);
            const timeLabel = formatPersianDateSmart(ticket.updated_at || ticket.created_at);
            return (
              <button
                key={ticket.id}
                type="button"
                className={`user-profile-card__chat-row${isActive ? " is-active" : ""}`}
                onClick={() => handleSelect(ticket.id)}
              >
                <div className="user-profile-card__chat-main">
                  <span className="user-profile-card__chat-title">{getTicketTitle(ticket)}</span>
                  <span className="user-profile-card__chat-preview">{getTicketPreview(ticket)}</span>
                </div>
                {timeLabel ? (
                  <span className="user-profile-card__chat-time">{timeLabel}</span>
                ) : null}
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
