import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { fetchTicketsWithPerson } from "../utils/fetchTicketsWithPerson";
import { formatPersianDateSmart } from "../utils/persianDate";
import { toPersianDigits } from "../utils/persianDate";
import { getChatListPreviewPlainText } from "../utils/chatListPreview";
import cn from "@/common/utils/classNames";

const CARD_CLASS =
  "overflow-hidden rounded-[18px] border border-white/50 bg-white/90 shadow-card backdrop-blur-[12px]";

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
    <section className="flex flex-col gap-2" aria-label="گفتگوهای مشترک">
      <header className="flex items-center justify-between gap-2 px-1 pb-0 pt-0.5">
        <span className="text-[0.82rem] font-bold text-slate-500">گفتگوهای مشترک</span>
        {!loading && (
          <span
            className={cn(
              "inline-flex h-[22px] min-w-[22px] items-center justify-center rounded-full px-[7px] text-[0.72rem] font-bold",
              hasTickets ? "bg-primary/10 text-primary" : "bg-slate-400/15 text-slate-400"
            )}
          >
            {toPersianDigits(tickets.length)}
          </span>
        )}
      </header>

      {loading ? (
        <div className={cn(CARD_CLASS, "flex items-center justify-center gap-2.5 px-4 py-[22px] text-[0.85rem] text-slate-400")}>
          <span className="size-2 animate-pulse rounded-full bg-primary" aria-hidden />
          <span>در حال بارگذاری گفتگوهای مشترک...</span>
        </div>
      ) : !hasTickets ? (
        <div className={cn(CARD_CLASS, "flex flex-col items-center justify-center gap-1.5 px-[22px] pb-[26px] pt-7 text-center")}>
          <div className="mb-1 flex size-[54px] items-center justify-center rounded-full border border-primary/10 bg-gradient-to-br from-primary/15 to-primary/5 text-primary" aria-hidden>
            <SharedChatsEmptyIcon />
          </div>
          <p className="m-0 text-[0.94rem] font-bold text-slate-800">گفتگوی مشترکی ندارید</p>
        </div>
      ) : (
        <div className="flex flex-col gap-1.5">
          {tickets.map((ticket) => {
            const isActive =
              currentTicketId != null && Number(currentTicketId) === Number(ticket.id);
            const timeLabel = formatPersianDateSmart(ticket.updated_at || ticket.created_at);
            return (
              <button
                key={ticket.id}
                type="button"
                className={cn(
                  "flex w-full cursor-pointer items-start gap-2.5 rounded-2xl border px-3.5 py-3 text-start backdrop-blur-[10px] transition duration-150 active:scale-[0.995]",
                  isActive
                    ? "border-primary/20 bg-blue-100/90 shadow-[0_2px_14px_rgba(56,97,251,0.12)]"
                    : "border-white/40 bg-white/80 shadow-[0_2px_10px_rgba(15,23,42,0.05)] hover:bg-white/90 hover:shadow-[0_4px_14px_rgba(15,23,42,0.07)]"
                )}
                onClick={() => handleSelect(ticket.id)}
              >
                <div className="flex min-w-0 flex-1 flex-col gap-[3px]">
                  <span className="truncate text-[0.92rem] font-bold text-slate-800">{getTicketTitle(ticket)}</span>
                  <span className="truncate text-[0.8rem] leading-[1.45] text-slate-500">{getTicketPreview(ticket)}</span>
                </div>
                {timeLabel ? (
                  <span className="shrink-0 whitespace-nowrap pt-0.5 text-[0.72rem] text-slate-400">{timeLabel}</span>
                ) : null}
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
