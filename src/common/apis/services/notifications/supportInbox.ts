import axios from 'axios';
import { getCookie } from 'cookies-next';
import type { InboxItem } from './inbox';

/** A notification of the site's inbox, or of support (the bell's «پشتیبانی» category). */
export type BellItem = InboxItem & { category?: 'support' };

export const supportInboxQueryKey = ['support-inbox'] as const;

/** The support backend: the one support.paziresh24.com itself talks to. */
const SUPPORT_API = 'https://support-back.paziresh24.com/api/external';

/** The path of a support request inside the site (the native support). */
export const supportTicketUrl = (ticketId: number | string) => `/_/support/chats/${ticketId}/`;

type SupportNotificationRow = {
  id: number | string;
  message?: string | null;
  ticket_id?: number | string | null;
  is_read?: boolean | number | null;
  created_at?: string | null;
};

function authHeaders() {
  const headers: Record<string, string> = {};
  const gozargah = getCookie('gozargah_token');
  if (typeof gozargah === 'string' && gozargah) headers.Authorization = `Bearer ${gozargah}`;
  return { withCredentials: true as const, headers };
}

/**
 * One row per request, the newest message of it: support sends a notification per message, and five
 * of them for the same request are one thing to look at (as on the support site).
 */
export function toSupportItems(rows: SupportNotificationRow[]): BellItem[] {
  const byTicket = new Map<string, { latest: SupportNotificationRow; count: number; unread: boolean }>();
  for (const row of rows) {
    const key = row.ticket_id != null ? String(row.ticket_id) : `n${row.id}`;
    const unread = !row.is_read;
    const seen = byTicket.get(key);
    if (!seen) {
      byTicket.set(key, { latest: row, count: 1, unread });
      continue;
    }
    seen.count += 1;
    seen.unread = seen.unread || unread;
    if (String(row.created_at ?? '') > String(seen.latest.created_at ?? '')) seen.latest = row;
  }
  return [...byTicket.values()]
    .map(({ latest, count, unread }) => ({
      id: `support:${latest.id}`,
      title: count > 1 ? `پشتیبانی · ${count.toLocaleString('fa-IR')} پیام جدید` : 'پشتیبانی',
      body: latest.message ?? '',
      url: latest.ticket_id != null ? supportTicketUrl(latest.ticket_id) : null,
      created_at: latest.created_at ?? '',
      read: !unread,
      category: 'support' as const,
    }))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

/** Support's own notifications of the signed-in user (it lists the unread ones). */
export async function getSupportInbox(): Promise<BellItem[]> {
  const { data } = await axios.get<{ data?: SupportNotificationRow[] }>(`${SUPPORT_API}/notifications`, authHeaders());
  return toSupportItems(Array.isArray(data?.data) ? data.data : []);
}

/** Support can only mark all of a user's notifications as read, not one. */
export async function markSupportInboxRead(): Promise<void> {
  await axios.post(`${SUPPORT_API}/notifications/mark-as-read`, undefined, authHeaders());
}
