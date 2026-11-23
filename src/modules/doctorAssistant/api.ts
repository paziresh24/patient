import { getDoctorProfile } from '@/modules/doctorPanel/apis/myPatients';
import { SUPPORT_API_BASE } from '@/modules/hami/app/support/mode';

/**
 * The assistant is a support ticket underneath (department 4, the doctors' one): the first message files it,
 * the agent that answers support tickets by default answers it, follow-ups are replies on the same ticket.
 * Filed the new way support files requests (hami/app/support/SupportNewRequest.jsx): the doctor never picks a subject,
 * support's own triage reads the text and picks the doctors' category, so the request lands where that topic is
 * answered instead of «سایر» (owner, 2026-11-23: «از شیوه جدید ثبت درخواست support استفاده کنی … تا ai بتواند
 * دسته‌بندی رو تشخیص بده»).
 */
const DEPARTMENT = 4;
const SERVICE = 1;
/** «سایر» of the doctors' department: what support's triage itself falls back to, and ours when it cannot be reached. */
const FALLBACK_CATEGORY = 21;
/** Triage never holds a request up for long: past this, it is filed under the fallback. */
const TRIAGE_TIMEOUT_MS = 8000;

const base = () => SUPPORT_API_BASE.replace(/\/$/, '');

/** A file on a message: support signs the url for a while, so it is re-read with the thread, never kept for long. */
export type AssistantAttachment = { url: string; mimetype: string; name: string; thumb?: string };
export type AssistantMessage = {
  id: string | number;
  body: string;
  createdAt: string;
  mine: boolean;
  attachments?: AssistantAttachment[];
};

/** What the composer sends in place of text with a voice note — the voice itself is what the bubble shows. */
export const VOICE_ONLY_BODY = 'پیام صوتی';

/** Support stores message bodies as HTML; the floating card shows plain text. */
export const plainText = (html: string) =>
  String(html ?? '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>\s*<p[^>]*>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&zwnj;/g, '‌')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

/** The «(از صفحهٔ «…» در پنل)» line added for the agent is not something the doctor wrote. */
const withoutPageNote = (body: string) => body.replace(/\s*\(از صفحهٔ «[^»]*» در پنل\)\s*$/, '');

/** «voice-….webm» / «.m4a» — the extension support uses to show a player. */
export const voiceFileName = (voice: Blob) =>
  `voice-${Date.now()}.${voice.type.includes('mp4') ? 'm4a' : voice.type.includes('ogg') ? 'ogg' : 'webm'}`;

const errorOf = async (res: Response, fallback: string) => {
  const json = await res.json().catch(() => ({}));
  return new Error((json as any)?.message || fallback);
};

/** Support's triage for the doctors' department (POST /tickets/triage, department «doctor»): the category for this text. */
export async function categoryOf(text: string): Promise<number> {
  if (!text || text === VOICE_ONLY_BODY) return FALLBACK_CATEGORY;
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TRIAGE_TIMEOUT_MS);
  try {
    const res = await fetch(`${base()}/tickets/triage`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, department: 'doctor' }),
      signal: abort.signal,
    });
    if (!res.ok) return FALLBACK_CATEGORY;
    const json: any = await res.json().catch(() => ({}));
    return Number(json?.data?.category_id) || FALLBACK_CATEGORY;
  } catch {
    return FALLBACK_CATEGORY;
  } finally {
    clearTimeout(timer);
  }
}

