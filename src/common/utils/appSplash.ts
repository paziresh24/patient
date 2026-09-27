/**
 * Web continuation of the Android app's splash screen.
 *
 * Chrome drops the native TWA splash at the page's first paint, which used to be an empty
 * white page for ~1s. On the app's launch URL (`/apphome?application=true`) `_document`
 * server-renders the same splash image — inlined, so it is complete in that first paint — at
 * the same size and position, so the native splash hands off to it seamlessly. It stays until
 * the home content chunk arrives, then fades out. No other request renders it.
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
  transition: 'opacity .2s ease-out',
} as const;

/**
 * The native splash is centred on the whole screen (the activity is edge-to-edge), but the page
 * viewport starts below the status bar, so a viewport-centred logo sat ~9dp lower and jumped at
 * the hand-off. Shift it by the difference; screen.availTop is the status bar height in CSS px.
 * `i` is the splash <img>. Also used verbatim by scripts/gen-app-launch-shell.js.
 */
export const APP_SPLASH_ALIGN_JS =
  "var d=screen.height/2-(screen.availTop||0)-innerHeight/2;if(d&&Math.abs(d)<60)i.style.transform='translateY('+d+'px)';";

export const APP_SPLASH_INLINE_SCRIPT = `(function(){
try{var i=document.querySelector('#${APP_SPLASH_ID} img');${APP_SPLASH_ALIGN_JS}}catch(e){}
window.__hideAppSplash=function(){var e=document.getElementById('${APP_SPLASH_ID}');if(!e)return;
window.__hideAppSplash=function(){};e.style.opacity='0';setTimeout(function(){e.remove()},250)};
setTimeout(window.__hideAppSplash,${MAX_VISIBLE_MS});})();`;

export const hideAppSplash = () => {
  if (typeof window === 'undefined') return;
  (window as unknown as { __hideAppSplash?: () => void }).__hideAppSplash?.();
};
