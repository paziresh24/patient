// Non-shallow search -> search transition (suggestion pick / category link) at CPU x4.
// Usage: node search-to-search-profile.js [out.cpuprofile] ; BASE=https://localhost:3444 for a base build.
// Prints routeChangeComplete, max long task, TBT; writes a CPU profile of the transition.
const fs = require('fs');
const path = require('path');
const { chromium } = require(path.join(path.resolve(__dirname, '../..'), 'node_modules/playwright'));
const FROM = process.env.FROM || '/s/tehran/';
const TO = process.env.TO || '/s/tehran/cardiovascular/';
(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true });
  const c = await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, ignoreHTTPSErrors: true });
  await c.addInitScript(() => {
    const of = window.fetch;
    window.fetch = (u, o) => (/splunk-hec/.test(String(u)) ? Promise.resolve(new Response('{}')) : of(u, o));
  });
  const p = await c.newPage();
  const cdp = await c.newCDPSession(p);
  const base = process.env.BASE || 'https://localhost:3443';
  await p.goto(base + FROM, { waitUntil: 'networkidle' });
  await p.waitForTimeout(3000);
  // warm the destination's data + chunks the way intent prefetch would
  await p.evaluate(to => window.next.router.prefetch(to), TO);
  await p.waitForTimeout(1500);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const out = process.argv[2];
  if (out) {
    await cdp.send('Profiler.enable');
    await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
    await cdp.send('Profiler.start');
  }
  const res = await p.evaluate(async to => {
    const r = window.next.router;
    const lts = [];
    const po = new PerformanceObserver(l => l.getEntries().forEach(e => lts.push(e.duration)));
    po.observe({ type: 'longtask' });
    const t0 = performance.now();
    let complete = null;
    r.events.on('routeChangeComplete', () => (complete = performance.now() - t0));
    await r.push(to);
    await new Promise(res => setTimeout(res, 6000));
    po.disconnect();
    const cards = document.querySelectorAll('[data-doctor-slug]').length;
    return {
      complete: Math.round(complete),
      maxLT: Math.round(Math.max(0, ...lts)),
      TBT: Math.round(lts.reduce((a, d) => a + Math.max(0, d - 50), 0)),
      cards,
    };
  }, TO);
  if (out) fs.writeFileSync(out, JSON.stringify((await cdp.send('Profiler.stop')).profile));
  console.log(JSON.stringify(res));
  await b.close();
})();
