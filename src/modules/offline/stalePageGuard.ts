/**
 * Inline <head> script: when a page shown by the app's service worker (public/app-sw.js) asks for a script or style of
 * an older build that the server no longer has, the page would stay blank — and the app's own code may be the very file
 * that is missing. So this tiny guard, which runs before anything else, tells the worker to forget its saved pages and
 * reloads once from the network. Only on pages a service worker controls; at most once a minute (no reload loop).
 * It also takes the worker's «new-build» note (a newer release was saved behind the copy on screen) and opens it the
 * next time the app comes back to the screen — never under the user's hands.
 */
export const STALE_PAGE_GUARD_SCRIPT = `(function(){try{if(!('serviceWorker' in navigator)||!navigator.serviceWorker.controller)return;var K='p24-stale-reload';window.addEventListener('error',function(e){var t=e&&e.target;if(!t||(t.tagName!=='SCRIPT'&&t.tagName!=='LINK'))return;var u=t.src||t.href||'';if(u.indexOf('/_next/static/')<0)return;try{var last=+sessionStorage.getItem(K)||0;if(Date.now()-last<60000)return;sessionStorage.setItem(K,String(Date.now()))}catch(x){return}var c=navigator.serviceWorker.controller;if(c)c.postMessage({type:'stale-pages'});setTimeout(function(){location.reload()},400)},true);var nb=null;navigator.serviceWorker.addEventListener('message',function(e){var d=e&&e.data;if(!d||d.type!=='new-build')return;var own=window.__NEXT_DATA__&&window.__NEXT_DATA__.buildId;if(d.buildId&&d.buildId!==own)nb=d.buildId});document.addEventListener('visibilitychange',function(){if(nb&&document.visibilityState==='visible')location.reload()})}catch(e){}})();`;
