import classNames from '@/common/utils/classNames';

interface ResultMarkProps {
  /** booked: the turn is the patient's. ended: this opening gave the patient nothing, said without alarm */
  tone: 'booked' | 'ended';
}

const stroke = 'animate-opening-queue-draw motion-reduce:animate-none';

/** The result's mark: it pops in and its sign is drawn, once. The ring opens only for a booked turn. */
export const ResultMark = ({ tone }: ResultMarkProps) => (
  <span className="relative flex items-center justify-center w-16 h-16 shrink-0" aria-hidden>
    {tone === 'booked' && (
      <span className="absolute inset-0 border-2 border-green-400 rounded-full animate-opening-queue-burst motion-reduce:hidden" />
    )}
    <span
      className={classNames(
        'relative flex h-16 w-16 items-center justify-center rounded-full animate-opening-queue-pop motion-reduce:animate-none',
        tone === 'booked' ? 'bg-green-500' : 'bg-slate-700',
      )}
    >
      <svg
        viewBox="0 0 24 24"
        className="w-8 h-8 text-white"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {tone === 'booked' ? (
          <path d="M5 12.6l4.4 4.4L19 7.4" pathLength={1} strokeDasharray={1} className={stroke} />
        ) : (
          <>
            <path d="M7.5 7.5l9 9" pathLength={1} strokeDasharray={1} className={stroke} />
            <path d="M16.5 7.5l-9 9" pathLength={1} strokeDasharray={1} className={stroke} style={{ animationDelay: '0.5s' }} />
          </>
        )}
      </svg>
    </span>
  </span>
);

export default ResultMark;
