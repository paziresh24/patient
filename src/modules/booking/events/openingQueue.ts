import { splunkInstance } from '@/common/services/splunk';

/**
 * What patients do with a doctor's opening on the profile (owner 2026-11-22: «دیتای این صف رو، مثل میزان کلیک روی
 * دکمه … یوزر ایجنتش، شماره کاربر، ترمینال آیدی … تا بتونیم تغییرات رو مشخص کنیم»). Shelter Splunk, index
 * booking_events (the site's `booking` instance: it adds current_url, terminal_id, is_application and the navigation
 * context), event_group `opening_queue`. The queue service's own record of the same ticket (opening-queue-db) joins
 * on ticket_id / user_id.
 *
 * event_type:
 *   phase_view      the card is shown in a phase (before, open, waiting, closed, booked, not_booked), once per phase
 *   login_click     «ورود به حساب کاربری» before the start
 *   get_turn_click  «دریافت نوبت» (is_login: whether the sign-in comes first)
 *   service_select  a service in the sheet
 *   patient_select  who the turn is for (is_self: the account holder)
 *   submit          «ثبت درخواست نوبت»: result ok | late | error, error_code, response_ms
 *   receipt_open    to the receipt or factor (auto: carried there when the turn came while watching)
 *   substitute_click the «پزشک جایگزین» offer after no turn
 */
export interface OpeningQueueEventContext {
  slug: string;
  center_id: string;
  user_center_id?: string;
  server_id?: string;
  opens_at?: string;
  phase?: string;
  /** the page's clock, set to the service's (ms) */
  now?: number;
  user_id?: string | number;
  ticket_id?: string;
  ticket_state?: string;
}

export const sendOpeningQueueEvent = (type: string, context: OpeningQueueEventContext, extra: Record<string, unknown> = {}) => {
  if (typeof window === 'undefined') return;
  const opensAt = context.opens_at ? Date.parse(context.opens_at) : NaN;
  const now = context.now ?? Date.now();
  try {
    splunkInstance('booking').sendEvent({
      group: 'opening_queue',
      type,
      event: {
        slug: context.slug,
        center_id: context.center_id,
        user_center_id: context.user_center_id ?? null,
        server_id: context.server_id ?? null,
        opens_at: context.opens_at ?? null,
        phase: context.phase ?? null,
        // seconds from the start of registering (negative before it): what changes when, minute by minute
        seconds_from_open: Number.isFinite(opensAt) ? Math.round((now - opensAt) / 100) / 10 : null,
        user_id: context.user_id != null ? String(context.user_id) : null,
        ticket_id: context.ticket_id ?? null,
        ticket_state: context.ticket_state ?? null,
        user_agent: window.navigator.userAgent,
        screen: `${window.screen?.width ?? ''}x${window.screen?.height ?? ''}`,
        client_time: new Date().toISOString(),
        ...extra,
      },
      keepalive: type === 'receipt_open' || type === 'substitute_click',
    });
  } catch {
    // analytics never stands in the patient's way
  }
};
