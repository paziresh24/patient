import classNames from '@/common/utils/classNames';

import { OnlineVisitTimelineState } from '../utils/onlineVisitTimeline';

const STEPS = ['ثبت نوبت', 'در انتظار پذیرش', 'در حال ویزیت', 'ویزیت شد'];

/** Step 2 label flips once the doctor accepts (approved mockup v2). */
const ACCEPTED_LABEL = 'پذیرش شد';

/** Current step index per state: awaiting → step 2, in_visit → step 3, visited → all done. */
const CURRENT_STEP: Record<OnlineVisitTimelineState, number> = {
  awaiting: 1,
  in_visit: 2,
  visited: 4,
};

type OnlineVisitStatusTimelineProps = {
  state: OnlineVisitTimelineState;
};

/**
 * Minimal 4-step status timeline (v2): all steps share the same 18px dot
 * geometry and the state is expressed only through color —
 * done = soft green halo + small green core, current = blue ring + blue core,
 * upcoming = light gray ring. No numbers, no check glyphs.
 */
export const OnlineVisitStatusTimeline = ({ state }: OnlineVisitStatusTimelineProps) => {
  const currentStep = CURRENT_STEP[state];

  return (
    <ol aria-label="وضعیت نوبت" className="relative grid grid-cols-4 my-1" data-testid="online-visit-status-timeline">
      <span aria-hidden className="absolute top-[9px] h-[1.5px] rounded bg-[#eef0f3]" style={{ right: '12.5%', left: '12.5%' }} />
      <span
        aria-hidden
        className="absolute top-[9px] h-[1.5px] rounded bg-green-600/35 transition-all duration-500"
        style={{ right: '12.5%', width: `${Math.min(currentStep, 3) * 25}%` }}
      />
      {STEPS.map((label, index) => {
        const isDone = index < currentStep;
        const isCurrent = index === currentStep;
        const stepLabel = index === 1 && state !== 'awaiting' ? ACCEPTED_LABEL : label;
        return (
          <li key={label} className="relative z-[1] flex flex-col items-center gap-2">
            <span
              className={classNames(
                'flex h-[18px] w-[18px] items-center justify-center rounded-full',
                isDone && 'bg-green-600/10',
                isCurrent && 'border-[1.5px] border-primary bg-white',
                !isDone && !isCurrent && 'border-[1.5px] border-[#e5e7eb] bg-white',
              )}
            >
              {(isDone || isCurrent) && (
                <span className={classNames('h-2 w-2 rounded-full', isDone ? 'bg-green-600' : 'bg-primary')} />
              )}
            </span>
            <span
              className={classNames(
                'whitespace-nowrap text-[11px] leading-none',
                isDone && 'text-gray-500',
                isCurrent && 'font-semibold text-primary',
                !isDone && !isCurrent && 'text-gray-400',
              )}
            >
              {stepLabel}
            </span>
          </li>
        );
      })}
    </ol>
  );
};
