// CLS of a client navigation FROM (default home /) -> TO (default /s/tehran/cardiovascular/) on mobile.
// Prints the cumulative layout shift from routeChangeStart (hadRecentInput excluded), every
// layout-shift entry with its sources (element path + previous/current rect), and — with
// TRACK='<css selector>,<css selector>' — top/height, x/width of those elements in every frame.
// usage: BASE=https://localhost:3443 [RUNS=3] [CPU=4] [WIDTH=393] [FROM=/] [TO=...] [TRACK=...] node home-to-search-cls.js
// Analytics (Splunk / seapi stat) are captured in-page and never sent.
const path = require('path');
const { chromium } = require(path.join(path.resolve(__dirname, '../..'), 'node_modules/playwright'));
const BASE = process.env.BASE || 'https://localhost:3443';
const TO = process.env.TO || '/s/tehran/cardiovascular/';
const FROM = process.env.FROM || '/';
const RUNS = +(process.env.RUNS || 3);
const CPU = +(process.env.CPU || 1);
const TRACK = (process.env.TRACK || '').split(',').filter(Boolean);
const WINDOW_MS = +(process.env.WINDOW_MS || 5000);
const VERBOSE = process.env.VERBOSE !== '0';

(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--disable-web-security'] });
  const totals = [];
  for (let run = 1; run <= RUNS; run++) {
    const c = await b.newContext({
      viewport: { width: +(process.env.WIDTH || 393), height: 852 },
      isMobile: true,
      hasTouch: true,
      ignoreHTTPSErrors: true,
      bypassCSP: true,
    });
    await c.addInitScript(() => {
      const of = window.fetch;
      window.fetch = (u, o) =>
        /splunk/.test(String(u)) ? Promise.resolve(new Response('{"text":"Success","code":0}', { status: 200 })) : of(u, o);
      const open = XMLHttpRequest.prototype.open;
      const send = XMLHttpRequest.prototype.send;
      XMLHttpRequest.prototype.open = function (m, u) {
        this.__url = u;
        return open.apply(this, arguments);
      };
      XMLHttpRequest.prototype.send = function () {
        if (/\/seapi\/stat|splunk/.test(String(this.__url))) return;
        return send.apply(this, arguments);
      };
    });
    const p = await c.newPage();
    if (process.env.DEBUG) {
      p.on('load', () => console.log('  [full load]', p.url()));
      p.on('request', r => r.isNavigationRequest() && console.log('  [nav request]', r.url()));
      p.on('framenavigated', f => f === p.mainFrame() && console.log('  [navigated]', f.url()));
    }
    if (CPU > 1) {
      const cdp = await c.newCDPSession(p);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU });
    }
    await p.goto(`${BASE}${FROM}`, { waitUntil: 'load', timeout: 60000 });
    await p.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
    await p.waitForTimeout(4000);
    let r;
    try {
      r = await p.evaluate(
        async ({ TO, TRACK, WINDOW_MS }) => {
          const describe = n => {
            if (!n || n.nodeType !== 1) return n ? `#text(${(n.textContent || '').trim().slice(0, 20)})` : '(removed)';
            const parts = [];
            for (let e = n, i = 0; e && e.nodeType === 1 && i < 4; e = e.parentElement, i++) {
              const cls = (e.getAttribute('class') || '').split(/\s+/).filter(Boolean).slice(0, 3).join('.');
              const pn = e.getAttribute('data-plasmic-name');
              parts.push(`${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''}${pn ? `[pn=${pn}]` : ''}${cls ? '.' + cls : ''}`);
            }
            return parts.join(' < ');
          };
          const rect = r => `${Math.round(r.y)}+${Math.round(r.height)} (x${Math.round(r.x)} w${Math.round(r.width)})`;
          const shifts = [];
          let t0 = 0;
          const po = new PerformanceObserver(list => {
            for (const e of list.getEntries()) {
              if (e.hadRecentInput || !t0 || e.startTime < t0) continue;
              shifts.push({
                t: Math.round(e.startTime - t0),
                value: +e.value.toFixed(4),
                path: location.pathname,
                sources: (e.sources || []).map(s => ({ node: describe(s.node), prev: rect(s.previousRect), cur: rect(s.currentRect) })),
              });
            }
          });
          po.observe({ type: 'layout-shift' });
          const frames = [];
          const sample = () => {
            const f = { t: Math.round(performance.now() - t0), path: location.pathname };
            for (const sel of TRACK) {
              const el = document.querySelector(sel);
              if (!el) f[sel] = '-';
              else {
                const r = el.getBoundingClientRect();
                f[sel] = `${Math.round(r.top)}/${Math.round(r.height)} x${Math.round(r.x)} w${Math.round(r.width)}`;
              }
            }
            const last = frames[frames.length - 1];
            const key = JSON.stringify({ ...f, t: 0 });
            if (!last || last.key !== key) frames.push({ ...f, key });
            if (performance.now() - t0 < WINDOW_MS) requestAnimationFrame(sample);
          };
          const router = window.next.router;
          router.events.on('routeChangeStart', () => {
            t0 = performance.now();
            requestAnimationFrame(sample);
          });
          router.push(TO);
          await new Promise(res => setTimeout(res, WINDOW_MS + 500));
          po.disconnect();
          return { shifts, frames: frames.map(({ key, ...f }) => f) };
        },
        { TO, TRACK, WINDOW_MS },
      );
    } catch (e) {
      // Rare in headless runs on a loaded machine: the page context goes away mid-measurement.
      console.log(`\n=== run ${run}: failed (${e.message.split('\n')[0]}) ===`);
      await c.close();
      continue;
    }
    const cls = r.shifts.reduce((a, s) => a + s.value, 0);
    totals.push(cls);
    console.log(`\n=== run ${run}: CLS ${cls.toFixed(3)} (${r.shifts.length} entries) ===`);
    if (VERBOSE) {
      for (const s of r.shifts) {
        console.log(`  +${s.t}ms ${s.value} ${s.path}`);
        for (const src of s.sources) console.log(`      ${src.prev} -> ${src.cur}  ${src.node}`);
      }
      if (TRACK.length) for (const f of r.frames) console.log('  frame', JSON.stringify(f));
    }
    await c.close();
  }
  totals.sort((a, b) => a - b);
  console.log(`\nCLS per run: ${totals.map(t => t.toFixed(3)).join(' ')} | median ${totals[Math.floor(totals.length / 2)].toFixed(3)}`);
  await b.close();
})();
