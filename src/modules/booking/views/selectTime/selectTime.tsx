import { useSuspend } from '@/common/apis/services/booking/suspend';
import { useUnsuspend } from '@/common/apis/services/booking/unsuspend';
import Loading from '@/common/components/atom/loading';
import { CENTERS } from '@/common/types/centers';
import classNames from '@/common/utils/classNames';
import { useEffect, useRef, useState } from 'react';
import FreeTurn from '../../components/selectTime/freeTurn';
import OtherTimes from '../../components/selectTime/otherTimes';
import useFirstFreeTime from '../../hooks/selectTime/useFirstFreeTime';
import useOtherTimes from '../../hooks/selectTime/useOtherTimes';
import { BaseInfo } from '../../types/baseInfo';

interface SelectTimeProps extends BaseInfo {
  /** Psychologist profile: the consult first-free-time card says «درمانگر» instead of «پزشک». */
  isPsychologist?: boolean;
  onSelect: ({
    timeId,
    timeStamp,
    timeText,
    forceClick,
  }: {
    timeId: string;
    timeStamp: number;
    timeText: string;
    forceClick: boolean;
  }) => void;
  loading?: boolean;
  onFirstFreeTimeError?: (errorText: string, status?: number) => void;
  events?: Events;
  showOnlyFirstFreeTime?: boolean;
  /** see useFirstFreeTime — only config.inlineOnBookingError profiles */
  ignoreLateErrors?: boolean;
  /** see useFirstFreeTime — opening countdown flag only */
  releasePreviousHold?: boolean;
}

export type Events = {
  onFirstFreeTime: (data: any) => void;
  onOtherFreeTime: (data: any) => void;
};

enum TimeMode {
  'FIRST_FREE_TURN' = 'FIRST_FREE_TURN',
  'OTHER_FREE_TURN' = 'OTHER_FREE_TURN',
}

export const SelectTimeUi = (props: SelectTimeProps) => {
  const {
    onSelect,
    loading,
    onFirstFreeTimeError,
    events,
    showOnlyFirstFreeTime = false,
    ignoreLateErrors,
    releasePreviousHold,
    isPsychologist = false,
    ...baseInfo
  } = props;

  const { getDays, ...otherTimes } = useOtherTimes({ ...baseInfo, onEvent: data => events?.onOtherFreeTime?.(data) });
  const firstFreeTime = useFirstFreeTime({
    ...baseInfo,
    enabled: !loading,
    onError: onFirstFreeTimeError,
    onEvent: data => events?.onFirstFreeTime?.(data),
    ignoreLateErrors,
    releasePreviousHold,
  });

  const suspend = useSuspend();
  const unSuspend = useUnsuspend();

  const [timeMode, setTimeMode] = useState<TimeMode>(TimeMode.FIRST_FREE_TURN);
  // The mode only flips after the answer arrives, so a second click meanwhile would fetch (and suspend) another turn.
  const refetchingFirst = useRef(false);

  useEffect(() => {
    if (firstFreeTime.isSuccess) {
      handleSelectTime({
        timeId: firstFreeTime.timeId!,
        timeStamp: firstFreeTime.timeStamp!,
        timeText: firstFreeTime.timeText!,
      });
    }
  }, [firstFreeTime.isSuccess, firstFreeTime.timeId]);

  const timeModeAction = {
    FIRST_FREE_TURN: async () => {
      if (timeMode === TimeMode.FIRST_FREE_TURN || refetchingFirst.current) return null;
      refetchingFirst.current = true;
      // Use the fresh answer, not firstFreeTime.* from this render: those still hold the old request_code that
      // OTHER_FREE_TURN already released (unsuspend), so continuing with it ended in "نوبت یافت نشد".
      let data: Awaited<ReturnType<typeof firstFreeTime.getFirstFreeTime>>;
      try {
        data = await firstFreeTime.getFirstFreeTime();
      } finally {
        refetchingFirst.current = false;
      }
      // Stay in OTHER_FREE_TURN when no turn came back, otherwise the early return above would make
      // "زودترین زمان" unclickable (timeMode already FIRST) and the patient could never retry.
      if (!data.timeId || data.from === undefined || !data.full_date) return;
      setTimeMode(TimeMode.FIRST_FREE_TURN);
      handleSelectTime(
        {
          timeId: data.timeId,
          timeStamp: data.from,
          timeText: data.full_date,
        },
        'forceClick',
      );
    },
    OTHER_FREE_TURN: () => {
      if (timeMode === TimeMode.FIRST_FREE_TURN) {
        unSuspend.mutate({
          center_id: baseInfo.centerId,
          server_id: baseInfo.serverId,
          request_code: firstFreeTime.timeId!,
        });
        getDays();
        setTimeMode(TimeMode.OTHER_FREE_TURN);
        handleSelectTime({
          timeId: '',
          timeStamp: 0,
          timeText: '',
        });
      }
    },
  };

  const handleSelectTime = async (
    {
      timeId,
      timeStamp,
      timeText,
    }: {
      timeId: string;
      timeStamp: number;
      timeText: string;
    },
    forceClick?: string,
  ) => {
    onSelect({ timeId, timeStamp, timeText, forceClick: !!forceClick });
  };

  return (
    <div
      aria-busy={suspend.isLoading}
      className={classNames('relative flex flex-col space-y-3', {
        'opacity-75 pointer-events-none': suspend.isLoading,
      })}
    >
      <FreeTurn
        {...firstFreeTime}
        loading={loading || firstFreeTime.loading}
        onSelect={timeModeAction[TimeMode.FIRST_FREE_TURN]}
        selected={timeMode === TimeMode.FIRST_FREE_TURN}
        title={baseInfo.centerId === CENTERS.CONSULT ? (isPsychologist ? 'پاسخگویی درمانگر' : 'پاسخگویی پزشک') : 'زودترین زمان نوبت خالی'}
      />
      {!showOnlyFirstFreeTime && (
        <OtherTimes
          {...otherTimes}
          onSelect={timeModeAction[TimeMode.OTHER_FREE_TURN]}
          selected={timeMode === TimeMode.OTHER_FREE_TURN}
          onSelectTime={async ({ from, to }) => {
            const { data } = await suspend.mutateAsync({
              center_id: baseInfo.centerId,
              service_id: baseInfo.serviceId,
              server_id: baseInfo.serverId,
              user_center_id: baseInfo.userCenterId,
              from,
              to,
            });
            handleSelectTime({ timeId: data.request_code, timeStamp: from, timeText: '' }, 'forceClick');
          }}
        />
      )}
      {suspend.isLoading && (
        <div className="absolute inset-0 z-10 !m-0 flex items-center justify-center">
          <Loading />
        </div>
      )}
    </div>
  );
};

export default SelectTimeUi;
