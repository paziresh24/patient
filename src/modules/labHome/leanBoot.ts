/**
 * The lean home's own boot work (its chunk loads right after hydration; leanHome.tsx).
 * - GrowthBook starts loading the flags at once, as `_app` did on hydration (the search box reads flags; the
 *   session island repeats the same calls later, which GrowthBook dedupes).
 * - `home-page-load` (Splunk), the event today's home body sends on mount — same group/type/payload.
 */
import { growthbook, isEnabledGrowthbook } from '@/common/growthbook/client';
import { splunkInstance } from '@/common/services/splunk';
import { decideHomeHintArm } from '@/modules/search/hooks/useSearchHint';
import { getCookie } from 'cookies-next';

export const startLeanBoot = () => {
  if (!isEnabledGrowthbook) return;
  void growthbook.loadFeatures({
    autoRefresh: true,
    skipCache: new URLSearchParams(location.search).get('skipFlagsCache') === 'true',
  });
  growthbook.setAttributes({
    ...growthbook.getAttributes(),
    id: getCookie('terminal_id'),
    url: location.href,
    host: location.host,
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  });
};

export const sendHomePageLoad = ({ healthAssistantsButton }: { healthAssistantsButton: boolean }) => {
  splunkInstance('homepage').sendEvent({
    group: 'home-page-load',
    type: 'home-page-load',
    event: {
      features: {
        'health-assistants-button': healthAssistantsButton,
        // Home search-hint experiment arm (null = outside it). The lean home never serves a partner host.
        'search-hint-arm': decideHomeHintArm(),
      },
    },
  });
};
