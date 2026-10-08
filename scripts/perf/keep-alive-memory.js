// Memory cost of keeping the search page alive: search -> doctor profile, then measure on the
// profile after a forced GC. Mode "keep" = keep-alive on; mode "drop" = the same build with
// navigator.deviceMemory = 1, which makes KeepAlivePages let the page go (as before keep-alive).
// Usage: BASE=https://localhost:3443 RUNS=3 node scripts/perf/keep-alive-memory.js
const path = require('path');
const { chromium } = require(path.join(path.resolve(__dirname, '../..'), 'node_modules/playwright'));

const BASE = process.env.BASE || 'https://localhost:3443';
const RUNS = Number(process.env.RUNS || 3);
const START = process.env.START || '/s/tehran/dermatology/';

async function measure(mode) {
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--js-flags=--expose-gc'] });
  const c = await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, ignoreHTTPSErrors: true });
  await c.addInitScript(drop => {
    if (drop) Object.defineProperty(Navigator.prototype, 'deviceMemory', { get: () => 1, configurable: true });
    // never send analytics from a measurement run
    const of = window.fetch;
    window.fetch = (u, o) => (/splunk-hec/.test(String(u)) ? Promise.resolve(new Response('{}')) : of(u, o));
  }, mode === 'drop');
  await c.route(/\/seapi\/stat/, r => r.fulfill({ status: 200, body: '{}' }));
  const p = await c.newPage();
  const cdp = await c.newCDPSession(p);
  await cdp.send('Performance.enable');
  await p.goto(BASE + START, { waitUntil: 'networkidle' });
  await p.waitForSelector('a[href^="/dr/"]:visible');
  await p.waitForTimeout(3000);
  await p.locator('a[href^="/dr/"]:visible').first().tap();
  await p.waitForURL(/\/dr\//);
  await p.waitForLoadState('networkidle');
  await p.waitForTimeout(5000);
  const kept = await p.evaluate(() => !!document.querySelector('[data-keep-alive="hidden"]'));
  await cdp.send('HeapProfiler.collectGarbage');
  await p.waitForTimeout(500);
  await cdp.send('HeapProfiler.collectGarbage');
  const { metrics } = await cdp.send('Performance.getMetrics');
  const m = Object.fromEntries(metrics.map(x => [x.name, x.value]));
  const dom = await cdp.send('Memory.getDOMCounters');
  await b.close();
  return { mode, kept, heapMB: +(m.JSHeapUsedSize / 1048576).toFixed(1), nodes: dom.nodes, listeners: dom.jsEventListeners };
}

(async () => {
  const rows = [];
  for (let i = 0; i < RUNS; i++) for (const mode of ['drop', 'keep']) rows.push(await measure(mode));
  console.table(rows);
  const med = (mode, key) => {
    const v = rows.filter(r => r.mode === mode).map(r => r[key]).sort((a, b) => a - b);
    return v[Math.floor(v.length / 2)];
  };
  for (const key of ['heapMB', 'nodes', 'listeners']) console.log(key, 'drop', med('drop', key), 'keep', med('keep', key), 'delta', +(med('keep', key) - med('drop', key)).toFixed(1));
})();
