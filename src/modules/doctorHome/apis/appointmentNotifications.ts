import axios from 'axios';

/**
 * Automatic appointment SMS («اطلاع‌رسانی»): port of Nelson's /notifications
 * (apps/nelson-front/src/features/appointment-notifications). Same apigw endpoints; a rule is
 * keyed by event × receiver, so editing keeps both and only changes the text and attachments.
 */
const API = 'https://apigw.paziresh24.com';
const client = axios.create({ withCredentials: true });

export type SmsToken = 'drname' | 'patientname' | 'refid' | 'booktime';

export type SmsRule = {
  receivers: string;
  events: string;
  channels: string;
  content: string;
  objectofcontent?: string | string[];
  Title?: string;
};

export type CatalogItem = { name: string; Title: string };

export const SMS_TOKENS: Array<{ id: SmsToken; label: string; sample: string }> = [
  { id: 'drname', label: 'نام پزشک', sample: '[نام پزشک]' },
  { id: 'patientname', label: 'نام بیمار', sample: '[نام بیمار]' },
  { id: 'refid', label: 'کد پیگیری', sample: '[کدپیگیری]' },
  { id: 'booktime', label: 'زمان نوبت', sample: '[زمان نوبت]' },
];

export const DEFAULT_TOKENS: SmsToken[] = ['patientname', 'booktime'];

/** A patient must always be able to tell which doctor the text is from and quote its tracking code. */
export const REQUIRED_PATIENT_TOKENS: SmsToken[] = ['drname', 'refid'];
export const requiredTokens = (receiver: string): SmsToken[] => (receiver === 'patient' ? REQUIRED_PATIENT_TOKENS : []);
/** The attachments a new message starts with: the patient's always carry the doctor's name and the tracking code. */
export const defaultTokens = (receiver: string): SmsToken[] => withRequiredTokens(receiver, DEFAULT_TOKENS);
/** Adds whatever this receiver must always get, in the order the lines are printed. */
export const withRequiredTokens = (receiver: string, tokens: SmsToken[]): SmsToken[] => {
  const all = new Set<SmsToken>([...tokens, ...requiredTokens(receiver)]);
  return SMS_TOKENS.map(t => t.id).filter(id => all.has(id));
};

const RECEIVER_LABELS: Record<string, string> = { doctor: 'پزشک', assistant: 'منشی', patient: 'بیمار' };
const EVENT_LABELS: Record<string, string> = {
  'submit-book': 'ثبت نوبت',
  'delete-book': 'لغو نوبت',
  'remind-book': 'یادآور نوبت',
};

/** Nelson's default text per event × receiver. */
const DEFAULT_TEXT: Record<string, string> = {
  'submit-book:doctor': 'یک نوبت جدید ثبت شد',
  'submit-book:assistant': 'یک نوبت جدید ثبت شد',
  'submit-book:patient': 'نوبت شما با موفقیت ثبت شد',
  'delete-book:doctor': 'یک نوبت لغو شد',
  'delete-book:assistant': 'یک نوبت لغو شد',
  'delete-book:patient': 'نوبت شما لغو شد',
  'remind-book:patient': 'یادآوری نوبت',
};

export const receiverLabel = (code: string, title?: string) => title?.trim() || RECEIVER_LABELS[code] || code;
export const eventLabel = (code: string, title?: string) => title?.trim() || EVENT_LABELS[code] || code;
export const defaultSmsText = (event: string, receiver: string) => DEFAULT_TEXT[`${event}:${receiver}`] ?? '';
/** A reminder goes to the patient only (same rule as Nelson). */
export const receiversForEvent = <T extends { name: string }>(event: string, receivers: T[]) =>
  event === 'remind-book' ? receivers.filter(r => r.name === 'patient') : receivers;

/** Stored content may be wrapped in <p>. */
export const stripContent = (raw: string) =>
  String(raw || '')
    .replace(/<\/?p[^>]*>/gi, '')
    .trim();

export function parseTokens(raw: unknown): SmsToken[] {
  let list: unknown = raw;
  if (typeof raw === 'string') {
    try {
      list = JSON.parse(raw);
    } catch {
      list = raw.split(',').map(s => s.trim());
    }
  }
  return Array.isArray(list) ? (list.filter(t => SMS_TOKENS.some(k => k.id === t)) as SmsToken[]) : [];
}

/** Real-looking values for previews, so a sample reads like a message a patient really gets. */
export const SMS_EXAMPLE: Partial<Record<SmsToken, string>> = { patientname: 'علی رضایی', booktime: 'فردا ساعت ۱۰:۳۰', refid: '۴۸۲۱۷۳' };

export function smsPreview(content: string, tokens: SmsToken[], doctorName: string, values?: Partial<Record<SmsToken, string>>) {
  const lines = SMS_TOKENS.filter(t => tokens.includes(t.id)).map(
    t => `${t.label}: ${t.id === 'drname' && doctorName ? doctorName : values?.[t.id] ?? t.sample}`,
  );
  return [stripContent(content), ...lines].filter(Boolean).join('\n');
}

function normalizeList(payload: unknown): SmsRule[] {
  if (!payload) return [];
  if (Array.isArray(payload)) {
    const first = payload[0] as { list?: unknown } | undefined;
    return Array.isArray(first?.list) ? (first!.list as SmsRule[]) : (payload as SmsRule[]);
  }
  const obj = payload as { list?: unknown; data?: unknown };
  if (Array.isArray(obj.list)) return obj.list as SmsRule[];
  if (obj.data) return normalizeList(obj.data);
  return [];
}

export const smsRulesQueryKey = (userId?: string | number) => ['appointment-sms-rules', userId] as const;

export async function getSmsRules(userId: string | number): Promise<SmsRule[]> {
  const { data } = await client.get(`${API}/v1/get-notification-setting`, { params: { user_id: userId } });
  return normalizeList(data);
}

export async function getSmsCatalog(): Promise<{ events: CatalogItem[]; receivers: CatalogItem[] }> {
  const [events, receivers] = await Promise.all([client.get(`${API}/v1/martin/events`), client.get(`${API}/v1/martin/receivers`)]);
  return {
    events: Array.isArray(events.data) ? events.data : [],
    receivers: Array.isArray(receivers.data) ? receivers.data : [],
  };
}

/** Create or replace the rule for this event × receiver. */
export async function saveSmsRule(input: {
  userId: string | number;
  event: string;
  receiver: string;
  content: string;
  tokens: SmsToken[];
}): Promise<void> {
  const { data } = await client.get(`${API}/v1/martin/check-kavenegar-apikey`, {
    params: {
      receivers: input.receiver,
      events: input.event,
      channels: 'sms',
      user_id: input.userId,
      content: input.content,
      // whatever the editor sent, a patient's text never goes out without the doctor's name and the tracking code
      objectofcontent: JSON.stringify(withRequiredTokens(input.receiver, input.tokens)),
    },
  });
  if (data?.message !== 'successful') throw new Error(data?.message || 'save failed');
}

export async function deleteSmsRule(rule: SmsRule): Promise<void> {
  await client.post(`${API}/v1/n8n-nelson/webhook/martin/delete-workflow`, null, {
    params: {
      receivers: rule.receivers,
      events: rule.events,
      channels: rule.channels || 'sms',
      content: rule.content,
      objectofcontent: typeof rule.objectofcontent === 'string' ? rule.objectofcontent : JSON.stringify(rule.objectofcontent ?? []),
    },
  });
}
