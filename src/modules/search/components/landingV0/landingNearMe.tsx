import LocationIcon from '@/common/components/icons/location';
import { useSearchStore } from '@/modules/search/store/search';
import { useRouter } from 'next/router';
import { useRef, useState } from 'react';
import { NEAR_ME_DENIED, NEAR_ME_FAILED, NEAR_ME_WAIT } from './landingContent';
import { LandingCtx, rememberClick, track } from './landingTrack';
import { landingUrl } from './landingVariant';

/**
 * Our preview link only (review 2026-11-11): «نزدیک‌ترین به من» as the first chip of the neighbourhoods — the same as the
 * page's «نزدیک من» quick action (the browser's location on the all-Iran list, the search box set to «اطراف من»), for a
 * visitor who would rather not look for their neighbourhood by name.
 */
export const NearMeChip = ({ ctx }: { ctx: LandingCtx }) => {
  const router = useRouter();
  const setCity = useSearchStore(state => state.setCity);
  const setGeoLocation = useSearchStore(state => state.setGeoLocation);
  const pending = useRef(false);
  const [state, setState] = useState<'idle' | 'wait' | 'denied' | 'failed'>('idle');
  const go = () => {
    track('landing_item_click', { ...ctx, block_id: 'areas', item_type: 'near_me', item_id: 'near_me', item_position: 0 });
    const geo = (outcome: string) => track('landing_geo', { ...ctx, outcome, block_id: 'areas' });
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setState('failed');
      return geo('no_api');
    }
    if (pending.current) return;
    pending.current = true;
    setState('wait');
    const from = window.location.pathname + window.location.search;
    navigator.geolocation.getCurrentPosition(
      position => {
        pending.current = false;
        setState('idle');
        if (window.location.pathname + window.location.search !== from) return geo('stale');
        geo('ok');
        const lat = position.coords.latitude;
        const lon = position.coords.longitude;
        setCity({ id: '-1', name: 'همه شهرها', en_slug: 'ir', province_id: '-1', is_aroundme: true });
        setGeoLocation({ lat, lon });
        const href = landingUrl('/s/', { lat: String(lat), lon: String(lon) }, 'areas', 0);
        rememberClick({ ...ctx, block_id: 'areas', item_type: 'near_me', item_id: 'near_me', item_position: 0, target_url: href });
        router.push(href, undefined, { shallow: true, scroll: true });
      },
      error => {
        pending.current = false;
        const outcome = ({ 1: 'denied', 2: 'unavailable', 3: 'timeout' } as Record<number, string>)[error?.code] ?? 'error';
        setState(outcome === 'denied' ? 'denied' : 'failed');
        geo(outcome);
      },
      { timeout: 10000, maximumAge: 5 * 60 * 1000 },
    );
  };
  return (
    <button
      type="button"
      onClick={go}
      title={state === 'denied' ? NEAR_ME_DENIED : state === 'failed' ? NEAR_ME_FAILED : undefined}
      className="inline-flex items-center gap-1 py-2.5 text-sm font-semibold border rounded-full shrink-0 px-3.5 bg-white border-slate-200 text-slate-700"
      data-testid="landing-near-me"
    >
      <LocationIcon className="w-4 h-4 text-slate-500" />
      {state === 'wait' ? NEAR_ME_WAIT : state === 'denied' ? 'اجازه‌ی موقعیت داده نشد' : state === 'failed' ? 'موقعیت پیدا نشد' : 'نزدیک‌ترین به من'}
    </button>
  );
};
