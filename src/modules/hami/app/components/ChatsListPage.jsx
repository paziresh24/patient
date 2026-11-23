import { useCallback, useEffect } from "react";
import { Plus } from "lucide-react";
import { isSupportMode } from "../support/mode";
import { useNavigate } from "../router";
import { useDoctorProfile } from "../context/DoctorProfileContext";
import { CHATS_LIST_PAGE_TITLE, setDocumentTitle } from "../utils/pageTitle";
import TicketsSidebar from "./TicketsSidebar";
import cn from "@/common/utils/classNames";
// shared wallpaper tokens (.chats-shell__wallpaper, .chat-page--list); move to the shared css registry, then drop this line

// قاعده‌های پایه‌ی .chat-page از ChatPage.css (--chat-glass-radius، ارتفاع viewport، رنگ متن)
const CHAT_PAGE_LIST_CLASS = cn(
  "chat-page chat-page--list relative h-[var(--viewport-height,100dvh)] overflow-hidden !bg-none !bg-slate-100 text-slate-900 [--chat-glass-radius:22px] [font-family:inherit]"
);

// صفحه تمام‌صفحه‌ی لیست گفت‌وگوها برای مسیرهای / و /chats
/** support: the way to a new request, always in reach: a labelled floating button, above the bottom bar.
 * No press effect of its own: Hami's button press (.hami-root button:active, scale) is the only one, a second
 * one on top of it made the button jump when tapped. */
function NewRequestButton() {
  const navigate = useNavigate();
  return (
    <button
      type="button"
      onClick={() => navigate("/chats/new")}
      className="absolute left-1/2 z-20 flex h-14 -translate-x-1/2 cursor-pointer items-center gap-2 whitespace-nowrap rounded-full border-0 bg-primary ps-5 pe-6 text-[15px] font-medium text-white shadow-[0_6px_20px_rgba(56,97,251,0.38)]"
      style={{ bottom: "calc(var(--hami-bottom-inset, 0px) + 20px)" }}
    >
      <Plus size={22} strokeWidth={2.2} aria-hidden />
      درخواست جدید
    </button>
  );
}

// Once per page load: whoever comes to support with no open request goes straight to filing one.
// Later visits to the list in the same load (back from a request, or from the form) stay on the list.
let supportEntryDecided = false;

export default function ChatsListPage() {
  const { setHasAssigneeTicket } = useDoctorProfile();

  useEffect(() => {
    setDocumentTitle(CHATS_LIST_PAGE_TITLE);
  }, []);

  const navigate = useNavigate();
  const handleServerListLoaded = useCallback(
    (tickets) => {
      if (!isSupportMode() || supportEntryDecided) return;
      supportEntryDecided = true;
      const hasOpen = Array.isArray(tickets) && tickets.some((t) => Number(t?.ticket_status) !== 5);
      if (!hasOpen) navigate("/chats/new", { replace: true });
    },
    [navigate]
  );

  return (
    <div className={CHAT_PAGE_LIST_CLASS} dir="rtl">
      <TicketsSidebar
        onServerListLoaded={handleServerListLoaded}
        isOpen
        onClose={null}
        currentTicketId={null}
        mode="fullpage"
        onHasAssigneeTicketChange={setHasAssigneeTicket}
      />
      {isSupportMode() && <NewRequestButton />}
    </div>
  );
}
