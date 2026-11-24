import { clinicClient } from '@/common/apis/client';
import { formData } from '@/common/utils/formData';
import { getCookie } from 'cookies-next';
import { useMutation } from '@tanstack/react-query';
import { setTerminal } from '../auth/setTerminal';
import { growthbook } from '@/common/growthbook/client';

interface Params {
  center_id: string;
  user_center_id: string;
  service_id: string;
  server_id: string;
  type: 'web' | 'app';
  /** opening countdown flag only (useFirstFreeTime): p24vclinic lets go of this browser's previous hold at the doctor */
  release_previous_hold?: 1;
}

export const getFreeTurn = (params: Params) => {
  setTerminal();
  const endpoints = growthbook.getFeatureValue<Record<string, string>>('booking:api-endpoints', {});
  return clinicClient.post(
    endpoints?.first_time_available ?? '/api/getFreeTurn',
    formData({
      ...params,
      terminal_id: getCookie('terminal_id'),
    }),
    {
      headers: {
        center_id: params.center_id,
        server_id: params.server_id,
        terminal_id: getCookie('terminal_id'),
      },
    },
  );
};

export const useGetFreeTurn = () => {
  return useMutation(getFreeTurn);
};
