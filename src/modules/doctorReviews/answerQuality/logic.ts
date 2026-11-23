import type { AnswerQualityData, AttachmentKind, ExcerptItem } from './api';

/** Below this many evaluated visits a monthly rate is not shown. */
export const MIN_BOOKS = 5;

/** The placeholder the analysis stores when the patient sent only files. */
export const FILE_ONLY_CONCERN = '(ارسال تصویر یا فایل بدون متن)';

export const SEEN_KEY = 'ravi_aq_seen_month';

export const currentMonthKey = (date = new Date()) => `${date.getFullYear()}-${date.getMonth() + 1}`;

/** The doctor answered «کاربردی بود؟» for this report: the reviews page then shows it quietly. */
const REVIEWED_KEY = 'ravi_aq_reviewed';
export const REVIEWED_EVENT = 'ravi-aq-reviewed';
export const reviewedKey = (insightId: number | null) => `${REVIEWED_KEY}:${insightId ?? `month-${currentMonthKey()}`}`;

export const isReviewed = (insightId: number | null): boolean => {
  try {
    return localStorage.getItem(reviewedKey(insightId)) != null;
  } catch {
    return false;
  }
};

export const markReviewed = (insightId: number | null, agreed: boolean) => {
  try {
    localStorage.setItem(reviewedKey(insightId), agreed ? 'agreed' : 'disagreed');
    window.dispatchEvent(new Event(REVIEWED_EVENT));
  } catch {
    // only changes how loudly the page shows the report
  }
};

export function statusLabel(rate: number): string {
  if (rate >= 95) return 'پوشش کامل سوالات';
  if (rate >= 85) return 'خوب، با کمی جای بهبود';
  return 'نیاز به توجه در پوشش کامل سوالات';
}

const ATTACHMENT_NOUN: Record<AttachmentKind, string> = {
  image: 'تصویر',
  pdf: 'فایل PDF',
  audio: 'پیام صوتی',
  file: 'فایل',
};

/** «یک تصویر», «۲ تصویر», «۱ تصویر و ۱ فایل PDF». */
export function filesLabel(kinds: AttachmentKind[]): string {
  if (kinds.length === 1) return `یک ${ATTACHMENT_NOUN[kinds[0]]}`;
  const counts = new Map<AttachmentKind, number>();
  kinds.forEach(kind => counts.set(kind, (counts.get(kind) || 0) + 1));
  return Array.from(counts)
    .map(([kind, n]) => `${n.toLocaleString('fa-IR')} ${ATTACHMENT_NOUN[kind]}`)
    .join(' و ');
}

export type ExcerptRow = ExcerptItem & { files?: AttachmentKind[] };

/** Consecutive file-only patient messages become one row («بیمار ۲ تصویر فرستاد»). */
export function groupFileMessages(excerpt: ExcerptItem[]): ExcerptRow[] {
  const rows: ExcerptRow[] = [];
  for (const message of excerpt) {
    const prev = rows[rows.length - 1];
    if (message.attachment && message.role === 'patient' && prev?.files && prev.role === 'patient') {
      prev.files.push(message.attachment);
      prev.highlight = Boolean(prev.highlight || message.highlight);
      continue;
    }
    rows.push(message.attachment ? { ...message, files: [message.attachment] } : { ...message });
  }
  return rows;
}

/** «۲۵ آبان» and «۲۰:۱۵» in Tehran time, or null. */
export function faDayTime(iso: string | null | undefined): { day: string; time: string } | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const day = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { timeZone: 'Asia/Tehran', day: 'numeric', month: 'long' }).format(date);
  const time = new Intl.DateTimeFormat('fa-IR', { timeZone: 'Asia/Tehran', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(date);
  return { day, time };
}

/** True when a doctor message follows the last highlighted (unanswered) patient message. */
export function doctorRepliedAfter(excerpt: { role: string; highlight?: boolean }[]): boolean {
  let last = -1;
  excerpt.forEach((message, index) => {
    if (message.highlight) last = index;
  });
  return excerpt.slice(last + 1).some(message => message.role === 'doctor');
}

const nameFromSlug = (slug: string) =>
  slug
    .replace(/-\d+$/, '')
    .replace(/^(دکتر|کارشناس)-/, '')
    .split('-')
    .filter(Boolean)
    .join(' ');

export function displayName(slug: string, me: { name?: string; family?: string } = {}): string {
  const title = slug.startsWith('کارشناس-') ? '' : 'دکتر ';
  const fullName = [me.name, me.family]
    .map(part => (part || '').trim())
    .filter(Boolean)
    .join(' ');
  return `${title}${fullName || nameFromSlug(slug)}`.trim();
}

/** What the page shows for this month's data. */
export function summarize(data: AnswerQualityData) {
  const month = data.current_month;
  const enough = Boolean(month && month.n_books >= MIN_BOOKS);
  const rate = enough && month && month.answered_rate != null ? Math.round(month.answered_rate) : null;
  const perfect = Boolean(enough && month?.answered_rate === 100 && !data.insight);
  return { month, rate, perfect };
}
