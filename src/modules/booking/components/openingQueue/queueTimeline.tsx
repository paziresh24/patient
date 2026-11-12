import classNames from '@/common/utils/classNames';

export interface QueueTimelineMark {
  /** «۸:۰۰» */
  time: string;
  label: string;
}

interface QueueTimelineProps {
  /** functions/openingQueue.ts openingProgress: 0 until entry opens, 0.5 when it closes, 1 at the result */
  progress: number;
  /** how many of the three times have come (0 to 3): the next one is the mark that pulses */
  reached: number;
  /** entry opens, entry closes, result */
  marks: [QueueTimelineMark, QueueTimelineMark, QueueTimelineMark];
}

const MARK_AT = [0, 0.5, 1];
const ALIGN = ['items-start text-start', 'items-center text-center', 'items-end text-end'];

/**
 * The three times of an opening on one line, filled as the clock passes them. `progress` changes once a second
 * and the fill moves for that whole second, so the line never jumps. Transform only: no layout work per tick.
 */
export const QueueTimeline = ({ progress, reached, marks }: QueueTimelineProps) => {
  const filled = Math.min(1, Math.max(0, progress));
  const next = reached;

  return (
    <div className="flex flex-col gap-2" data-testid="opening-queue-timeline">
      <div className="relative h-4 mx-2" aria-hidden>
        <div className="absolute inset-x-0 h-1 overflow-hidden -translate-y-1/2 rounded-full top-1/2 bg-slate-200">
          <div
            className="w-full h-full transition-transform ease-linear origin-right rounded-full duration-1000 bg-primary motion-reduce:transition-none"
            style={{ transform: `scaleX(${filled})` }}
          />
        </div>
        {filled > 0 && filled < 1 && (
          // the marker's box moves left by part of its own width: clipped here, or the part that has left the line
          // widens the page (in an RTL page that is room to scroll sideways)
          <div className="absolute overflow-hidden -inset-x-3 -inset-y-2">
            <div
              className="absolute transition-transform ease-linear inset-x-3 inset-y-2 duration-1000 motion-reduce:transition-none"
              style={{ transform: `translateX(${-filled * 100}%)` }}
            >
              <span className="absolute right-0 w-2.5 h-2.5 translate-x-1/2 -translate-y-1/2 rounded-full top-1/2 bg-primary ring-4 ring-primary/20" />
            </div>
          </div>
        )}
        {MARK_AT.map((at, index) => {
          const passed = index < reached;
          return (
            <span
              key={at}
              className={classNames(
                'absolute top-1/2 flex h-4 w-4 -translate-y-1/2 translate-x-1/2 items-center justify-center rounded-full border-2 transition-colors duration-300',
                passed ? 'border-primary bg-primary' : 'border-slate-300 bg-white',
                index === next && 'border-primary',
              )}
              style={{ right: `${at * 100}%` }}
            >
              {index === next && (
                <span className="absolute inline-flex w-full h-full rounded-full opacity-60 bg-primary animate-ping motion-reduce:animate-none" />
              )}
              {passed && (
                <svg viewBox="0 0 12 12" className="w-2.5 h-2.5 text-white" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M2.5 6.2l2.3 2.3 4.7-5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              )}
            </span>
          );
        })}
      </div>
      <div className="grid grid-cols-3">
        {marks.map((mark, index) => (
          <div key={mark.label} className={classNames('flex flex-col', ALIGN[index])}>
            <span
              className={classNames(
                'text-sm font-bold tabular-nums transition-colors duration-300',
                index === next ? 'text-primary' : 'text-slate-800',
              )}
            >
              {mark.time}
            </span>
            <span className="text-xs text-slate-500">{mark.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

export default QueueTimeline;
