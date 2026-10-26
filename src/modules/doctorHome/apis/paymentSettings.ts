import { apiGatewayClient } from '@/common/apis/client';

/**
 * Doctor «تنظیمات پرداخت» (bank accounts and automatic settlement): a native port of the Katibe page
 * `dashboard/apps/katibe/setting` (katibe-front → `financial-profiles`). Same gateway services, same payloads:
 * katibe (which accounts the doctor has), financialaccount (bank accounts, legal profile), ganjname (IBAN
 * inquiry, recurring settlement). Every call rides the session cookie.
 */

export type PayAccountType = 'userid' | 'centerid';

/** One «حساب کاربری» the doctor can manage money for: the online-visit wallet or a center. */
export type PayAccount = { id: string; type: PayAccountType; account?: string; name: string; uniqueid: string };

export type BankAccount = {
  accountid: number | string;
  name?: string;
  ownername?: string;
  cardid?: string;
  iban?: string;
  payment_number?: string | null;
};

export type RecurringSettlement = {
  accountid?: number | string;
  iban?: string;
  payment_number?: string | null;
  settlementrequestid?: number | string;
  metadata?: { sms_alert?: boolean } | null;
};

export type PayProfile = {
  name?: string;
  national_id?: string;
  registration_number?: string;
  economic_code?: string;
  postal_code?: string;
  phone?: string;
  address?: string;
};

export type IbanInquiry = { ownerName: string; accountNumber: string; bankName: string };

const list = <T>(body: any): T[] => (Array.isArray(body?.data) ? body.data : Array.isArray(body) ? body : []);

/** `?centerid=` for a center account, nothing for the doctor's own account. */
const scope = (account: Pick<PayAccount, 'id' | 'type'>, glue: '/?' | '&' = '/?') =>
  account.type === 'centerid' ? `${glue}centerid=${encodeURIComponent(account.id)}` : '';

export const payAccountsKey = (userId?: string) => ['payment-settings', 'accounts', userId] as const;
export const getPayAccounts = async (userId: string): Promise<PayAccount[]> => {
  const { data } = await apiGatewayClient.get('/katibe/v1/useraccounts', { params: { user_id: userId } });
  const seen = new Set<string>();
  return list<PayAccount>(data).filter(item => !seen.has(String(item.id)) && seen.add(String(item.id)));
};

export const payCenterKey = (centerId?: string) => ['payment-settings', 'center', centerId] as const;
/** `type_id == 2` is a clinic: it also keeps a legal profile. */
export const getPayCenter = async (centerId: string): Promise<{ type_id?: number }> => {
  const { data } = await apiGatewayClient.get(`/v1/centers/${encodeURIComponent(centerId)}`);
  return data?.center ?? data ?? {};
};

export const payProfileKey = (account: Pick<PayAccount, 'id' | 'type'>) =>
  ['payment-settings', 'profile', account.type, account.id] as const;
export const getPayProfile = async (account: Pick<PayAccount, 'id' | 'type'>): Promise<PayProfile> => {
  const { data } = await apiGatewayClient.get(`/financialaccount/v1/profiles${scope(account)}`);
  return (data?.data ?? {}) as PayProfile;
};
export const savePayProfile = async (account: Pick<PayAccount, 'id' | 'type'>, profile: PayProfile) =>
  apiGatewayClient.post('/financialaccount/v1/profiles', {
    centerid: account.type === 'centerid' ? account.id : '',
    name: profile.name ?? '',
    national_id: profile.national_id ?? '',
    registration_number: profile.registration_number ?? '',
    economic_code: profile.economic_code ?? '',
    postal_code: profile.postal_code ?? '',
    phone: profile.phone ?? '',
    address: profile.address ?? '',
  });

export const bankAccountsKey = (account: Pick<PayAccount, 'id' | 'type'>) =>
  ['payment-settings', 'bank-accounts', account.type, account.id] as const;
export const getBankAccounts = async (account: Pick<PayAccount, 'id' | 'type'>): Promise<BankAccount[]> => {
  const { data } = await apiGatewayClient.get(`/financialaccount/v1/useraccounts${scope(account)}`);
  return list<BankAccount>(data);
};

export const addBankAccountByCard = async (account: Pick<PayAccount, 'id' | 'type'>, cardNumber: string) =>
  apiGatewayClient.post('/financialaccount/v1/useraccount', {
    cardid: cardNumber,
    centerid: account.type === 'centerid' ? account.id : '',
    iban: '',
    account_number: '',
    bank_name: '',
    owner_name: '',
  });

export const addBankAccountByIban = async (
  account: Pick<PayAccount, 'id' | 'type'>,
  input: { iban: string; paymentNumber: string; inquiry: IbanInquiry },
) =>
  apiGatewayClient.post('/financialaccount/v1/useraccount', {
    iban: `IR${input.iban}`,
    centerid: account.type === 'centerid' ? account.id : '',
    payment_number: input.paymentNumber,
    account_number: input.inquiry.accountNumber,
    bank_name: input.inquiry.bankName,
    owner_name: input.inquiry.ownerName,
  });

export const deleteBankAccount = async (accountId: number | string) =>
  apiGatewayClient.put('/financialaccount/v1/useraccounts-put', undefined, { params: { accountid: accountId } });

/** IBAN without the `IR` prefix (24 digits) → owner, account number and bank. */
export const inquireIban = async (iban: string): Promise<IbanInquiry> => {
  const { data } = await apiGatewayClient.get('/ganjname/v1/iban-inquiry/', { params: { iban: `IR${iban}` } });
  const result = data?.data ?? {};
  const owner = result.account_owners?.[0];
  return {
    ownerName: [owner?.firstName, owner?.lastName].filter(Boolean).join(' '),
    accountNumber: result.account_number ?? '',
    bankName: result.bank_name ?? '',
  };
};

export const recurringKey = (account: Pick<PayAccount, 'id' | 'type'>) =>
  ['payment-settings', 'recurring', account.type, account.id] as const;
export const getRecurringSettlement = async (account: Pick<PayAccount, 'id' | 'type'>): Promise<RecurringSettlement | null> => {
  const { data } = await apiGatewayClient.get(`/ganjname/v1/recurring-settlement${scope(account)}`);
  const first = list<RecurringSettlement>(data)[0];
  return first?.accountid != null && first.accountid !== '' ? first : null;
};
export const enableRecurringSettlement = async (accountId: number | string) =>
  apiGatewayClient.post('/ganjname/v1/recurring-settlement', { accountid: accountId });
export const disableRecurringSettlement = async (accountId: number | string) =>
  apiGatewayClient.put('/ganjname/v1/recurring-settlement', { accountid: accountId });
export const setSettlementSms = async (settlementRequestId: number | string, smsAlert: boolean) =>
  apiGatewayClient.put(`/ganjname/v1/settlements/${settlementRequestId}`, { sms_alert: smsAlert });
