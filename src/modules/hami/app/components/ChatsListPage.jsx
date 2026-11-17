import { useEffect } from "react";
import { PenSquare } from "lucide-react";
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
/** support: the way to a new request, always in reach: a labelled floating button, above the bottom bar */
function NewRequestButton() {
  const navigate = useNavigate();
  return (
    <button
      type="button"
      onClick={() => navigate("/chats/new")}
      className="absolute end-4 z-20 flex h-14 cursor-pointer items-center gap-2 rounded-full border-0 bg-primary ps-5 pe-6 text-[15px] font-medium text-white shadow-[0_6px_20px_rgba(56,97,251,0.38)] transition active:scale-[0.97] active:opacity-90"
      style={{ bottom: "calc(var(--hami-bottom-inset, 0px) + 20px)" }}
    >
      <PenSquare size={20} strokeWidth={2} aria-hidden />
      درخواست جدید
    </button>
  );
}

export default function ChatsListPage() {
  const { setHasAssigneeTicket } = useDoctorProfile();

  useEffect(() => {
    setDocumentTitle(CHATS_LIST_PAGE_TITLE);
  }, []);

  return (
    <div className={CHAT_PAGE_LIST_CLASS} dir="rtl">
      <TicketsSidebar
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
