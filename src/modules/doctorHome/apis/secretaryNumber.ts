import axios from 'axios';

/**
 * The secretary's mobile («شمارهٔ منشی») is the doctor's «notify cell»: the number that gets the appointment SMS meant for the
 * secretary. Same two webhooks the profile editor (nelson-front) uses; the cookie session authorizes them.
 */
const API = 'https://apigw.paziresh24.com/v1/luthuli/n8n-nelson/webhook';
const client = axios.create({ withCredentials: true, timeout: 10_000 });

export const secretaryNumberKey = ['doctor-secretary-number'] as const;

const FA = '۰۱۲۳۴۵۶۷۸۹';
const AR = '٠١٢٣٤٥٦٧٨٩';

/** «+98 912…», «۹۱۲…», «0912…» → «0912…». Anything else is returned as digits only, for validation to reject. */
export const toLocalMobile = (value: unknown): string => {
  let digits = String(value ?? '')
    .replace(/[۰-۹]/g, c => String(FA.indexOf(c)))
    .replace(/[٠-٩]/g, c => String(AR.indexOf(c)))
    .replace(/\D/g, '');
  if (digits.startsWith('0098')) digits = digits.slice(4);
  else if (digits.startsWith('98') && digits.length > 10) digits = digits.slice(2);
  if (digits.startsWith('9') && digits.length === 10) digits = `0${digits}`;
  return digits;
};

export const isValidMobile = (value: string) => /^09\d{9}$/.test(value);

const pick = (raw: any): string => {
  const first = Array.isArray(raw) ? raw[0] : Array.isArray(raw?.data) ? raw.data[0] : (raw?.data ?? raw);
  return toLocalMobile(first?.notify_cell ?? first?.notifyCell ?? first?.cell ?? '');
};

/** '' when the doctor has no secretary number saved. */
export const getSecretaryNumber = async (): Promise<string> => {
  const { data } = await client.get(`${API}/GetNotifyCell`);
  const number = pick(data);
  return isValidMobile(number) ? number : '';
};

export const updateSecretaryNumber = async (number: string): Promise<void> => {
  // The backend wants the number without the leading zero.
  await client.patch(`${API}/UpdateNotifyCell`, { notifyCell: toLocalMobile(number).replace(/^0/, '') });
};
