import classNames from '@/common/utils/classNames';
import { AlertTriangle, ChevronLeft } from 'lucide-react';
import type { OnlineVisitGuardChat } from '../../../apis/myPatients';
import { t, tf } from '../messages';
import { toPersianNumber } from '../utils/dates';
import { ConfirmDialog } from './ui';

const GUARD_HOURS_THRESHOLD = 2;

export type GuardBlocked = { openCount: number; chats: OnlineVisitGuardChat[] };

const formatOverdue = (hours: number | null | undefined): string => {
  const value = Math.max(0, Number(hours ?? 0));
  if (value >= 24) return tf('onlineToggle', 'guardOverdueDays', { count: toPersianNumber(Math.max(1, Math.round(value / 24))) });
  return tf('onlineToggle', 'guardOverdueHours', { count: toPersianNumber(Math.max(1, Math.round(value))) });
};

/**
 * Enabling online visits is blocked while patients wait for an answer: lists those chats (nelson OvGuardSheet).
 * nelson order: header = warning icon + title … ✕, then the lead sentence, then one full-row link per chat (name … chip ›).
 */
export const OvGuardDialog = ({ blocked, onDismiss }: { blocked: GuardBlocked | null; onDismiss: () => void }) => (
  <ConfirmDialog
    open={blocked !== null}
    title={t('onlineToggle', 'guardBlockedTitle')}
    titleIcon={<AlertTriangle size={20} strokeWidth={1.8} className="shrink-0 text-amber-500" aria-hidden />}
    showClose
    onDismiss={onDismiss}
  >
    <p className="text-[13.5px] leading-7 text-[#767c86]">
      {blocked?.openCount === 1 ? t('onlineToggle', 'guardBlockedBodyOne') : t('onlineToggle', 'guardBlockedBody')}
    </p>
    <ul className="mt-2 flex flex-col gap-1.5">
      {(blocked?.chats ?? []).map(chat => {
        const overdue = Number(chat.hours_overdue ?? 0);
        const name = chat.patient_name ?? t('onlineToggle', 'guardUnknownPatient');
        return (
          <li key={chat.ticket_id}>
            <a
              href={chat.chat_url}
              target="_blank"
              rel="noreferrer"
              aria-label={`${t('onlineToggle', 'guardOpenChat')} — ${name}`}
              className="flex min-h-[48px] items-center justify-between gap-2 rounded-xl bg-gray-100 px-3 py-2 active:bg-black/[0.08]"
            >
              <span className="min-w-0 break-words text-[14px] font-medium text-[#222]">{name}</span>
              <span className="flex shrink-0 items-center gap-1.5">
                <span
                  className={classNames(
                    'rounded-full px-2.5 py-0.5 text-[11.5px]',
                    overdue > GUARD_HOURS_THRESHOLD ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-700',
                  )}
                >
                  {formatOverdue(chat.hours_overdue)}
                </span>
                <ChevronLeft size={16} strokeWidth={1.8} className="text-[#b0b0b0]" aria-hidden />
              </span>
            </a>
          </li>
        );
      })}
    </ul>
  </ConfirmDialog>
);
