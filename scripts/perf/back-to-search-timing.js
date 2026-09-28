// One back transition dr -> /s/ at CPU x4: sample DOM + task activity every frame.
const path = require('path');
const { chromium } = require(path.join(require('path').resolve(__dirname, '../..'), 'node_modules/playwright'));
(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true });
  const c = await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, ignoreHTTPSErrors: true });
  await c.addInitScript(() => {
    const of = window.fetch;
    window.fetch = (u, o) => (/splunk-hec/.test(String(u)) ? Promise.resolve(new Response('{}')) : of(u, o));
  });
  const p = await c.newPage();
  const cdp = await c.newCDPSession(p);
  await p.goto('' + (process.env.BASE || 'https://localhost:3443') + '/s/', { waitUntil: 'networkidle' });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const card = p.locator('a[href^="/dr/"]').first();
  await card.tap();
  await p.waitForURL(/\/dr\//);
  await p.waitForTimeout(6000);
  const out = await p.evaluate(async () => {
    const r = window.next.router;
    const ev = [];
    const t0 = performance.now();
    const mark = n => ev.push([Math.round(performance.now() - t0), n]);
    r.events.on('routeChangeStart', () => mark('START'));
    r.events.on('beforeHistoryChange', () => mark('beforeHistoryChange'));
    r.events.on('routeChangeComplete', () => mark('COMPLETE'));
    new PerformanceObserver(l => l.getEntries().forEach(e => ev.push([Math.round(e.startTime - t0), `longtask ${Math.round(e.duration)}ms`]))).observe({ type: 'longtask' });
    let last = '';
    const sample = () => {
      const s = `ph=${document.querySelectorAll('[data-card-placeholder]').length} cards=${document.querySelectorAll('[data-doctor-slug]').length} path=${location.pathname.slice(0, 4)}`;
      if (s !== last) mark(s);
      last = s;
    };
    const iv = setInterval(sample, 16);
    history.back();
    await new Promise(res => setTimeout(res, 14000));
    clearInterval(iv);
    return ev.sort((a, b) => a[0] - b[0]);
  });
  const tOf = re => { const e = out.find(([, n]) => re.test(n)); return e ? e[0] : null; };
  const start = tOf(/^START/);
  const lts = out.filter(([, n]) => n.startsWith('longtask')).map(([t, n]) => [t, Number(n.match(/(\d+)ms/)[1])]);
  const firstCard = out.find(([, n]) => /cards=([1-9]|\d\d)/.test(n) && /path=\/s\//.test(n));
  const allCards = out.find(([, n]) => /ph=0 cards=20/.test(n));
  console.log(JSON.stringify({
    complete: tOf(/^COMPLETE/) - start,
    firstCard: firstCard ? firstCard[0] - start : null,
    allCards: allCards ? allCards[0] - start : null,
    maxLT: Math.max(0, ...lts.map(x => x[1])),
    TBT: lts.reduce((a, x) => a + Math.max(0, x[1] - 50), 0),
  }));
  await b.close();
})();
