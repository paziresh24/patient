/**
 * @jest-environment node
 */
// public/app-sw.js, run as it is: a doctor's app opens from the saved copy of an older release; once the network has
// brought the new one, the page on screen is switched to it (at launch), and the next launch is on the new one.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const code = fs.readFileSync(path.join(__dirname, '../../../public/app-sw.js'), 'utf8');
const html = (b) => `<html><head><script src="/_next/static/chunks/main-${b}.js"></script></head><body><script id="__NEXT_DATA__">{"buildId":"${b}"}</script></body></html>`;
const page = (body) => new Response(body, { headers: { 'content-type': 'text/html' } });

function makeWorker(networkBuild) {
  const stores = new Map();
  const key = (r) => (typeof r === 'string' ? r : r.url);
  const cacheOf = (n) => {
    if (!stores.has(n)) stores.set(n, new Map());
    const m = stores.get(n);
    return {
      match: async (r) => m.get(key(r))?.clone(),
      put: async (r, res) => void m.set(key(r), res.clone()),
      keys: async () => [...m.keys()].map((u) => new Request(new URL(u, 'https://www.paziresh24.com'))),
      delete: async (r) => m.delete(key(r)),
    };
  };
  const caches = {
    open: async (n) => cacheOf(n),
    has: async (n) => stores.has(n),
    keys: async () => [...stores.keys()],
    delete: async (n) => stores.delete(n),
    match: async (r, o = {}) => {
      for (const [n] of stores) {
        if (o.cacheName && o.cacheName !== n) continue;
        const hit = await cacheOf(n).match(r);
        if (hit) return hit;
      }
      return undefined;
    },
  };
  const navigated = [];
  const client = { id: 'c1', url: 'https://www.paziresh24.com/_/', navigate: async (u) => void navigated.push(u), postMessage: () => {} };
  const listeners = {};
  const self = {
    location: new URL('https://www.paziresh24.com/app-sw.js'),
    addEventListener: (t, f) => (listeners[t] = f),
    skipWaiting: async () => {},
    clients: { claim: async () => {}, get: async (id) => (id === 'c1' ? client : null), matchAll: async () => [client] },
  };
  const fetch = async (r) => (/_next\/static/.test(key(r)) ? new Response('js') : page(html(networkBuild)));
  const ctx = vm.createContext({ self, caches, fetch, Response, Request, URL, URLSearchParams, Headers, console, setTimeout, clearTimeout, Promise, Date });
  vm.runInContext(code, ctx);
  const launch = async () => {
    const waits = [];
    let response;
    const request = new Request('https://www.paziresh24.com/_/');
    Object.defineProperty(request, 'mode', { value: 'navigate' });
    listeners.fetch({ request, resultingClientId: 'c1', respondWith: (p) => (response = p), waitUntil: (p) => waits.push(p) });
    const shown = await (await response).text();
    for (let i = 0; i < 5; i++) await Promise.all(waits.splice(0));
    return shown.match(/"buildId":"(\w+)"/)[1];
  };
  return { ctx, cacheOf, navigated, launch };
}

test("a launch from an older saved release switches the page to the new one as soon as it is saved", async () => {
  const w = makeWorker('NEW');
  await w.cacheOf(vm.runInContext('DOCTOR_SHELL_CACHE', w.ctx)).put('https://www.paziresh24.com/_/', page(html('OLD')));
  await w.cacheOf(vm.runInContext('STATIC_CACHE', w.ctx)).put('/_next/static/chunks/main-OLD.js', new Response('js'));

  expect(await w.launch()).toBe('OLD'); // instant, from the device
  expect(w.navigated).toEqual(['https://www.paziresh24.com/_/']); // …then the new release in its place

  w.navigated.length = 0;
  expect(await w.launch()).toBe('NEW');
  expect(w.navigated).toEqual([]); // same release: nothing to switch
});