export async function createAssistantTicket(text: string, pageLabel?: string, voice?: Blob | null): Promise<string> {
  const body = text.trim() || VOICE_ONLY_BODY;
  const [profile, category]: [any, number] = await Promise.all([getDoctorProfile().catch(() => ({})), categoryOf(body)]);
  const form = new FormData();
  const firstLine = body.split('\n')[0];
  form.append('title', firstLine.length > 60 ? `${firstLine.slice(0, 57)}…` : firstLine);
  form.append('content', pageLabel ? `${body}\n\n(از صفحهٔ «${pageLabel}» در پنل)` : body);
  if (voice) form.append('attachments[]', voice, voiceFileName(voice));
  form.append('to_department', String(DEPARTMENT));
  form.append('ticket_category_id', String(category));
  form.append('service_id', String(SERVICE));
  form.append('importance', '2');
  // the agent does the work inside the doctor's own panel: it needs the same «ورود به حساب» a support agent gets
  form.append('support_login_access', 'yes');
  const fullName = `${profile?.name ?? ''} ${profile?.family ?? ''}`.trim();
  const fields: { id: number; value: string }[] = [];
  if (fullName) fields.push({ id: 13, value: fullName });
  if (profile?.medical_code) fields.push({ id: 14, value: String(profile.medical_code) });
  if (fields.length) form.append('custom_fields', JSON.stringify(fields));

  const res = await fetch(`${base()}/tickets`, { method: 'POST', credentials: 'include', body: form });
  if (!res.ok) throw await errorOf(res, 'درخواست ثبت نشد. دوباره بفرستید.');
  const json: any = await res.json().catch(() => ({}));
  if (!json?.data?.id) throw new Error('درخواست ثبت نشد. دوباره بفرستید.');
  return String(json.data.id);
}

/** Support took the request but not this reply (closed for days, or no longer the doctor's): open a new one instead. */
export const isReplyRefused = (e: unknown) => Boolean((e as { replyRefused?: boolean })?.replyRefused);

export async function replyToAssistant(ticketId: string, text: string, voice?: Blob | null): Promise<void> {
  const form = new FormData();
  form.append('content', text.trim() || VOICE_ONLY_BODY);
  if (voice) form.append('attachments[]', voice, voiceFileName(voice));
  const res = await fetch(`${base()}/tickets/${encodeURIComponent(ticketId)}`, {
    method: 'POST',
    credentials: 'include',
    body: form,
  });
  if ([400, 403, 404].includes(res.status)) throw Object.assign(await errorOf(res, ''), { replyRefused: true });
  if (!res.ok) throw await errorOf(res, 'پیام فرستاده نشد. دوباره بفرستید.');
}

/** The thread as the doctor sees it: their messages and the answers; private notes and system lines are not theirs. */
export async function fetchAssistantThread(ticketId: string): Promise<{ ticketId: string; messages: AssistantMessage[] }> {
  const res = await fetch(`${base()}/tickets/${encodeURIComponent(ticketId)}`, { credentials: 'include' });
  const json: any = await res.json().catch(() => ({}));
  // support merges duplicate tickets: follow the one the conversation went on in
  if (json?.status === 'MERGED' && json?.data?.merged_into_ticket_id) {
    return fetchAssistantThread(String(json.data.merged_into_ticket_id));
  }
  if (!res.ok) throw new Error('خواندن جواب انجام نشد.');
  const contents: any[] = Array.isArray(json?.data?.contents) ? json.data.contents : [];
  const messages = contents
    .filter(m => !m?.system && !m?.private)
    .map(m => ({
      id: m.id,
      body: m.owner ? withoutPageNote(plainText(m.body)) : plainText(m.body),
      createdAt: String(m.created_at ?? ''),
      mine: Boolean(m.owner),
      attachments: (Array.isArray(m.attachments) ? m.attachments : [])
        .filter((a: any) => a?.url)
        .map((a: any) => ({
          url: String(a.url),
          mimetype: String(a.mimetype ?? ''),
          name: String(a.name ?? ''),
          ...(a.thumbnail_url ? { thumb: String(a.thumbnail_url) } : {}),
        })),
    }))
    .filter(m => m.body || m.attachments.length);
  return { ticketId, messages };
}

/** Answers that came after the doctor's last message — what the floating card shows. */
export const answersAfterLastQuestion = (messages: AssistantMessage[]) => {
  let lastMine = -1;
  messages.forEach((m, i) => {
    if (m.mine) lastMine = i;
  });
  return messages.slice(lastMine + 1).filter(m => !m.mine);
};

export type RequestStatus = 'working' | 'needs_you' | 'done';

/**
 * Where a request stands, as the doctor reads it: no answer yet = the assistant is on it; an answer that ends
 * in a question = it is waiting for the doctor; any other answer = done.
 */
export const statusOf = (messages: AssistantMessage[]): { status: RequestStatus; answers: AssistantMessage[] } => {
  const answers = answersAfterLastQuestion(messages);
  if (!answers.length) return { status: 'working', answers };
  const last = answers[answers.length - 1].body;
  return { status: /[؟?]\s*$/.test(last) ? 'needs_you' : 'done', answers };
};
