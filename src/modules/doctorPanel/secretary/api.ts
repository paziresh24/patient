import axios from 'axios';
import { SECRETARY_GATEWAY_PREFIX } from './gateway';
import { SecretaryScope } from './scopes';

export interface SecretaryAccess {
  id: string;
  /** national format, 10 digits starting with 9 */
  secretary_cell: string;
  status: 'invited' | 'active' | 'revoked';
  scopes: SecretaryScope[];
  created_at: string;
  accepted_at: string | null;
}

export const secretariesKey = ['secretary-access'];

/** The doctor's own secretaries (same-origin API route; the login cookie identifies the doctor). */
export const getSecretaries = async (): Promise<SecretaryAccess[]> =>
  (await axios.get<{ items: SecretaryAccess[] }>(`${SECRETARY_GATEWAY_PREFIX}/access`, { withCredentials: true })).data.items;

export const inviteSecretary = async (input: { cell: string; scopes: SecretaryScope[] }): Promise<SecretaryAccess> =>
  (await axios.post<{ item: SecretaryAccess }>(`${SECRETARY_GATEWAY_PREFIX}/access`, input, { withCredentials: true })).data.item;

export const revokeSecretary = async (id: string): Promise<void> => {
  await axios.delete(`${SECRETARY_GATEWAY_PREFIX}/access/${encodeURIComponent(id)}`, { withCredentials: true });
};

/** 0912… / +98912… / 912… → 912… (null when it is not an Iranian mobile) — same rule as the server. */
export const normalizeCell = (raw: string): string | null => {
  const national = raw.replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/\D/g, '').replace(/^(98|0)/, '');
  return /^9\d{9}$/.test(national) ? national : null;
};

const ERROR_TEXT: Record<string, string> = {
  invalid_cell: 'شمارهٔ موبایل معتبر نیست.',
  invalid_scopes: 'دسترسی انتخاب‌شده معتبر نیست.',
  self: 'شمارهٔ خودتان را نمی‌توانید به‌عنوان منشی ثبت کنید.',
  limit: 'حداکثر ۵ منشی می‌توانید داشته باشید. اول دسترسی یکی را قطع کنید.',
  unauthorized: 'ابتدا وارد حساب خود شوید.',
};

export const secretaryErrorMessage = (error: unknown, fallback: string) => ERROR_TEXT[(error as any)?.response?.data?.message] ?? fallback;
