// Search -> profile at mobile + CPU x4 + 4G-like latency: time from tap on a result card until the
// profile's booking card is revealed. The patient first stops on the card for DWELL ms (default 2000)
// the way a reader does. Prints JSON: { booking, header, samanAfterTap, longtasks }; DIAG=1 adds the
// waterfall, PROFILE=out.cpuprofile writes a CPU profile of the transition (for analyze.js).
// BASE=https://localhost:3447 FROM=/s/tehran/cardiovascular/ CARD=2 DWELL=2000 node scripts/perf/search-to-profile-booking.js
// Needs CORS disabled (APIs only allow https://local.paziresh24.com), hence --disable-web-security.
const path = require('path');
const { chromium } = require(path.join(path.resolve(__dirname, '../..'), 'node_modules/playwright'));

(async () => {
  const base = process.env.BASE || 'https://localhost:3443';
  const from = process.env.FROM || '/s/tehran/cardiovascular/';
  const cardIndex = Number(process.env.CARD || 2);
  const dwell = Number(process.env.DWELL ?? 2000);
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--disable-web-security'] });
  const c = await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, ignoreHTTPSErrors: true });
  // Never send analytics from measurement runs.
  await c.addInitScript(() => {
    const of = window.fetch;
    window.fetch = (u, o) => (/splunk|seapi\/stat/.test(String(u)) ? Promise.resolve(new Response('{}')) : of(u, o));
  });
  const p = await c.newPage();
  const cdp = await c.newCDPSession(p);
  await p.goto(base + from, { waitUntil: 'networkidle' });
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.25e6, uploadThroughput: 0.6e6 });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });

  // Distinct doctors only (a card has several links to the same profile).
  const hrefs = await p.$$eval('a[href^="/dr/"]', as => [...new Set(as.map(a => a.getAttribute('href')))]);
  const href = hrefs[cardIndex];
  const card = p.locator(`a[href="${href}"]`).first();
  await card.scrollIntoViewIfNeeded();
  await p.waitForTimeout(dwell);

  if (process.env.PROFILE) {
    await cdp.send('Profiler.enable');
    await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
    await cdp.send('Profiler.start');
  }
  const out = await p.evaluate(async ({ href, diag }) => {
    const t0 = performance.now();
    const res = { booking: null, header: null };
    res.longtasks = [];
    new PerformanceObserver(l => l.getEntries().forEach(e => res.longtasks.push([Math.round(e.startTime - t0), Math.round(e.duration)]))).observe({ type: 'longtask' });
    const iv = setInterval(() => {
      if (!location.pathname.startsWith('/dr/')) return;
      const el = document.querySelector('[data-section-id="booking"]');
      if (res.booking == null && el && !el.querySelector('[aria-busy="true"]') && el.textContent.trim()) res.booking = Math.round(performance.now() - t0);
      const h1 = document.querySelector('h1');
      if (res.header == null && h1 && h1.textContent.trim()) res.header = Math.round(performance.now() - t0);
    }, 16);
    document.querySelector(`a[href="${href}"]`).click();
    await new Promise(r => setTimeout(r, 12000));
    clearInterval(iv);
    if (diag) {
      res.waterfall = performance
        .getEntriesByType('resource')
        .filter(e => e.startTime >= t0 && !/\.(png|jpe?g|svg|webp|woff2?)(\?|$)/.test(e.name))
        .sort((a, b) => a.responseEnd - b.responseEnd)
        .map(e => `${Math.round(e.startTime - t0)}-${Math.round(e.responseEnd - t0)} ${decodeURIComponent(e.name).replace(/https?:\/\//, '').slice(0, 80)}`);
    }
    res.samanAfterTap = performance.getEntriesByType('resource').filter(e => /availability-status/.test(e.name) && e.startTime >= t0).map(e => [Math.round(e.startTime - t0), Math.round(e.responseEnd - t0)]);
    return res;
  }, { href, diag: !!process.env.DIAG });
  if (process.env.PROFILE) {
    const { profile } = await cdp.send('Profiler.stop');
    require('fs').writeFileSync(process.env.PROFILE, JSON.stringify(profile));
  }
  console.log(JSON.stringify({ card: decodeURIComponent(href).slice(4, 40), ...out }, null, process.env.DIAG ? 1 : 0));
  await b.close();
})();
