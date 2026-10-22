import { useEffect } from "react";
import { useDoctorProfile } from "../context/DoctorProfileContext";
import { CHATS_LIST_PAGE_TITLE, setDocumentTitle } from "../utils/pageTitle";
import TicketsSidebar from "./TicketsSidebar";
import "./ChatPage.css";

// صفحه تمام‌صفحه‌ی لیست گفتگوها برای مسیرهای / و /chats
export default function ChatsListPage() {
  const { setHasAssigneeTicket } = useDoctorProfile();

  useEffect(() => {
    setDocumentTitle(CHATS_LIST_PAGE_TITLE);
  }, []);

  return (
    <div className="chat-page chat-page--list" dir="rtl">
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
