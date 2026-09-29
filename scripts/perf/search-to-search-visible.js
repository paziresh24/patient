// User-visible timings of a non-shallow search -> search transition (CPU x4).
// t_url: pathname changes; t_skeleton: first skeleton/results shell after push (DOM grows or pulses appear);
// t_card1/t_cards: first / all real cards; TBT over the whole 9s. routeChangeComplete is NOT a valid
// "content visible" marker (React commits after it), so this measures the DOM instead.
// Usage: BASE=https://localhost:3446 BIS=allPlaceholders node search-to-search-visible.js
const path = require('path');
const { chromium } = require(path.join(path.resolve(__dirname, '../..'), 'node_modules/playwright'));
const FROM = process.env.FROM || '/s/tehran/';
const TO = process.env.TO || '/s/tehran/cardiovascular/';
(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: process.env.NOSEC ? ['--disable-web-security'] : [] });
  const c = await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, ignoreHTTPSErrors: true });
  await c.addInitScript(() => {
    const of = window.fetch;
    window.fetch = (u, o) => (/splunk-hec/.test(String(u)) ? Promise.resolve(new Response('{}')) : of(u, o));
  });
  const p = await c.newPage();
  const cdp = await c.newCDPSession(p);
  const base = process.env.BASE || 'https://localhost:3443';
  await p.goto(base + FROM, { waitUntil: 'load', timeout: 60000 });
  await p.waitForTimeout(7000);
  await p.evaluate(to => window.next.router.prefetch(to), TO);
  await p.waitForTimeout(2000);
  await p.evaluate(v => { window.__bis = Object.fromEntries(v.split(',').filter(Boolean).map(kv => { const [k, x] = kv.split('='); return [k, x === undefined ? true : x]; })); window.__cnt = {}; window.__log = []; window.__seq = []; }, process.env.BIS || '');
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const r = await p.evaluate(async to => {
    const lts = [];
    new PerformanceObserver(l => l.getEntries().forEach(e => lts.push(e.duration))).observe({ type: 'longtask' });
    const out = { t_url: null, t_skeleton: null, t_card1: null, t_cards: null };
    const t0 = performance.now();
    const startDom = document.getElementsByTagName('*').length;
    const poll = () => {
      const t = Math.round(performance.now() - t0);
      if (out.t_url === null && location.pathname !== '/s/tehran/') out.t_url = t;
      if (out.t_skeleton === null && document.querySelectorAll('[class*="animate-pulse"],[class*="skeleton" i]').length > 0) out.t_skeleton = t;
      const real = document.querySelectorAll('[data-doctor-slug]').length;
      if (out.t_card1 === null && real > 0) out.t_card1 = t;
      if (out.t_cards === null && real + 0 >= 20) out.t_cards = t;
    };
    const iv = setInterval(poll, 20);
    window.next.router.push(to);
    await new Promise(res => setTimeout(res, 9000));
    clearInterval(iv);
    out.TBT = Math.round(lts.reduce((a, d) => a + Math.max(0, d - 50), 0));
    out.maxLT = Math.round(Math.max(0, ...lts));
    out.cnt = JSON.stringify(window.__cnt || {});
    out.log = (window.__log || []).map(x => x.t + ':' + x.changed.filter(k => !['stat','handleChange','changeRoute','orderItems','filters'].includes(k)).join(',')); out.dbgs = window.__dbgs || []; out.seq = (window.__seq || []).join(" ");
    out.cardsEnd = document.querySelectorAll('[data-doctor-slug]').length;
    out.domGrowth = document.getElementsByTagName('*').length - startDom;
    return out;
  }, TO);
  console.log(JSON.stringify(r));
  await b.close();
})();
