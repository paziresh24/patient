/**
 * Ask the Android app anything and get its answer — over the live TWA channel, with no jump to the app and back.
 * The app (labs/paziresh24-twa push/AppRpc + WebBridge) opens a channel to every page it loads and sends a hello with
 * the methods it answers; APP_BRIDGE_INLINE_SCRIPT (in <head>, before React) keeps that channel. Then:
 *
 *   const { token, granted } = await askApp<{ token: string | null; granted: boolean }>('pushToken');
 *
 * App builds that do this open the site with `bridge=2`; older builds never answer (askApp rejects, whenAppBridge → false).
 */

type Hello = { p24bridge: 1; hello: true; methods?: string[]; app?: { package: string; versionCode: number; versionName: string } };
type Bridge = { port: MessagePort | null; hello: Hello | null };
export const APP_BRIDGE_EVENT = 'p24bridge';
const LAUNCH_KEY = 'p24-bridge-2';

/** Inline <head> script: keeps the app's channel port and turns every app message into a `p24bridge` window event. */
export const APP_BRIDGE_INLINE_SCRIPT = `(function(){try{if(/[?&]bridge=2(&|$)/.test(location.search))sessionStorage.setItem('${LAUNCH_KEY}','1');var B=window.__p24bridge={port:null,hello:null};var on=function(d){if(typeof d!=='string'||d.charAt(0)!=='{')return;var o;try{o=JSON.parse(d)}catch(x){return}if(!o||o.p24bridge!==1)return;if(o.hello)B.hello=o;dispatchEvent(new CustomEvent('${APP_BRIDGE_EVENT}',{detail:o}))};addEventListener('message',function(e){if(e.source!==null)return;var p=e.ports&&e.ports[0];if(p){B.port=p;p.addEventListener('message',function(m){on(m.data)});p.start()}on(e.data)})}catch(e){}})();`;

const bridge = (): Bridge | undefined => (typeof window === 'undefined' ? undefined : (window as any).__p24bridge);

/** The app that opened this page answers over the channel (it said so in the launch URL). */
export const isAppBridgeApp = () => {
  if (typeof window === 'undefined') return false;
  try {
    return window.sessionStorage.getItem(LAUNCH_KEY) === '1' || /[?&]bridge=2(&|$)/.test(window.location.search);
  } catch {
    return false;
  }
};

/** The app's channel is open on this page (its hello, if it arrived, lists what it answers). */
export const appBridgeReady = () => !!bridge()?.port;
export const appBridgeHello = (): Hello | null => bridge()?.hello ?? null;

/** Resolves true once the app's channel is open on this page, false after `timeoutMs` (old app, or none). */
export const whenAppBridge = (timeoutMs = 6000): Promise<boolean> =>
  new Promise(resolve => {
    if (typeof window === 'undefined') return resolve(false);
    if (appBridgeReady()) return resolve(true);
    const done = (ok: boolean) => {
      window.removeEventListener(APP_BRIDGE_EVENT, check);
      clearTimeout(timer);
      resolve(ok);
    };
    const check = () => appBridgeReady() && done(true);
    window.addEventListener(APP_BRIDGE_EVENT, check);
    const timer = setTimeout(() => done(false), timeoutMs);
  });

let seq = 0;
const waiting = new Map<number, { resolve: (v: any) => void; reject: (e: Error) => void; timer: ReturnType<typeof setTimeout> }>();
if (typeof window !== 'undefined') {
  window.addEventListener(APP_BRIDGE_EVENT, (event: Event) => {
    const o = (event as CustomEvent).detail;
    const entry = o && typeof o.id === 'number' ? waiting.get(o.id) : undefined;
    if (!entry) return;
    waiting.delete(o.id);
    clearTimeout(entry.timer);
    if (o.ok) entry.resolve(o.result);
    else entry.reject(new Error(o.error || 'app error'));
  });
}

/** One question to the app; rejects when there is no channel, the app does not know the method, or no answer in time. */
export const askApp = <T = unknown>(method: string, params: Record<string, unknown> = {}, timeoutMs = 5000): Promise<T> =>
  new Promise<T>((resolve, reject) => {
    const port = bridge()?.port;
    if (!port) return reject(new Error('no app bridge'));
    const methods = bridge()?.hello?.methods;
    if (methods && !methods.includes(method)) return reject(new Error(`app does not answer ${method}`));
    const id = ++seq;
    const timer = setTimeout(() => {
      waiting.delete(id);
      reject(new Error('app did not answer'));
    }, timeoutMs);
    waiting.set(id, { resolve, reject, timer });
    port.postMessage(JSON.stringify({ p24bridge: 1, id, method, params }));
  });
