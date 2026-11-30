import { sendOpeningQueueFeedback, type OpeningQueueTicket } from '@/common/apis/services/booking/openingQueue';
import classNames from '@/common/utils/classNames';
import { useState } from 'react';

/**
 * «بد» opens a box for a few words, and the visit's Clarity recording goes with it (owner 2026-11-29: «برای وقتی که بد
 * میزنن بتونن فیدبک متنی بدن و برای من هم در یک گروه مجزا بد ها به همراه سشن رکوردینگشون بیاد»). The ids are Clarity's
 * own first-party cookies (_clck user, _clsk session); the recording is tagged and kept («upgrade») so it is not sampled out.
 */
export const claritySession = (cookie: string = typeof document === 'undefined' ? '' : document.cookie) => {
  const read = (name: string) => {
    const raw = cookie
      .split(';')
      .map(part => part.trim())
      .find(part => part.startsWith(`${name}=`));
    if (!raw) return null;
    const id = decodeURIComponent(raw.slice(name.length + 1)).split('|')[0];
    return /^[a-z0-9]{4,40}$/i.test(id) ? id : null;
  };
  const user = read('_clck');
  const session = read('_clsk');
  return user && session ? { user, session } : null;
};

/**
 * The site's Clarity runs without cookies (consent denied, 2026-11-30: every «بد» came with no recording), so the ids
 * are asked from Clarity itself (`clarity('metadata', cb)` gives { userId, sessionId } with or without cookies);
 * the cookies are only the fallback. Gives up after `waitMs` (Clarity not loaded, e.g. in some app webviews).
 */
export const clarityMetadata = (waitMs = 1500): Promise<{ user: string; session: string } | null> =>
  new Promise(resolve => {
    const fromCookies = () => claritySession();
    const clarity = typeof window === 'undefined' ? undefined : (window as unknown as { clarity?: (...args: unknown[]) => void }).clarity;
    if (!clarity) return resolve(fromCookies());
    let done = false;
    const finish = (value: { user: string; session: string } | null) => {
      if (done) return;
      done = true;
      resolve(value);
    };
    const timer = setTimeout(() => finish(fromCookies()), waitMs);
    try {
      clarity(
        'metadata',
        (data: { userId?: string; sessionId?: string } | undefined) => {
          clearTimeout(timer);
          const ok = (id: unknown) => typeof id === 'string' && /^[a-z0-9]{4,40}$/i.test(id);
          finish(data && ok(data.userId) && ok(data.sessionId) ? { user: data.userId as string, session: data.sessionId as string } : fromCookies());
        },
        false,
        true,
        true,
      );
    } catch {
      clearTimeout(timer);
      finish(fromCookies());
    }
  });

const markRecording = (ticketId: string) => {
  try {
    const clarity = (window as unknown as { clarity?: (...args: unknown[]) => void }).clarity;
    clarity?.('set', 'opening_queue_feedback', 'bad');
    clarity?.('set', 'opening_queue_ticket', ticketId);
    clarity?.('upgrade', 'opening-queue-bad-feedback');
  } catch {
    /* Clarity unavailable */
  }
};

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
  const [writing, setWriting] = useState(false);
  const [text, setText] = useState('');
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
      if (score === 1) markRecording(ticket.ticket_id);
      kept = await sendOpeningQueueFeedback(
        ticket.ticket_id,
        score,
        score === 1 ? { text: text.trim().slice(0, 1000), session: await clarityMetadata() } : {},
      );
    } catch {
      // an answer that did not reach the service is not asked for again in this visit
    }
    try {
      window.localStorage.setItem(ANSWERED_KEY(ticket.ticket_id), String(kept));
    } catch {}
    setAnswered(kept);
  };

  if (writing) {
    return (
      <div className={classNames('flex flex-col items-stretch gap-2 pt-3', className)} data-testid="opening-queue-feedback-text">
        <label htmlFor={`oq-feedback-${ticket.ticket_id}`} className="text-xs text-center text-slate-600">
          چه چیزی خوب نبود؟ (اختیاری)
        </label>
        <textarea
          id={`oq-feedback-${ticket.ticket_id}`}
          value={text}
          maxLength={1000}
          rows={3}
          onChange={event => setText(event.target.value)}
          className="w-full p-2 text-sm border rounded-lg resize-none border-slate-200 focus:outline-none focus:border-primary"
        />
        <button
          type="button"
          disabled={sending}
          onClick={() => void answer(1)}
          className="self-center px-4 py-1 text-xs text-white rounded-full bg-primary disabled:opacity-60"
        >
          ثبت نظر
        </button>
      </div>
    );
  }

  return (
    <div className={classNames('flex flex-col items-center gap-2 pt-3', className)} data-testid="opening-queue-feedback">
      <p className="text-xs text-slate-600">این روش نوبت‌دهی چطور بود؟</p>
      <div className="flex gap-2">
        {CHOICES.map(choice => (
          <button
            key={choice.score}
            type="button"
            disabled={sending}
            onClick={() => (choice.score === 1 ? setWriting(true) : void answer(choice.score))}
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
