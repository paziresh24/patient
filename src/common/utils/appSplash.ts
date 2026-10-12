/**
 * Web continuation of the Android app's splash screen.
 *
 * Chrome drops the native TWA splash at the page's first paint, which used to be an empty
 * white page for ~1s. On the app's launch URL (`/apphome?application=true`) `_document`
 * server-renders the same splash image — inlined, so it is complete in that first paint — at
 * the same size and position, so the native splash hands off to it seamlessly. It stays until
 * the home content chunk arrives, then fades into the app. No other request renders it.
 */

export const APP_SPLASH_ID = 'app-splash';
/** Last-resort cap so a failed chunk can never leave the app stuck behind the splash. */
const MAX_VISIBLE_MS = 6000;

export const shouldRenderAppSplash = (page: string, query: Record<string, unknown> | undefined) =>
  page === '/apphome' && query?.application === 'true';

/** Native splash: 300dp box centred in the content area; CSS px == dp in Chrome. */
export const APP_SPLASH_STYLE = {
  position: 'fixed',
  inset: 0,
  zIndex: 2147483647,
  background: '#fff',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
} as const;

/**
 * The native splash is centred on the whole screen (the activity is edge-to-edge), but the page
 * viewport starts below the status bar, so a viewport-centred logo sat ~9dp lower and jumped at
 * the hand-off. Shift it by the difference; screen.availTop is the status bar height in CSS px.
 * Runs in <head> and sets a CSS variable the splash <img> reads, so it applies before the very
 * first paint (as a script after the <img> it could miss the first frame). Also used verbatim by
 * scripts/gen-app-launch-shell.js.
 */
export const APP_SPLASH_ALIGN_JS =
  "try{var d=screen.height/2-(screen.availTop||0)-innerHeight/2;if(d&&Math.abs(d)<60)document.documentElement.style.setProperty('--app-splash-dy',d+'px')}catch(e){}";

export const APP_SPLASH_IMG_STYLE = { transform: 'translateY(var(--app-splash-dy, 0px))' } as const;

/**
 * Loader at the bottom: the site's own three-dot loader (atom/loading, .patient-loading) in gray,
 * inlined because the splash must paint before any CSS/JS loads. Owner, 2026-10-12: no logo
 * animation, nothing shifts; the splash stays at least MIN_VISIBLE_MS and fades into the app.
 * Shared verbatim with scripts/gen-app-launch-shell.js so both web splashes look the same.
 */
export const APP_SPLASH_LOADER_CSS =
  '#app-splash-loader{position:absolute;left:50%;bottom:calc(56px + env(safe-area-inset-bottom,0px));width:34px;height:34px;margin-left:-17px;color:#94a3b8}#app-splash-loader circle{animation:app-splash-dot 2s ease-in-out infinite}#app-splash-loader circle:nth-of-type(1){animation-delay:-.4s}#app-splash-loader circle:nth-of-type(2){animation-delay:-.2s}@keyframes app-splash-dot{0%,100%{opacity:1}50%{opacity:.25}}';

export const APP_SPLASH_LOADER_SVG =
  '<svg id="app-splash-loader" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" role="status" aria-label="در حال بارگذاری"><circle fill="currentColor" r="16" cx="40" cy="100"/><circle fill="currentColor" r="16" cx="100" cy="100"/><circle fill="currentColor" r="16" cx="160" cy="100"/></svg>';

/** Shortest time the splash stays after the page starts, so the app never flashes in. */
const MIN_VISIBLE_MS = 900;
const FADE_MS = 300;

/** Hides the splash with a short fade once the home content is ready (no fly-over). */
export const APP_SPLASH_INLINE_SCRIPT = `(function(){
var S=document.getElementById('${APP_SPLASH_ID}');if(!S)return;
window.__hideAppSplash=function(){window.__hideAppSplash=function(){};
var wait=Math.max(0,${MIN_VISIBLE_MS}-(window.performance?performance.now():0));
setTimeout(function(){S.style.transition='opacity ${FADE_MS}ms ease-out';S.style.opacity='0';S.style.pointerEvents='none';
setTimeout(function(){S.remove()},${FADE_MS + 20})},wait)};
setTimeout(function(){window.__hideAppSplash()},${MAX_VISIBLE_MS});})();`;

export const hideAppSplash = () => {
  if (typeof window === 'undefined') return;
  (window as unknown as { __hideAppSplash?: () => void }).__hideAppSplash?.();
};
