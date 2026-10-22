import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { fetchTicketsWithPerson } from "../utils/fetchTicketsWithPerson";
import { formatPersianDateSmart } from "../utils/persianDate";
import { toPersianDigits } from "../utils/persianDate";
import { getChatListPreviewPlainText } from "../utils/chatListPreview";
import cn from "@/common/utils/classNames";
import ChatIcon from "@/common/components/icons/chat";

const CARD_CLASS =
  "overflow-hidden rounded-2xl border border-slate-200 bg-white";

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
        <span className="text-sm font-medium text-primary">گفتگوهای مشترک</span>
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
          <div className="mb-1 flex size-[54px] items-center justify-center rounded-full bg-primary/10 text-primary" aria-hidden>
            <ChatIcon className="h-7 w-7" />
          </div>
          <p className="m-0 text-[15px] font-medium text-slate-900">گفتگوی مشترکی ندارید</p>
        </div>
      ) : (
        <div className="flex flex-col divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white">
          {tickets.map((ticket) => {
            const isActive =
              currentTicketId != null && Number(currentTicketId) === Number(ticket.id);
            const timeLabel = formatPersianDateSmart(ticket.updated_at || ticket.created_at);
            return (
              <button
                key={ticket.id}
                type="button"
                className={cn(
                  "flex w-full cursor-pointer items-start gap-2.5 border-0 px-4 py-3 text-start transition-colors duration-150 [font-family:inherit] active:bg-slate-50",
                  isActive ? "bg-primary/[0.06]" : "bg-white"
                )}
                onClick={() => handleSelect(ticket.id)}
              >
                <div className="flex min-w-0 flex-1 flex-col gap-[3px]">
                  <span className="truncate text-[15px] font-medium text-slate-900">{getTicketTitle(ticket)}</span>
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
