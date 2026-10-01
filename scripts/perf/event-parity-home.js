// Analytics parity for entering search from another page: home -> search (client navigation, cold
// results code), shallow filter, search -> other category, home -> another search, profile, Back.
// Records every Splunk / seapi stat call WITHOUT sending it. Compare two runs with parity-compare.js.
// usage: BASE=https://localhost:3444 node event-parity-home.js out.json
const path = require('path');
const fs = require('fs');
const { chromium } = require(path.join(require('path').resolve(__dirname, '../..'), 'node_modules/playwright'));
const BASE = process.env.BASE || 'https://localhost:3443';

(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--disable-web-security'] });
  const c = await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, ignoreHTTPSErrors: true });
  await c.addInitScript(bisArg => {
    window.__bis = Object.fromEntries(String(bisArg).split(',').filter(Boolean).map(k => [k, true]));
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
  }, process.env.BIS || '');
  const p = await c.newPage();
  const wait = ms => p.waitForTimeout(ms);
  const phase = n => p.evaluate(x => (window.__phase = x), n);
  await p.goto(`${BASE}/`, { waitUntil: 'load', timeout: 60000 });
  await wait(9000);
  await phase('home-to-search');
  await p.evaluate(() => window.next.router.push('/s/tehran/cardiovascular/'));
  await wait(9000);
  await phase('filter-shallow');
  await p.evaluate(() => window.next.router.push('/s/tehran/cardiovascular/?sortBy=default_order', undefined, { shallow: true }));
  await wait(8000);
  await phase('s2s-category');
  await p.evaluate(() => window.next.router.push('/s/tehran/pediatrics/'));
  await wait(9000);
  await phase('to-home');
  await p.evaluate(() => window.next.router.push('/'));
  await wait(6000);
  await phase('home-to-search-2');
  await p.evaluate(() => window.next.router.push('/s/tehran/general-practitioner/'));
  await wait(9000);
  await phase('to-profile');
  const link = p.locator('a[href^="/dr/"]').nth(2);
  await link.scrollIntoViewIfNeeded();
  await link.tap();
  await p.waitForURL(/\/dr\//, { timeout: 60000 });
  await wait(6000);
  await phase('back');
  await p.evaluate(() => history.back());
  await p.waitForURL(u => u.pathname.startsWith('/s'), { timeout: 60000 });
  await wait(8000);
  const events = await p.evaluate(() => window.__events);
  fs.writeFileSync(process.argv[2], JSON.stringify(events, null, 1));
  await b.close();
})().catch(e => {
  console.error(e);
  process.exit(1);
});
