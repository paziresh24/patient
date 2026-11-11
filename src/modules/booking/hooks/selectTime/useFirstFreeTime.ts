import { useGetFreeTurn } from '@/common/apis/services/booking/getFreeTurn';
import { ClinicStatus } from '@/common/constants/status/clinicStatus';
import useApplication from '@/common/hooks/useApplication';
import useWebView from '@/common/hooks/useWebView';
import axios from 'axios';
import pick from 'lodash/pick';
import { useEffect, useRef, useState } from 'react';

interface UseFirstFreeTime {
  centerId: string;
  serviceId: string;
  userCenterId: string;
  serverId: string;
  enabled?: boolean;
  /** `status`: getFreeTurn's code; undefined when the request itself failed. */
  onError?: (errorText: string, status?: number) => void;
  onEvent?: (data: string) => void;
  /** Drop errors that arrive after this time step unmounted (config.inlineOnBookingError profiles only). */
  ignoreLateErrors?: boolean;
  /**
   * Opening countdown flag on for this doctor (modules/booking/hooks/useBookingOpening): the automatic request
   * asks p24vclinic to let go of the turn this browser still holds at the same doctor (`release_previous_hold`).
   * Off = the request is exactly as before.
   */
  releasePreviousHold?: boolean;
}

type FirstFreeTime = {
  from?: number;
  to?: number;
  full_date?: string;
  timeId?: string;
  message?: string;
  status?: number;
};

export const useFirstFreeTime = ({
  centerId,
  serviceId,
  userCenterId,
  serverId,
  enabled = true,
  onError,
  onEvent,
  ignoreLateErrors = false,
  releasePreviousHold = false,
}: UseFirstFreeTime) => {
  const getFreeTurn = useGetFreeTurn();
  const isWebView = useWebView();
  const isApplication = useApplication();
  const [data, setData] = useState<FirstFreeTime>({});
  // A slow answer for a time step the patient already left (Back, another center) must not report an error over
  // the step they are on now — nor over a new request for the same center (it would hide a free turn).
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    // only this automatic call may release the previous hold; the explicit calls below never do
    enabled && requestFirstFreeTime(releasePreviousHold);
  }, [enabled]);

  const requestFirstFreeTime = async (releaseHold: boolean): Promise<FirstFreeTime> => {
    try {
      const { data, meta } = (await getFreeTurn.mutateAsync({
        center_id: centerId,
        service_id: serviceId,
        server_id: serverId,
        user_center_id: userCenterId,
        type: isWebView || isApplication ? 'app' : 'web',
        ...(releaseHold && { release_previous_hold: 1 as const }),
      })) as any;

      onEvent && onEvent({ ...data, meta });
      const { result, status } = data;

      if (status === ClinicStatus.SUCCESS) {
        const data = pick(result, ['from', 'to', 'full_date', 'request_code']);
        const dataFormatted = { ...data, timeId: data.request_code, status: status };
        setData(dataFormatted);
        return dataFormatted;
      }
      (mounted.current || !ignoreLateErrors) && onError && onError(data.message, status);
      setData({});
      return {
        message: data.message,
      };
    } catch (error) {
      if (axios.isAxiosError(error)) {
        if (error.code == 'ERR_NETWORK' || error.response?.status == 429) {
          const message = `متأسفانه در دقایق گذشته، درخواست های زیادی ارسال کرده‌اید و به سقف مجاز رسیده‌اید.
لطفاً چند دقیقه صبر کنید و دوباره تلاش کنید.`;
          (mounted.current || !ignoreLateErrors) && onError && onError(message);
          return {
            message: message,
          };
        }
      }
      return {
        message: 'خطایی پیش آمده است.',
      };
    }
  };

  const getFirstFreeTime = (): Promise<FirstFreeTime> => requestFirstFreeTime(false);

  return {
    timeText: data?.full_date,
    timeStamp: data?.from,
    timeId: data?.timeId,
    loading: getFreeTurn.isLoading,
    isSuccess: getFreeTurn.isSuccess,
    getFirstFreeTime: getFirstFreeTime,
  };
};

export default useFirstFreeTime;
