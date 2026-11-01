import fa from './messages.fa.json';
import { normalizePaymentStatus } from './utils/payment';

export type Messages = typeof fa;

export const t = <S extends keyof Messages>(section: S, key: keyof Messages[S]): string =>
  String((fa[section] as Record<string, unknown>)[key as string] ?? '');

export const tf = <S extends keyof Messages>(
  section: S,
  key: keyof Messages[S],
  vars: Record<string, string | number>,
): string =>
  t(section, key).replace(/\{\{\s*(\w+)\s*\}\}/g, (_, name: string) => (name in vars ? String(vars[name]) : ''));

export const paymentStatusLabel = (status?: string): string => {
  if (status == null || String(status).trim() === '') return t('common', 'dash');
  const map: Record<string, keyof Messages['payment']> = {
    paid: 'paid',
    not_paid: 'notPaid',
    pay_at_clinic: 'payAtClinic',
    refunded: 'refunded',
    refund_request: 'refundRequest',
    'not-need-to-pay': 'notNeedToPay',
  };
  const key = map[normalizePaymentStatus(status)];
  return t('payment', key ?? 'notNeedToPay');
};
