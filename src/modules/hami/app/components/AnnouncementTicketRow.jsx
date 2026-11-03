/**
 * ردیفِ «اطلاع‌رسانی پذیرش۲۴» وقتی داخل خودِ لیستِ گفت‌وگو (نه بالای آن) رندر می‌شود — یک
 * ردیفِ ساده و امن، بدون منوی سه‌نقطه/سنجاق/آرشیو/انتخاب که برای این ردیف معنی ندارند.
 * رتبه‌اش در لیست را TicketsSidebar با merge کردن در آرایه‌ی مرتب‌شده تعیین می‌کند — با
 * رسیدن پیام تازه در یک گفت‌وگوی دیگر، همین‌جا به‌طور طبیعی پایین می‌رود.
 * همان قالب ردیف‌های گفت‌وگو (rowClassName و previewClassName از ChatsList می‌آید).
 */
import cn from "@/common/utils/classNames";
import { useMatch, useNavigate } from "../router";
import { formatChatListTime } from "../utils/persianDate.js";
import { formatPreviewForList } from "../utils/chatListPreview.js";
import Paziresh24Logo from "./icons/Paziresh24Logo";

export default function AnnouncementTicketRow({ ticket, rowClassName, previewClassName, disabled = false }) {
  const navigate = useNavigate();
  // مثل گفت‌وگوهای دیگر: وقتی همین صفحه باز است، ردیف در لیست انتخاب‌شده دیده شود.
  const isSelected = !!useMatch("/chats/announcements/*");
  const time = formatChatListTime(ticket.updated_at);
  const preview = formatPreviewForList(ticket.last_message_content || "");
  const unread = Math.max(0, Number(ticket.unread_count) || 0);
  const open = () => navigate("/chats/announcements");

  return (
    <div
      role="button"
      tabIndex={0}
      data-chat-row
      data-ticket-row-id={ticket.id}
      aria-disabled={disabled || undefined}
      className={cn(
        rowClassName,
        isSelected ? "bg-primary/[0.06]" : "bg-white [@media(hover:hover)]:hover:bg-slate-50",
        // در حالت انتخاب این ردیف انتخاب‌شدنی نیست و نباید از فهرست بیرون ببرد
        disabled && "pointer-events-none"
      )}
      onClick={open}
      onKeyDown={(e) => {
        if (!disabled && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          open();
        }
      }}
    >
      <div
        className="flex size-[var(--chat-list-avatar-size,52px)] shrink-0 items-center justify-center rounded-full border border-primary/15 bg-white"
        aria-hidden
      >
        <Paziresh24Logo size={28} />
      </div>
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-[var(--chat-list-content-gap,2px)]">
        <div className="flex items-center justify-between gap-2">
          <h3 className="m-0 min-w-0 flex-1 truncate text-[14px] font-semibold leading-5 text-slate-900">اطلاع‌رسانی پذیرش۲۴</h3>
          <span className="flex-none whitespace-nowrap text-[11px] font-normal leading-5 text-slate-400 [font-feature-settings:'ss02']">{time}</span>
        </div>
        <div className="flex min-h-5 w-full min-w-0 items-center gap-1.5 text-[13px] font-normal leading-5 text-slate-500">
          <span className={previewClassName} dangerouslySetInnerHTML={{ __html: preview.html || "" }} />
          {unread > 0 && (
            <span className="ms-auto inline-flex h-[22px] min-w-[22px] shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-[13px] font-semibold leading-none text-white [font-feature-settings:'ss02']">
              {unread.toLocaleString("fa-IR")}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
