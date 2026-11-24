import { splunkInstance } from '@/common/services/splunk';

// Mobile hamburger menu usage (index «homepage», group «mobile-menu»): open → group_open → link_click.
// `page` lets us split opens/clicks by the screen the menu was opened on.
type MenuEvent = 'menu_open' | 'group_open' | 'link_click';

export const sendMenuEvent = (type: MenuEvent, data: Record<string, string | undefined> = {}) => {
  try {
    splunkInstance('homepage').sendEvent({
      group: 'mobile-menu',
      type,
      event: { page: typeof window === 'undefined' ? undefined : window.location.pathname, ...data },
    });
  } catch {
    // analytics must never break the menu
  }
};
