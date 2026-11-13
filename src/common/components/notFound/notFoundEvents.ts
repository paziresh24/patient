import { splunkInstance } from '@/common/services/splunk';
import { detectBot, getClientUserAgent } from '@/common/utils/detectBot';

/** Which page drew the 404: the generic error page, or the doctor / center profile error page. */
export type NotFoundSource = 'site' | 'doctor_profile' | 'center_profile';

const clip = (value: unknown, max = 300) => (typeof value === 'string' ? value.slice(0, max) : null);

/** Origin + path only: a query string (receipt, payment callback) or a hash never goes to Splunk. */
export const withoutQuery = (url: string | null | undefined): string | null => {
  if (!url) return null;
  try {
    const u = new URL(url, 'https://www.paziresh24.com');
    return clip(/^[a-z]+:/i.test(url) ? `${u.origin}${u.pathname}` : u.pathname, 500);
  } catch {
    return clip(url.split(/[?#]/)[0], 500);
  }
};

/**
 * Splunk (doctor-profile index; HEC adds current_url, terminal_id and the navigation context:
 * nav_type, prev_path, entry_referrer, landing_path):
 *   index=* event_group=not_found_page event_type=view|click
 * Never throws and never blocks the page.
 */
export function sendNotFoundEvent(type: 'view' | 'click', source: NotFoundSource, status: number, event: Record<string, unknown> = {}) {
  try {
    if (typeof window === 'undefined') return;
    const ua = getClientUserAgent();
    void splunkInstance('doctor-profile')
      .sendEvent({
        group: 'not_found_page',
        type,
        keepalive: type === 'click',
        event: {
          source,
          status,
          path: window.location.pathname,
          referrer: withoutQuery(document.referrer),
          history_length: window.history.length,
          is_bot: detectBot(ua),
          user_agent: ua,
          ...event,
        },
      })
      .catch(() => undefined);
  } catch {
    // analytics must never break the page
  }
}

/**
 * What a click hit: our own buttons carry data-nf-action. For any other link (header, footer) only its path and region —
 * never its text: the header's account menu shows the user's name and phone number.
 */
export const describeClick = (target: EventTarget | null) => {
  const el = target instanceof Element ? target.closest('a,button,[role="button"]') : null;
  if (!el) return null;
  const region = el.closest('[data-not-found]')
    ? 'content'
    : el.closest('[data-site-header]') || el.closest('header')
    ? 'header'
    : el.closest('footer')
    ? 'footer'
    : 'other';
  const action = el.getAttribute('data-nf-action');
  return {
    action: action ?? 'link',
    region,
    element: el.tagName.toLowerCase(),
    href: withoutQuery(el.getAttribute('href')),
    text: action ? clip((el.textContent ?? '').replace(/\s+/g, ' ').trim(), 80) : null,
  };
};
