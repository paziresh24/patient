/**
 * What `/` sends on load, started only after the page is interactive (load + idle): GTM (→ Clarity, GA),
 * Elastic RUM, first-touch attribution, the Splunk `home-page-load` event.
 */
const idle = (fn: () => void, timeout = 2000) => {
  const ric = (window as any).requestIdleCallback as undefined | ((cb: () => void, o?: { timeout: number }) => number);
  if (typeof ric === 'function') ric(fn, { timeout });
  else setTimeout(fn, 1500);
};

export const startLabAnalytics = () => {
  const run = () =>
    idle(async () => {
      const [{ captureFirstTouchAttribution }, { splunkInstance }, { decideHomeHintArm }] = await Promise.all([
        import('@/common/analytics/attribution'),
        import('@/common/services/splunk'),
        import('@/modules/search/hooks/useSearchHint'),
      ]);
      void captureFirstTouchAttribution();
      splunkInstance('homepage').sendEvent({
        group: 'home-page-load',
        type: 'home-page-load',
        event: { features: { 'health-assistants-button': false, 'search-hint-arm': decideHomeHintArm() } },
      });
      import('@/common/services/rum/elastic')
        .then(rum => rum.initElasticRum('/'))
        .catch(() => undefined);
      // Plus SDK (the «talk to a doctor now» pill and the upgrade sheets) — _app's PlusHostBootstrap.
      import('../../lib/plus/plusClient')
        .then(m => m.ensurePlusHostReady())
        .catch(() => undefined);
      // GTM, exactly the snippet _app injects (it loads Clarity and GA).
      const w = window as any;
      w.dataLayer = w.dataLayer || [];
      w.dataLayer.push({ 'gtm.start': new Date().getTime(), 'event': 'gtm.js' });
      const s = document.createElement('script');
      s.async = true;
      s.src = 'https://www.googletagmanager.com/gtm.js?id=GTM-P5RPLDP';
      document.head.appendChild(s);
    });
  if (document.readyState === 'complete') run();
  else window.addEventListener('load', run, { once: true });
};
