import classNames from '@/common/utils/classNames';

import { OnlineVisitTimelineState } from '../utils/onlineVisitTimeline';

const STEPS = ['ثبت نوبت', 'در انتظار پذیرش', 'در حال ویزیت', 'ویزیت شد'];

/** Current step index per state: awaiting → step 2, in_visit → step 3, visited → all done. */
const CURRENT_STEP: Record<OnlineVisitTimelineState, number> = {
  awaiting: 1,
  in_visit: 2,
  visited: 4,
};

const CheckIcon = () => (
  <svg width="11" height="11" viewBox="0 0 24 24" fill="none">
    <path d="M20 6L9 17l-5-5" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

type OnlineVisitStatusTimelineProps = {
  state: OnlineVisitTimelineState;
};

export const OnlineVisitStatusTimeline = ({ state }: OnlineVisitStatusTimelineProps) => {
  const currentStep = CURRENT_STEP[state];

  return (
    <ol aria-label="وضعیت نوبت" className="relative grid grid-cols-4 pt-1 pb-1 px-1" data-testid="online-visit-status-timeline">
      <span
        aria-hidden
        className="absolute top-[11px] h-0.5 rounded bg-[#eef0f3]"
        style={{ right: '12.5%', left: '12.5%' }}
      />
      <span
        aria-hidden
        className="absolute top-[11px] h-0.5 rounded bg-green-600 transition-all duration-500"
        style={{ right: '12.5%', width: `${currentStep * 25}%` }}
      />
      {STEPS.map((label, index) => {
        const isDone = index < currentStep;
        const isCurrent = index === currentStep;
        return (
          <li key={label} className="relative z-[1] flex flex-col items-center gap-[7px]">
            <span
              className={classNames(
                'flex h-6 w-6 items-center justify-center rounded-full border-2 bg-white text-xs',
                isDone && 'border-green-600 bg-green-600 text-white',
                isCurrent && 'border-primary bg-primary',
                !isDone && !isCurrent && 'border-[#eef0f3] text-gray-400',
              )}
            >
              {isDone ? (
                <CheckIcon />
              ) : isCurrent ? (
                <span className="h-2 w-2 rounded-full bg-white" />
              ) : (
                index + 1
              )}
            </span>
            <span
              className={classNames(
                'whitespace-nowrap text-[10.5px] leading-none',
                isDone && 'text-gray-500',
                isCurrent && 'font-bold text-primary',
                !isDone && !isCurrent && 'text-gray-400',
              )}
            >
              {label}
            </span>
          </li>
        );
      })}
    </ol>
  );
};
