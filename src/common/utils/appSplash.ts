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
 * Runs in <head> and sets a CSS variable the splash <img> reads, so it applies before the very
 * first paint (as a script after the <img> it could miss the first frame). Also used verbatim by
 * scripts/gen-app-launch-shell.js.
 */
export const APP_SPLASH_ALIGN_JS =
  "try{var d=screen.height/2-(screen.availTop||0)-innerHeight/2;if(d&&Math.abs(d)<60)document.documentElement.style.setProperty('--app-splash-dy',d+'px')}catch(e){}";

export const APP_SPLASH_IMG_STYLE = { transform: 'translateY(var(--app-splash-dy, 0px))' } as const;

/**
 * Where things are inside the 1200×1200 splash image (labs/paziresh24-twa/branding/splash.png):
 * the hexagon spans x 430–769, y 351–712 and the «پذیرش۲۴» text sits below y 730. The hexagon
 * is the same artwork as the home header logo (logo.svg, viewBox 102.473 × 108.85).
 */
const SPLASH_PX = 1200;
const HEX = { cx: (430 + 769) / 2, cy: (351 + 712) / 2, h: 712 - 351 };
const HEX_ASPECT = 102.473 / 108.85;
const TEXT_TOP_PCT = ((730 / SPLASH_PX) * 100).toFixed(2);
/** Hexagon box (+ a little margin) as a clip-path inset: top right bottom left. */
const HEX_CLIP = [340, 1200 - 780, 1200 - 722, 420].map((v) => `${((v / SPLASH_PX) * 100).toFixed(2)}%`).join(' ');
const FLY_MS = 320;
/** How long to wait for the home logo to be rendered and still before giving up and fading. */
const TARGET_WAIT_MS = 1500;

/**
 * Hiding the splash on /apphome: the hexagon flies (shrinks and moves) onto the home header logo,
 * whose own hexagon is hidden meanwhile; the splash text and white background fade out around it.
 * When it lands the real logo takes its place and its flag fades in, so the two logos are never
 * seen on top of each other. The flying copy is cut from the splash PNG, whose background is
 * white, so it multiplies onto the page (white = invisible) from outside the splash's stacking
 * context; otherwise a white box travels with it and hides the header text and flag. It waits for web fonts too, or the header text next to the logo
 * would pop in (digits first, letters later) right as it lands. Anywhere else, or if the logo
 * never settles, it simply fades.
 */
export const APP_SPLASH_INLINE_SCRIPT = `(function(){
var S=document.getElementById('${APP_SPLASH_ID}'),i=S&&S.querySelector('img');if(!i)return;
function fade(){S.style.opacity='0';setTimeout(function(){S.remove()},250)}
function find(){var t=document.querySelector('[data-app-splash-target]'),m=t&&t.querySelector('img');
if(!m||!m.complete||(document.fonts&&document.fonts.status!=='loaded'))return null;var r=m.getBoundingClientRect();return r.width>0?{t:t,r:r}:null}
function fly(g){var b=i.getBoundingClientRect(),k=b.width/${SPLASH_PX},r=g.r,
th=Math.min(r.height,r.width/${HEX_ASPECT}),s=th/(${HEX.h}*k),
dx=r.left+r.width/2-(b.left+${HEX.cx}*k),dy=r.top+r.height/2-(b.top+${HEX.cy}*k),
m=i.cloneNode(),rb=g.t.querySelector('svg');
m.style.cssText='position:fixed;z-index:2147483647;margin:0;left:'+b.left+'px;top:'+b.top+'px;width:'+b.width+'px;height:'+b.height+'px;'
+'clip-path:inset(${HEX_CLIP});mix-blend-mode:multiply;transform-origin:${((HEX.cx / SPLASH_PX) * 100).toFixed(2)}% ${((HEX.cy / SPLASH_PX) * 100).toFixed(2)}%;'
+'transition:transform ${FLY_MS}ms cubic-bezier(.4,0,.2,1)';
i.style.clipPath='inset(${TEXT_TOP_PCT}% 0 0 0)';document.body.appendChild(m);
g.t.style.visibility='hidden';S.style.pointerEvents='none';
requestAnimationFrame(function(){requestAnimationFrame(function(){
m.style.transform='translate('+dx+'px,'+dy+'px) scale('+s+')';
i.style.transition='opacity .2s ease-out';i.style.opacity='0';
S.style.transition='background-color .25s ease-out';S.style.backgroundColor='rgba(255,255,255,0)';
setTimeout(function(){if(rb)rb.style.opacity='0';g.t.style.visibility='';S.remove();m.remove();
if(rb)requestAnimationFrame(function(){rb.style.transition='opacity .2s ease-out';rb.style.opacity=''})},${FLY_MS + 20});
})})}
window.__hideAppSplash=function(){window.__hideAppSplash=function(){};
if(location.pathname.replace(/\\/$/,'')!=='/apphome'||matchMedia('(prefers-reduced-motion: reduce)').matches)return fade();
var t0=Date.now(),last=null,still=0;(function wait(){var g=find();
if(g&&last&&g.r.top===last.top&&g.r.left===last.left)still++;else still=0;last=g&&g.r;
if(still>=2){try{fly(g)}catch(e){fade()}return}
if(Date.now()-t0>${TARGET_WAIT_MS})return fade();requestAnimationFrame(wait)})()};
setTimeout(function(){window.__hideAppSplash()},${MAX_VISIBLE_MS});})();`;

export const hideAppSplash = () => {
  if (typeof window === 'undefined') return;
  (window as unknown as { __hideAppSplash?: () => void }).__hideAppSplash?.();
};
