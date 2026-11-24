import { sendOpeningQueueFeedback, type OpeningQueueTicket } from '@/common/apis/services/booking/openingQueue';
import classNames from '@/common/utils/classNames';
import { useState } from 'react';

/**
 * One line after the result (owner 2026-11-24, from Mr. Ghane's evaluation of the queue: «آیا کسی ناراحت شد؟»). It asks
 * about the way the turns were given (registering, then the result), not about «the booking»: it must make sense to a
 * patient who got no turn too (owner: «وقتی نوبت گیرش نیومده این سوال بی معنی نیست؟»).
 * Shown once per ticket, to its own account, under the result whether a turn came or not; the first answer counts
 * (the service keeps it on the ticket, so it is not asked again after a reload or on another device).
 */
const CHOICES: { score: 1 | 2 | 3; text: string }[] = [
  { score: 3, text: 'خوب' },
  { score: 2, text: 'معمولی' },
  { score: 1, text: 'بد' },
];

export const ResultFeedback = ({ ticket, onAnswer }: { ticket: OpeningQueueTicket; onAnswer?: (score: 1 | 2 | 3) => void }) => {
  const [answered, setAnswered] = useState<number | null>(ticket.feedback ?? null);
  const [sending, setSending] = useState(false);
  const done = answered ?? ticket.feedback ?? null;

  if (done !== null) {
    return (
      <p className="pt-3 text-xs text-center text-slate-500" data-testid="opening-queue-feedback-thanks">
        نظر شما ثبت شد.
      </p>
    );
  }

  const answer = async (score: 1 | 2 | 3) => {
    if (sending) return;
    setSending(true);
    onAnswer?.(score);
    try {
      setAnswered(await sendOpeningQueueFeedback(ticket.ticket_id, score));
    } catch {
      // an answer that did not reach the service is not asked for again in this visit
      setAnswered(score);
    }
  };

  return (
    <div className="flex flex-col items-center gap-2 pt-3" data-testid="opening-queue-feedback">
      <p className="text-xs text-slate-600">روند ثبت درخواست و اعلام نتیجه چطور بود؟</p>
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
