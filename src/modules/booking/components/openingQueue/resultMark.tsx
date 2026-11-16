import classNames from '@/common/utils/classNames';

interface ResultMarkProps {
  /**
   * booked: the turn is the patient's.
   * ended: this entry ends without a turn. A calendar, not a cross: the turns ran out, nobody failed, and the
   * next thing on the page is the next opening.
   */
  tone: 'booked' | 'ended';
}

const stroke = 'animate-opening-queue-draw motion-reduce:animate-none';
const drawn = { pathLength: 1, strokeDasharray: 1, className: stroke };

/** The result's mark: it pops in and its sign is drawn, once. The ring opens only for a booked turn. */
export const ResultMark = ({ tone }: ResultMarkProps) => (
  <span className="relative flex items-center justify-center w-16 h-16 shrink-0" aria-hidden>
    {tone === 'booked' && (
      <span className="absolute inset-0 border-2 border-green-400 rounded-full animate-opening-queue-burst motion-reduce:hidden" />
    )}
    <span
      className={classNames(
        'relative flex h-16 w-16 items-center justify-center rounded-full animate-opening-queue-pop motion-reduce:animate-none',
        tone === 'booked' ? 'bg-green-500 text-white' : 'bg-white text-primary border border-primary/20',
      )}
    >
      <svg
        viewBox="0 0 24 24"
        className="w-8 h-8"
        fill="none"
        stroke="currentColor"
        strokeWidth={tone === 'booked' ? 2.6 : 1.9}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {tone === 'booked' ? (
          <path d="M5 12.6l4.4 4.4L19 7.4" {...drawn} />
        ) : (
          <>
            <path d="M6 6.5h12a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8.5a2 2 0 0 1 2-2z" {...drawn} />
            <path d="M4 11h16" {...drawn} style={{ animationDelay: '0.5s' }} />
            <path d="M8.5 4v4" {...drawn} style={{ animationDelay: '0.62s' }} />
            <path d="M15.5 4v4" {...drawn} style={{ animationDelay: '0.74s' }} />
          </>
        )}
      </svg>
    </span>
  </span>
);

export default ResultMark;
