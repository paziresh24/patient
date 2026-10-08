import { dataPathFromEntry, dataPathOf, summarizeTransition, startRouteTransitionRum } from './routeTransition';
import { watchProfileReadiness } from './profileReadiness';
jest.mock('./profileReadiness', () => ({ watchProfileReadiness: jest.fn() }));

const res = (name: string, startTime: number, responseEnd: number, transferSize = 500, decodedBodySize = 2000) => ({
  name,
  startTime,
  responseEnd,
  transferSize,
  decodedBodySize,
});

describe('RUM route transition — phase split', () => {
  it('splits network vs render and flags a network data fetch', () => {
    const out = summarizeTransition({
      startedAt: 1000,
      completedAt: 1500,
      paintedAt: 1520,
      resources: [
        res('https://x/_next/data/B/fa/s.json', 1010, 1100),
        res('https://x/_next/static/chunks/a.js', 1005, 1200),
      ],
    });
    expect(out).toEqual({
      total_ms: 500,
      paint_ms: 520,
      data_ms: 100,
      data_source: 'network',
      chunks_ms: 200,
      chunks_count: 1,
      render_ms: 300,
    });
  });

  it('detects an HTTP-cache hit (0 bytes transferred, non-empty body)', () => {
    const out = summarizeTransition({
      startedAt: 0,
      completedAt: 100,
      paintedAt: null,
      resources: [res('https://x/_next/data/B/fa/s.json', 2, 4, 0, 1800)],
    });
    expect(out.data_source).toBe('cache');
    expect(out.paint_ms).toBeNull();
  });

  it('ignores entries outside the transition window (e.g. the intent prefetch itself)', () => {
    const out = summarizeTransition({
      startedAt: 1000,
      completedAt: 1200,
      paintedAt: 1210,
      resources: [res('https://x/_next/data/B/fa/s.json', 900, 990)],
    });
    expect(out.data_source).toBe('none');
    expect(out.data_ms).toBeNull();
    expect(out.render_ms).toBe(200);
  });
});

describe('RUM route transition — data request attribution', () => {
  it('uses the destination data request, not a concurrent prefetch of another link', () => {
    const out = summarizeTransition({
      startedAt: 0,
      completedAt: 500,
      paintedAt: null,
      targetPath: '/booking/dr-a/?centerId=1',
      resources: [
        res('https://x/_next/data/B/fa/booking/dr-a.json?centerId=1&slug=dr-a', 5, 120),
        res('https://x/_next/data/B/fa/dr/dr-b.json?slug=dr-b', 200, 900), // intent prefetch, ends after complete
      ],
    });
    expect(out.data_ms).toBe(120);
    expect(out.data_source).toBe('network');
  });

  it('maps data URLs to paths (root, locale, encoding)', () => {
    expect(dataPathFromEntry('https://x/_next/data/B/fa.json')).toBe(dataPathOf('/'));
    expect(dataPathFromEntry('https://x/_next/data/B/fa/s/tehran.json?params=tehran')).toBe('/s/tehran');
    expect(dataPathFromEntry('https://x/_next/data/B/fa/dr/%D8%AF%DA%A9.json?slug=x')).toBe(dataPathOf('/dr/%D8%AF%DA%A9/'));
  });
});

describe('profile readiness follows the sampled navigation lifecycle', () => {
  it('keeps the watcher after complete, rejects stale route events, and joins the same transition id', () => {
    jest.useFakeTimers();
    const random = jest.spyOn(Math, 'random').mockReturnValue(0);
    const originalObserver = window.PerformanceObserver;
    const originalFetch = window.fetch;
    const originalRaf = window.requestAnimationFrame;
    window.PerformanceObserver = class { observe() {} disconnect() {} } as any;
    window.fetch = jest.fn(() => Promise.resolve({})) as any;
    window.requestAnimationFrame = jest.fn(() => 1);
    window.matchMedia = ((q: string) => ({ matches: false, media: q })) as any;
    const handlers: Record<string, any> = {};
    const watchers: any[] = [];
    (watchProfileReadiness as jest.Mock).mockImplementation((navigation, send) => {
      const stop = Object.assign(jest.fn(), { routeComplete: jest.fn() });
      watchers.push({ navigation, send, stop }); return stop;
    });
    const router = { pathname: '/s/[[...params]]', events: { on: (e: string, h: any) => { handlers[e] = h; }, off: (e: string) => { delete handlers[e]; } } };
    const cleanup = startRouteTransitionRum(router as any);
    handlers.routeChangeStart('/dr/private-a/?sensitive=query', { shallow: false });
    handlers.routeChangeStart('/dr/private-b/', { shallow: false });
    expect(watchers[0].stop).toHaveBeenCalledTimes(1);
    handlers.routeChangeError(new Error('cancelled A'), '/dr/private-a/');
    handlers.routeChangeComplete('/dr/private-a/');
    expect(watchers[1].stop).not.toHaveBeenCalled();
    expect(watchers[1].stop.routeComplete).not.toHaveBeenCalled();
    router.pathname = '/dr/[slug]';
    handlers.routeChangeComplete('/dr/private-b/');
    expect(watchers[1].stop.routeComplete).toHaveBeenCalledTimes(1);
    expect(watchers[1].stop).not.toHaveBeenCalled();
    watchers[1].send({ milestone: 'booking_cta_ready', elapsed_ms: 2000, transition_id: watchers[1].navigation.transitionId, from_route: '/s/[[...params]]', to_route: '/dr/[slug]' });
    jest.advanceTimersByTime(1500);
    const payloads = (window.fetch as jest.Mock).mock.calls.map(([, o]) => JSON.parse(o.body));
    expect(payloads.find(p => p.sourcetype === 'route_transition').event.transition_id).toBe(watchers[1].navigation.transitionId);
    const readiness = payloads.find(p => p.sourcetype === 'profile_readiness').event;
    expect(JSON.stringify(readiness)).not.toMatch(/private-a|private-b|sensitive|terminal_id/);
    cleanup(); expect(watchers[1].stop).toHaveBeenCalledTimes(1);
    random.mockRestore(); window.PerformanceObserver = originalObserver; window.fetch = originalFetch; window.requestAnimationFrame = originalRaf;
    jest.useRealTimers();
  });
});
