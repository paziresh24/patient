import axios from 'axios';
import { panelDrProfile, panelGateway, panelLegacyV1 } from './client';

const JSON_ACCEPT = { accept: 'application/json, text/plain, */*' };

export interface DrService {
  user_center_id?: string | number;
  service_id: string | number;
  can_booking?: number;
  duration?: string;
  free_price?: number;
  alias_title: string;
  service_type_id?: number;
}

export interface PaymentSettings {
  deposit_amount?: number | string;
  active?: string | number;
  card_number?: string;
  IBAN?: string;
  deposit_owners?: string;
  bank_name?: string;
  [key: string]: unknown;
}

export interface AvgCostOnlineVisit {
  avg_cost?: string | number;
  message?: string;
}

export interface EditCostPayload {
  active: number;
  center_id: string | number;
  service_id?: string | number;
  service_alias?: string;
  service_type_id?: string | number;
  /** ریال؛ در مسیر رایگان/غیرفعال‌سازی صفر نفرستید */
  deposit_amount?: number;
}

/** drprofile centers of a doctor (the same call the providers panel makes, without cookies). */
export const getDrProfileCenters = async (userId: number | string): Promise<any> => {
  const response = await panelDrProfile.get(`/api/users/${userId}/centers`, {
    withCredentials: false,
    params: { t: Date.now() },
  });
  return response.data;
};

export const getDrServices = async (
  centerId: string | number,
  userCenterId: string | number,
  serviceTypeId: number,
): Promise<DrService[] | { message: string }> => {
  const response = await panelGateway.get('/v1/luthuli/n8n-nelson/webhook/get-dr-service', {
    params: {
      center_id: centerId,
      user_center_id: userCenterId,
      service_type_id: serviceTypeId,
    },
    headers: JSON_ACCEPT,
  });
  const data = response.data;
  if (data && typeof data === 'object' && !Array.isArray(data) && data.message === 'no-service') {
    return { message: 'no-service' };
  }
  if (Array.isArray(data)) return data as DrService[];
  if (data?.data && Array.isArray(data.data)) return data.data as DrService[];
  if (data?.data && typeof data.data === 'object' && data.data.message === 'no-service') {
    return { message: 'no-service' };
  }
  return [];
};

/** deposit_amount is the service's free_price, in rial. */
export const getPaymentSettings = async (centerId: string | number): Promise<PaymentSettings> => {
  const response = await panelLegacyV1.get('/doctor/payments/settings/', {
    params: { center_id: centerId },
    headers: JSON_ACCEPT,
  });
  return response.data?.data ?? response.data ?? {};
};

export const getAvgCostOnlineVisit = async (): Promise<AvgCostOnlineVisit> => {
  const response = await panelGateway.get('/v1/luthuli/n8n-nelson/webhook/get-avg-cost-online-visit', {
    headers: JSON_ACCEPT,
  });
  return response.data?.data ?? response.data ?? {};
};

/** deposit_amount is rial; a 422 comes back as `{ status: '422', message }` instead of throwing. */
export const editCost = async (payload: EditCostPayload): Promise<{ message?: string; status?: string }> => {
  try {
    const response = await panelGateway.post('/v1/n8n-nelson/webhook/edit-cost', payload, {
      headers: { 'Content-Type': 'application/json', ...JSON_ACCEPT },
    });
    return response.data ?? {};
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.status === 422) {
      const data = error.response.data as { message?: unknown } | undefined;
      return {
        message: typeof data?.message === 'string' ? data.message : undefined,
        status: '422',
      };
    }
    throw error;
  }
};

export const patchPaymentSettings = async (payload: Record<string, unknown>): Promise<unknown> => {
  const response = await panelLegacyV1.patch('/doctor/payments/settings/', payload, {
    headers: { 'Content-Type': 'application/json', ...JSON_ACCEPT },
  });
  return response.data;
};

export const acceptPaymentRules = async (checkbox: boolean): Promise<void> => {
  await panelGateway.post(
    '/v1/luthuli/n8n-nelson/webhook/accept-payment-rules',
    { source: 'change-cost-service', checkbox: checkbox ? '1' : '0' },
    { headers: { 'Content-Type': 'application/json', ...JSON_ACCEPT } },
  );
};

export const cleanupProfileImage = async (doctorId: number): Promise<void> => {
  await panelGateway.post('/v1/luthuli/n8n-nelson/webhook/Cleanup', {
    doctor_id: doctorId,
    server_id: 1,
  });
};
