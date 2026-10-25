/**
 * ردیفِ «اطلاع‌رسانی پذیرش۲۴» وقتی داخل خودِ لیستِ گفتگو (نه بالای آن) رندر می‌شود — یک
 * ردیفِ ساده و امن، بدون منوی سه‌نقطه/سنجاق/آرشیو/انتخاب که برای این ردیف معنی ندارند.
 * رتبه‌اش در لیست را TicketsSidebar با merge کردن در آرایه‌ی مرتب‌شده تعیین می‌کند — با
 * رسیدن پیام تازه در یک گفتگوی دیگر، همین‌جا به‌طور طبیعی پایین می‌رود.
 */
import { useNavigate } from "../router";
import { formatChatListTime } from "../utils/persianDate.js";
import { formatPreviewForList } from "../utils/chatListPreview.js";
import Paziresh24Logo from "./icons/Paziresh24Logo";
import "./AnnouncementTicketRow.css";

export default function AnnouncementTicketRow({ ticket, isSelected }) {
  const navigate = useNavigate();
  const time = formatChatListTime(ticket.updated_at);
  const preview = formatPreviewForList(ticket.last_message_content || "");
  const unread = Math.max(0, Number(ticket.unread_count) || 0);
  const open = () => navigate("/chats/announcements");

  return (
    <div
      role="button"
      tabIndex={0}
      className={`chats-list__item modern-ticket-item announcement-ticket-item${isSelected ? " selected" : ""}`}
      onClick={open}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          open();
        }
      }}
    >
      <div className="ticket-avatar-wrapper">
        <div className="announcement-ticket-item__avatar" aria-hidden>
          <Paziresh24Logo size={26} />
        </div>
      </div>
      <div className="ticket-content">
        <div className="ticket-header">
          <div className="ticket-title-row">
            <h3 className="ticket-title">
              <span className="ticket-title-text">اطلاع‌رسانی پذیرش۲۴</span>
            </h3>
            <div className="ticket-header-right">
              <span className="ticket-time">{time}</span>
            </div>
          </div>
        </div>
        <div className="announcement-ticket-item__preview-row">
          <span
            className="announcement-ticket-item__preview-text"
            dangerouslySetInnerHTML={{ __html: preview.html || "" }}
          />
          {unread > 0 && (
            <span className="announcement-ticket-item__badge">{unread.toLocaleString("fa-IR")}</span>
          )}
        </div>
      </div>
    </div>
  );
}
