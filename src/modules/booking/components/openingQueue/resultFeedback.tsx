import { sendOpeningQueueFeedback, type OpeningQueueTicket } from '@/common/apis/services/booking/openingQueue';
import classNames from '@/common/utils/classNames';
import { useState } from 'react';

/**
 * One line after the result (owner 2026-11-24, from Mr. Ghane's evaluation of the queue: «آیا کسی ناراحت شد؟»). It asks
 * about the way the turns were given (registering, then the result), not about «the booking»: it must make sense to a
 * patient who got no turn too (owner: «وقتی نوبت گیرش نیومده این سوال بی معنی نیست؟»).
 * Shown once per ticket, to its own account, under the result whether a turn came or not; the first answer counts
 * (the service keeps it on the ticket, so it is not asked again after a reload or on another device). A patient who
 * watched the result is taken to the receipt at once, so the receipt asks it too (?oq=<ticket_id>, owner 2026-11-24:
 * «اونی که نوبت گیرش میاد سوال رو کجا میبینه؟ نباید توی قبض نوبت ببینه؟»).
 */
const CHOICES: { score: 1 | 2 | 3; text: string }[] = [
  { score: 3, text: 'خوب' },
  { score: 2, text: 'معمولی' },
  { score: 1, text: 'بد' },
];

/** answered in this browser (the receipt does not know the ticket's answer; the service keeps only the first one anyway) */
const ANSWERED_KEY = (ticketId: string) => `opening-queue-feedback:${ticketId}`;
const answeredHere = (ticketId: string): number | null => {
  try {
    const value = Number(window.localStorage.getItem(ANSWERED_KEY(ticketId)));
    return value >= 1 && value <= 3 ? value : null;
  } catch {
    return null;
  }
};

export const ResultFeedback = ({
  ticket,
  onAnswer,
  className,
}: {
  ticket: Pick<OpeningQueueTicket, 'ticket_id' | 'feedback'>;
  onAnswer?: (score: 1 | 2 | 3) => void;
  className?: string;
}) => {
  const [answered, setAnswered] = useState<number | null>(
    () => ticket.feedback ?? (typeof window === 'undefined' ? null : answeredHere(ticket.ticket_id)),
  );
  const [sending, setSending] = useState(false);
  const done = answered ?? ticket.feedback ?? null;

  if (done !== null) {
    return (
      <p className={classNames('pt-3 text-xs text-center text-slate-500', className)} data-testid="opening-queue-feedback-thanks">
        نظر شما ثبت شد.
      </p>
    );
  }

  const answer = async (score: 1 | 2 | 3) => {
    if (sending) return;
    setSending(true);
    onAnswer?.(score);
    let kept: number = score;
    try {
      kept = await sendOpeningQueueFeedback(ticket.ticket_id, score);
    } catch {
      // an answer that did not reach the service is not asked for again in this visit
    }
    try {
      window.localStorage.setItem(ANSWERED_KEY(ticket.ticket_id), String(kept));
    } catch {}
    setAnswered(kept);
  };

  return (
    <div className={classNames('flex flex-col items-center gap-2 pt-3', className)} data-testid="opening-queue-feedback">
      <p className="text-xs text-slate-600">این روش نوبت‌دهی چطور بود؟</p>
      <div className="flex gap-2">
        {CHOICES.map(choice => (
          <button
            key={choice.score}
            type="button"
            disabled={sending}
            onClick={() => void answer(choice.score)}
            className={classNames(
              'px-4 py-1 text-xs border rounded-full border-slate-200 text-slate-700 transition-colors',
              'hover:border-primary hover:text-primary disabled:opacity-60',
            )}
          >
            {choice.text}
          </button>
        ))}
      </div>
    </div>
  );
};

export default ResultFeedback;
