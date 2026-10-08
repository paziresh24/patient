// Analytics parity: record every tracking call during search -> profile -> Back (x2)
// WITHOUT sending anything (Splunk fetches and /seapi/stat XHRs are captured and blocked).
// usage: BASE=https://localhost:3444 node event-parity.js out.json
const path = require('path');
const fs = require('fs');
const { chromium } = require(path.join(require('path').resolve(__dirname, '../..'), 'node_modules/playwright'));
const BASE = process.env.BASE || 'https://localhost:3443';

(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true });
  const c = await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, ignoreHTTPSErrors: true });
  await c.addInitScript(() => {
    window.__events = [];
    window.__phase = 'load';
    const rec = (channel, url, body) => {
      let parsed = body;
      try {
        parsed = typeof body === 'string' ? JSON.parse(body) : body;
      } catch {}
      window.__events.push({ phase: window.__phase, channel, url: String(url).replace(/^https?:\/\//, '').slice(0, 60), body: parsed });
    };
    const of = window.fetch;
    window.fetch = (u, o) => {
      if (/splunk/.test(String(u))) {
        rec('splunk', u, o && o.body);
        return Promise.resolve(new Response('{"text":"Success","code":0}', { status: 200 }));
      }
      return of(u, o);
    };
    const open = XMLHttpRequest.prototype.open;
    const send = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.open = function (m, u) {
      this.__url = u;
      return open.apply(this, arguments);
    };
    XMLHttpRequest.prototype.send = function (body) {
      if (/\/seapi\/stat|splunk/.test(String(this.__url))) {
        rec('xhr', this.__url, body);
        return; // never leaves the browser
      }
      return send.apply(this, arguments);
    };
  });
  const p = await c.newPage();
  await p.goto(`${BASE}/s/`, { waitUntil: 'networkidle' });
  await p.waitForTimeout(6000);
  for (let round = 1; round <= 2; round++) {
    await p.evaluate(r => (window.__phase = `to-profile-${r}`), round);
    const link = p.locator('a[href^="/dr/"]').nth(round * 4);
    await link.scrollIntoViewIfNeeded();
    await link.tap();
    await p.waitForURL(/\/dr\//);
    await p.waitForTimeout(6000);
    await p.evaluate(r => (window.__phase = `back-${r}`), round);
    await p.evaluate(() => history.back());
    await p.waitForURL(u => u.pathname.startsWith('/s'));
    await p.waitForTimeout(7000);
  }
  const events = await p.evaluate(() => window.__events);
  fs.writeFileSync(process.argv[2], JSON.stringify(events, null, 1));
  await b.close();
})().catch(e => {
  console.error(e);
  process.exit(1);
});
