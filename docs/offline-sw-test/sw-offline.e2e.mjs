// E2E for public/app-sw.js: a fake site server is stopped to simulate no internet. Run from the repo root: node docs/offline-sw-test/sw-offline.e2e.mjs (needs playwright-core + chromium; result in /tmp/sw-test-result.json)
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire('/root/.griffin/browser/node_modules/');
const { chromium } = require('playwright-core');
const root = './public';
const out = '/tmp/sw-test-result.json';
const result = {}; const save = () => fs.writeFileSync(out, JSON.stringify(result, null, 1));
let online = true;
const page = (title, body = '') => `<!DOCTYPE html><html><head><title>${title}</title><link rel="stylesheet" href="/_next/static/css/app.css"><link rel="preload" href="/_next/static/chunks/main.js" as="script"></head><body><div id="root">${title}</div>${body}<script src="/_next/static/chunks/main.js"></script><script src="/_next/static/chunks/page-${encodeURIComponent(title)}.js"></script></body></html>`;
const PAGES = { '/apphome/': 'HOME', '/s/': 'SEARCH', '/_/chats/': 'CHATS', '/_/profile/': 'PROFILE', '/patient/profile/': 'SETTINGS', '/patient/appointments/': 'REALAPPTS', '/patient/': 'PATIENT' };
const server = http.createServer((req, res) => {
  if (!online) return req.destroy();
  const u = new URL(req.url, 'http://x');
  if (!u.pathname.endsWith('/') && PAGES[u.pathname + '/']) { res.statusCode = 308; res.setHeader('location', u.pathname + '/' + u.search); return res.end(); }
  if (PAGES[u.pathname]) { res.setHeader('content-type', 'text/html; charset=utf-8'); return res.end(page(PAGES[u.pathname])); }
  if (u.pathname.startsWith('/_next/static/')) { res.setHeader('content-type', u.pathname.endsWith('.css') ? 'text/css' : 'text/javascript'); return res.end(u.pathname.endsWith('.css') ? 'body{}' : `window.__loaded=(window.__loaded||[]).concat('${u.pathname}')`); }
  const f = path.join(root, u.pathname);
  if (fs.existsSync(f) && fs.statSync(f).isFile()) { const ext = path.extname(f); res.setHeader('content-type', ext === '.js' ? 'text/javascript' : ext === '.html' ? 'text/html; charset=utf-8' : ext === '.woff2' ? 'font/woff2' : ext === '.ico' ? 'image/x-icon' : 'application/octet-stream'); return res.end(fs.readFileSync(f)); }
  if (u.pathname === '/favicon.ico') { res.setHeader('content-type', 'image/x-icon'); return res.end('x'); }
  res.statusCode = 404; res.end('nf');
}).listen(4620);
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium-browser', args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 800 } });
const p = await ctx.newPage(); const base = 'http://localhost:4620';
try {
  await p.goto(base + '/apphome/?application=true'); // online first visit
  await p.evaluate(async () => { await navigator.serviceWorker.register('/app-sw.js', { scope: '/' }); await navigator.serviceWorker.ready; });
  await p.reload(); await p.waitForTimeout(800);
  result.controlled = await p.evaluate(() => !!navigator.serviceWorker.controller);
  await p.evaluate(() => navigator.serviceWorker.ready.then(r => r.active.postMessage({ type: 'precache', urls: ['/apphome/', '/s/', '/_/chats/', '/_/profile/', '/patient/profile/', '/patient/appointments/', '/patient/', '/never/ok/'] })));
  await p.waitForTimeout(4000);
  result.savedPages = await p.evaluate(async () => (await (await caches.open('p24-pages-v1')).keys()).map(r => new URL(r.url).pathname));
  result.savedStatic = await p.evaluate(async () => (await (await caches.open('p24-static-v1')).keys()).map(r => new URL(r.url).pathname));
  save();
  online = false;
  const check = async (label, url) => { try { await p.goto(base + url, { waitUntil: 'load', timeout: 8000 }); result[label] = { url: p.url().replace(base, ''), title: await p.title(), loadedScripts: await p.evaluate(() => (window.__loaded || []).length) }; } catch (e) { result[label] = 'ERR ' + e.message.slice(0, 80); } save(); };
  await check('offline_precached_chats', '/_/chats/');
  await check('offline_noslash_chats', '/_/chats');
  await check('offline_settings', '/patient/profile/');
  await check('offline_home_launch', '/apphome/?application=true&version_code=9100');
  await check('offline_unvisited', '/some/other/page/');
  await check('offline_appointments', '/patient/appointments/');
  const shots = path.dirname(out);
  await p.goto(base + '/some/other/page/').catch(() => {}); await p.screenshot({ path: shots + '/unavailable.png' });
  result.done = true; save();
} catch (e) { result.error = String(e).slice(0, 300); save(); }
await browser.close(); server.close(); process.exit(0);
