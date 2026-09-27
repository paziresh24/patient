import { dataPathFromEntry, dataPathOf, summarizeTransition } from './routeTransition';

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
