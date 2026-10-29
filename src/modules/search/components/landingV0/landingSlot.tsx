import { useSearch } from '@/modules/search/hooks/useSearch';
import { useSearchRouter } from '@/modules/search/hooks/useSearchRouter';
import getConfig from 'next/config';
import { ReactNode } from 'react';
import { LANDING_HOSTS, LANDING_PREVIEW_COOKIE, LANDING_PREVIEW_DAYS, LANDING_PREVIEW_PARAM, parseLandingPercent } from './landingVariant';

const { publicRuntimeConfig } = getConfig() ?? { publicRuntimeConfig: {} };

/** Set on <html> while the blocks are (about to be) shown; the slot below is visible only then. */
export const LANDING_HTML_ATTR = 'data-dr56';

/**
 * Runs while the HTML is parsed, before the first paint: the same decision as `landingVariant` (preview
 * cookie, app, terminal hash below the share), so the slot keeps the blocks' room from the start and the
 * specialty list does not jump when they arrive after hydration (CLS 0.5–0.7 without it, 2026-10-28).
 * The blocks themselves stay client-only: the CDN shares this HTML between both arms.
 */
export const landingReserveScript = (percent: number): string =>
  // `noModule` = a browser that also runs the Next bundles; an older one would keep the room empty forever.
  `(function(){try{if(!('noModule' in HTMLScriptElement.prototype))return;if(${JSON.stringify(
    LANDING_HOSTS,
  )}.indexOf(location.hostname)<0)return;` +
  // ?dr56=1|0 from a shared link sets or clears the preview cookie first (landingVariant.previewCookieFor).
  `var p=location.search.match(/[?&]${LANDING_PREVIEW_PARAM}=([01])(?:&|$)/);if(p)document.cookie='${LANDING_PREVIEW_COOKIE}='+(p[1]==='1'?'1; path=/; max-age=${
    LANDING_PREVIEW_DAYS * 86400
  }':'; path=/; max-age=0')+'; samesite=lax';var c=document.cookie,g=function(n){var m=c.match(new RegExp('(?:^|; )'+n+'=([^;]*)'));return m?decodeURIComponent(m[1]):null};` +
  `var on=g('${LANDING_PREVIEW_COOKIE}')==='1';if(!on){var ua=navigator.userAgent.toLowerCase(),` +
  `pwa=matchMedia('(display-mode: standalone)').matches||document.referrer.indexOf('android-app://')>-1||document.referrer.indexOf('ios-app://')>-1,` +
  `wv=!pwa&&((ua.indexOf('android')>-1&&ua.indexOf('wv')>-1)||(ua.indexOf('iphone')>-1&&ua.indexOf('safari')<0)),t=g('terminal_id');` +
  `if(!pwa&&!wv&&t){var h=0x811c9dc5,s='dr56:'+t;for(var i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,0x01000193);}on=(h>>>0)%100<${percent};}}` +
  `if(on)document.documentElement.setAttribute('${LANDING_HTML_ATTR}','');}catch(e){}})();`;

/**
 * Measured on a local build against the live API (2026-10-29, v1.4 order): the top blocks (quick actions and the
 * symptom box, with the space under them), then «تخصص‌های پرتقاضا» and the space above it, by width; plus the first
 * doctor row's fixed room (23.25rem: a card with its online-price line, landingRows `FIRST_ROW`). The slot holds the
 * whole landing, so a larger room than the screen costs nothing: it only has to cover what is on screen first.
 */
const FIRST_ROW = '23.25rem';
const room = (px: number) => `min-height:calc(${px}px + ${FIRST_ROW})`;
const RESERVE_CSS = `
html[${LANDING_HTML_ATTR}] [data-dr56-hide]{display:none!important}
[data-dr56-slot]{display:none}
html[${LANDING_HTML_ATTR}] [data-dr56-slot]{display:block!important;margin-bottom:.75rem}
html[${LANDING_HTML_ATTR}] [data-dr56-slot=presence_city]{${room(744)}}
html[${LANDING_HTML_ATTR}] [data-dr56-slot=consult_city]{${room(680)}}
@media (max-width:411px){html[${LANDING_HTML_ATTR}] [data-dr56-slot=consult_city]{${room(744)}}}
@media (max-width:389px){html[${LANDING_HTML_ATTR}] [data-dr56-slot=presence_city]{${room(
  792,
)}}html[${LANDING_HTML_ATTR}] [data-dr56-slot=consult_city]{${room(842)}}}
@media (min-width:600px){html[${LANDING_HTML_ATTR}] [data-dr56-slot]{${room(532)}}}
@media (min-width:768px){html[${LANDING_HTML_ATTR}] [data-dr56-slot]{${room(498)}}}
`;

/** Server-rendered room for the top blocks on /s/<city>/ (with or without ?turn_type=consult). */
export const LandingV0Slot = ({ children }: { children: ReactNode }) => {
  const { isLanding, isLoading } = useSearch();
  const {
    query: { params, turn_type },
  } = useSearchRouter();
  const citySlug = (params as string[] | undefined)?.[0];
  if (!isLanding || !citySlug || citySlug === 'ir') return <>{children}</>;
  const template = turn_type === 'consult' ? 'consult_city' : 'presence_city';
  return (
    // `hidden` keeps it out of the parent's space-y spacing for everyone outside the arm. While a client-side
    // search loads, `isLanding` is only a guess and the blocks are not drawn: no room then (a quick action like
    // «نوبت امروز» would show an empty box, then jump when the results arrive). The element itself stays, so
    // the blocks are not remounted when the same landing reloads.
    <div hidden data-dr56-slot={isLoading ? undefined : template}>
      <style dangerouslySetInnerHTML={{ __html: RESERVE_CSS }} />
      <script
        dangerouslySetInnerHTML={{ __html: landingReserveScript(parseLandingPercent(publicRuntimeConfig?.SEARCH_LANDING_V0_PERCENT)) }}
      />
      {children}
    </div>
  );
};
