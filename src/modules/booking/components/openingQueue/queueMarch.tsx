import CalenderIcon from '@/common/components/icons/calender';
import classNames from '@/common/utils/classNames';
import type { CSSProperties } from 'react';

interface QueueMarchProps {
  /** false while entry is still open (the row stands), true once turns are being given out (the row moves) */
  moving: boolean;
}

/** distance between two people in the row, px */
const STEP = 38;
/** the row's picture (shade and breathing) repeats every PERIOD figures; one loop of the march is PERIOD steps */
const PERIOD = 3;
/** more figures than the row's box can show, by one loop's worth: the far end never runs empty */
const PEOPLE = 8 + PERIOD;
// the far end fades out: the row has no countable length and no end
const FADE = 'linear-gradient(to right, #000 45%, transparent 96%)';
/** the figure at the desk goes into it: the first one on the loop's first step, the second on the second, … */
const LEAVE = ['animate-opening-queue-leave-1', 'animate-opening-queue-leave-2', 'animate-opening-queue-leave-3'];

const Person = ({ className, style }: { className?: string; style?: CSSProperties }) => (
  <svg viewBox="0 0 24 32" className={classNames('h-9 w-7 shrink-0', className)} style={style} fill="currentColor">
    <circle cx="12" cy="7" r="5.5" />
    <path d="M2.5 28.5C2.5 21.6 6.6 17 12 17s9.5 4.6 9.5 11.5c0 1.4-1.1 2.5-2.5 2.5H5c-1.4 0-2.5-1.1-2.5-2.5Z" />
  </svg>
);

/**
 * The waiting screen's picture: a row of people in front of the turn desk. It is a picture of «a queue», not of
 * this queue: none of the figures is the patient, the row has no end and does not follow any number from the
 * service (the page is never told a place, a count of turns or of people).
 *
 * Standing (entry still open): the figures step in one after another, then the row breathes in a slow wave.
 * Moving: every 1.6s the whole row goes one place towards the desk and the figure in front goes into it, while the
 * next ones come out of the fade at the far end. After PERIOD steps the row is back where it started; because its
 * picture repeats every PERIOD figures, that jump is not seen. Transform and opacity only.
 */
export const QueueMarch = ({ moving }: QueueMarchProps) => (
  <div
    dir="ltr"
    aria-hidden
    className="flex items-end justify-start w-full mx-auto max-w-[360px]"
    style={{ '--queue-step': `-${STEP}px` } as CSSProperties}
    data-testid="opening-queue-march"
    data-moving={moving}
  >
    <span
      className={classNames(
        'relative z-10 flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl transition-colors duration-500',
        moving ? 'bg-primary text-white animate-opening-queue-serve motion-reduce:animate-none' : 'bg-primary/10 text-primary',
      )}
    >
      <CalenderIcon className="w-6 h-6" />
    </span>
    {/* the box starts at the desk's edge and clips there: the figure that leaves goes behind the desk */}
    <div className="flex-1 min-w-0 pt-1 pl-3 overflow-hidden" style={{ WebkitMaskImage: FADE, maskImage: FADE }}>
      <div className={classNames('flex items-end w-max', moving && 'animate-opening-queue-march motion-reduce:animate-none')}>
        {Array.from({ length: PEOPLE }, (_, index) => (
          <span
            key={index}
            className={classNames('flex justify-center shrink-0', moving && index < PERIOD && `${LEAVE[index]} motion-reduce:animate-none`)}
            style={{ width: STEP }}
          >
            <Person
              className={classNames(
                'animate-opening-queue-stand motion-reduce:animate-none',
                index % PERIOD === 0 ? 'text-primary/60' : 'text-primary/35',
              )}
              // stepping in: one after another along the row; breathing: the same for every PERIOD-th figure
              style={{ animationDelay: `${index * 90}ms, ${500 + (index % PERIOD) * 600}ms` }}
            />
          </span>
        ))}
      </div>
    </div>
  </div>
);

export default QueueMarch;
