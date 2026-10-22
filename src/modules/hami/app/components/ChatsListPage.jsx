import { useEffect } from "react";
import { useDoctorProfile } from "../context/DoctorProfileContext";
import { CHATS_LIST_PAGE_TITLE, setDocumentTitle } from "../utils/pageTitle";
import TicketsSidebar from "./TicketsSidebar";
import cn from "@/common/utils/classNames";
// shared wallpaper tokens (.chats-shell__wallpaper, .chat-page--list); move to the shared css registry, then drop this line
import "../styles/messenger-wallpaper.css";

// قاعده‌های پایه‌ی .chat-page از ChatPage.css (--chat-glass-radius، ارتفاع viewport، رنگ متن)
const CHAT_PAGE_LIST_CLASS = cn(
  "chat-page chat-page--list relative h-[var(--viewport-height,100dvh)] overflow-hidden !bg-none !bg-slate-100 text-slate-900 [--chat-glass-radius:22px] [font-family:inherit]"
);

// صفحه تمام‌صفحه‌ی لیست گفتگوها برای مسیرهای / و /chats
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
    </div>
  );
}
