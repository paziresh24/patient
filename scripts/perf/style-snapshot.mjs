// Snapshot computed styles of every element on a set of pages (mobile viewport), to diff two
// builds for CSS refactors. Usage: node scripts/perf/style-snapshot.mjs <baseUrl> <out.json>
import { chromium } from '@playwright/test';
import fs from 'fs';

const [baseUrl, out] = process.argv.slice(2);
const PAGES = ['/', '/s/tehran/cardiovascular/', '/dr/%D8%AF%DA%A9%D8%AA%D8%B1-%D8%A7%D8%AD%D8%B3%D8%A7%D9%86-%D8%B3%D8%AE%D8%A7%D9%88%D8%AA%DB%8C-%D9%85%D9%82%D8%AF%D9%85-55/', '/_/apps/', '/login/', '/patient/appointments/'];
const PROPS = ['display', 'position', 'box-sizing', 'width', 'height', 'margin', 'padding', 'border-top', 'border-radius', 'color', 'background-color', 'background-image', 'font-family', 'font-size', 'font-weight', 'line-height', 'text-align', 'white-space', 'flex-direction', 'align-items', 'justify-content', 'gap', 'grid-template-columns', 'overflow', 'opacity', 'visibility', 'z-index', 'top', 'left', 'transform', 'box-shadow', 'text-decoration-line', 'list-style-type', 'cursor', 'object-fit'];

const browser = await chromium.launch({ channel: 'chrome', args: ['--ignore-certificate-errors'] });
const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 1, ignoreHTTPSErrors: true, reducedMotion: 'reduce' });
// Block analytics so runs never touch real data.
await ctx.route(/clarity|google-analytics|googletagmanager|matomo|splunk|sentry|hotjar/i, (r) => r.abort());
const result = {};
for (const p of PAGES) {
  const page = await ctx.newPage();
  await page.goto(baseUrl + p, { waitUntil: 'networkidle', timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(2500);
  result[p] = await page.evaluate((props) => {
    const pathOf = (el) => {
      const parts = [];
      for (let e = el; e && e.nodeType === 1 && e !== document.documentElement; e = e.parentElement) {
        let i = 0;
        for (let s = e.previousElementSibling; s; s = s.previousElementSibling) if (s.tagName === e.tagName) i++;
        parts.unshift(e.tagName.toLowerCase() + ':' + i);
      }
      return parts.join('/');
    };
    const out = {};
    for (const el of document.body.querySelectorAll('*')) {
      if (['SCRIPT', 'STYLE', 'LINK', 'META', 'NOSCRIPT'].includes(el.tagName)) continue;
      const cs = getComputedStyle(el);
      const v = {};
      for (const k of props) v[k] = cs.getPropertyValue(k);
      out[pathOf(el)] = v;
    }
    return out;
  }, PROPS);
  await page.close();
}
await browser.close();
fs.writeFileSync(out, JSON.stringify(result));
console.log(Object.entries(result).map(([k, v]) => `${k}: ${Object.keys(v).length} elements`).join('\n'));
