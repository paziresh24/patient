import axios from 'axios';
import { getMe } from '@/common/apis/services/auth/me';
import { getErrorMessage } from '@/common/utils/errorHandler';
import { useQuery } from '@tanstack/react-query';

/** Ported from Nelson profileApi (login-mobile change + static password status). */

export type AuthMe = {
  id?: string | number;
  username?: string;
  cell?: string;
  national_code?: string;
  is_static_password_enabled?: boolean;
  [key: string]: unknown;
};

/**
 * Nelson's profile calls these webhooks with a bare client (cookies only). The app's gateway client adds a Bearer
 * token and app headers, which the verify webhook answers with a 403 parse error — so use the same bare client.
 */
const API = 'https://apigw.paziresh24.com';
const apiGatewayClient = {
  post: (path: string, body: unknown) => axios.post(`${API}${path}`, body, { withCredentials: true, validateStatus: s => (s >= 200 && s < 300) || s === 423 }),
};

export const authMeQueryKey = ['doctorHome', 'authMe'] as const;

export const useAuthMe = () =>
  useQuery<AuthMe>(authMeQueryKey, async () => (await getMe()) ?? {}, { staleTime: 0, refetchOnWindowFocus: false });

export type MobileChangeResult = { success: boolean; message: string; httpStatus: number };

const isTrue = (value: unknown) => value === true || String(value) === 'true';
const isFalse = (value: unknown) => value === false || String(value) === 'false';

const failure = (error: unknown, fallback: string): MobileChangeResult => ({
  success: false,
  message: (error as any)?.response?.data?.message ? getErrorMessage(error) : fallback,
  httpStatus: (error as any)?.response?.status ?? 0,
});

/** Step 1 — verify doctor identity for the new number. */
export const verifyDoctorForMobileChange = async (nationalcode: string, mobile: string): Promise<MobileChangeResult> => {
  try {
    const response = await apiGatewayClient.post('/v1/n8n-nelson/webhook/doctor-verify', { nationalcode, mobile });
    return {
      success: isTrue(response.data?.success),
      message: typeof response.data?.message === 'string' ? response.data.message : '',
      httpStatus: response.status,
    };
  } catch (error) {
    return failure(error, 'خطا در تایید هویت پزشک');
  }
};

/** Step 2 — send OTP to the new number. */
export const requestChangeUsernameOtp = async (phone: string): Promise<MobileChangeResult> => {
  try {
    const response = await apiGatewayClient.post('/v1/luthuli/n8n-nelson/webhook/change-username', { phone });
    return {
      success: !isFalse(response.data?.success),
      message: typeof response.data?.message === 'string' ? response.data.message : '',
      httpStatus: response.status,
    };
  } catch (error) {
    return failure(error, 'خطا در ارسال کد تایید');
  }
};

/** Step 3 — confirm OTP and apply the new login number. */
export const confirmChangeMobileNumber = async (code: string, phone: string): Promise<MobileChangeResult> => {
  try {
    const response = await apiGatewayClient.post('/v1/gozargah/change-number-secend', { code, phone });
    const status = typeof response.data?.status === 'string' ? response.data.status : '';
    return {
      success: status.includes('SUCCESS'),
      message: typeof response.data?.message === 'string' ? response.data.message : '',
      httpStatus: response.status,
    };
  } catch (error) {
    return failure(error, 'خطا در تایید شماره موبایل');
  }
};
