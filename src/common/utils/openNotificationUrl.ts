import { platformNotificationUrl } from '@/common/apis/services/notifications/links';
import type { NextRouter } from 'next/router';

/**
 * Follow a notification link: `#id` scrolls on the page, paths and links to the
 * current host use the router, other paziresh24.com URLs load. Off-platform
 * links are ignored.
 */
export function openNotificationUrl(url: string, router: Pick<NextRouter, 'push'>): void {
  const target = platformNotificationUrl(url);
  if (!target) return;
  if (target.startsWith('#')) {
    document.getElementById(target.slice(1))?.scrollIntoView({ behavior: 'smooth' });
    return;
  }
  if (target.startsWith('/')) {
    void router.push(target);
    return;
  }
  const parsed = new URL(target);
  if (parsed.host === window.location.host) {
    void router.push(`${parsed.pathname}${parsed.search}${parsed.hash}`);
    return;
  }
  window.location.assign(target);
}
