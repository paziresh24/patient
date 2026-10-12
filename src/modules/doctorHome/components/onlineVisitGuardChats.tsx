import { AlertTriangle, ChevronLeft } from 'lucide-react';
import { ds } from '../designSystem/tokens';
import type { OnlineVisitGuardChat } from '../apis/onlineVisit';

/** آستانهٔ گارد بک‌اند: چتِ بیش از این مقدار ساعت بی‌پاسخ، مسیر را بسته است */
const GUARD_HOURS_THRESHOLD = 2;

/** ساعتِ معوقِ خوانا: زیر یک شبانه‌روز «ساعت»، بعدش «روز» — بدون اعشار (نقد دیزاین ۲۰۲۶-۱۰-۰۷) */
export function formatOverdueLabel(hours: number | null | undefined): string {
  const raw = Number(hours ?? 0);
  const value = Number.isFinite(raw) ? Math.max(0, raw) : 0;
  if (value >= 24) {
    const days = Math.max(1, Math.round(value / 24));
    return `${days.toLocaleString('fa-IR')} روز بی‌پاسخ`;
  }
  const roundedHours = Math.max(1, Math.round(value));
  return `${roundedHours.toLocaleString('fa-IR')} ساعت بی‌پاسخ`;
}

const ChevronIcon = () => (
  <ChevronLeft size={16} strokeWidth={1.8} aria-hidden className="shrink-0 text-slate-400" />
);

type OnlineVisitGuardChatsProps = {
  chats: OnlineVisitGuardChat[];
  /** شمارندهٔ رسمی بک‌اند — جمع/تفکیکِ متن از روی همین است، نه chats.length */
  openCount: number;
  onChatClick?: (chat: OnlineVisitGuardChat) => void;
};

/** بدنهٔ شیت «فعال‌سازی ممکن نیست» — لیست چت‌های بی‌پاسخ.
 * هر ردیف کامل لینک است (هدف لمسی ≥۴۸px)؛ ساعت‌ها humanize (روز/ساعت)؛
 * بیمارِ بی‌نام «بدون نام» — پورتِ وفادار از OnlineVisitGuardChats نلسون‌فرانت. */
export const OnlineVisitGuardChats = ({ chats, openCount, onChatClick }: OnlineVisitGuardChatsProps) => (
  <div dir="rtl" className="pb-6">
    <p className={ds.type.caption}>
      {openCount === 1
        ? 'این چت بیش از ۲ ساعت بی‌پاسخ مانده است. لطفاً ابتدا پاسخ دهید، سپس سوییچ را فعال کنید:'
        : 'این چت‌ها بیش از ۲ ساعت بی‌پاسخ مانده است. لطفاً ابتدا پاسخ دهید، سپس سوییچ را فعال کنید:'}
    </p>

    <ul className="mt-3 space-y-2">
      {chats.map(chat => {
        const patientLabel = chat.patient_name ?? 'بدون نام';
        // مقایسهٔ آستانه روی مقدار خام — گردکردن فقط داخل formatOverdueLabel برای نمایش
        const overdueRaw = Number(chat.hours_overdue ?? 0);
        const isFresh = overdueRaw <= GUARD_HOURS_THRESHOLD;
        return (
          <li key={chat.ticket_id}>
            <a
              className="flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-start transition-colors hover:border-slate-300 hover:bg-slate-50"
              href={chat.chat_url}
              target="_blank"
              rel="noreferrer"
              aria-label={`رفتن به چت — ${patientLabel}`}
              onClick={() => onChatClick?.(chat)}
            >
              <span className={ds.type.cardTitle}>{patientLabel}</span>
              <span className="flex shrink-0 items-center gap-1.5">
                <span
                  data-overdue-chip={isFresh ? 'fresh' : 'overdue'}
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] leading-5 ${
                    isFresh ? 'border-slate-200 bg-slate-50 text-slate-500' : 'border-amber-200 bg-amber-50 text-amber-700'
                  }`}
                >
                  {!isFresh && <AlertTriangle size={12} strokeWidth={1.8} aria-hidden />}
                  {formatOverdueLabel(chat.hours_overdue)}
                </span>
                <ChevronIcon />
              </span>
            </a>
          </li>
        );
      })}
    </ul>
  </div>
);
