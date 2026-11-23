import {
  ctaCookieFor,
  ctaStyle,
  isLandingHost,
  isLandingPreview,
  LANDING_REF,
  landingBucket,
  landingUrl,
  landingVariant,
  parseLandingPercent,
} from './landingVariant';

describe('DR-56 landing v0 — who sees it', () => {
  it('reads the percent fail-closed: anything unknown is 0', () => {
    expect(parseLandingPercent(undefined)).toBe(0);
    expect(parseLandingPercent('')).toBe(0);
    expect(parseLandingPercent('off')).toBe(0);
    expect(parseLandingPercent('abc')).toBe(0);
    expect(parseLandingPercent('-5')).toBe(0);
    expect(parseLandingPercent('5')).toBe(5);
    expect(parseLandingPercent(' 10 ')).toBe(10);
    expect(parseLandingPercent('250')).toBe(100);
    expect(parseLandingPercent('7.9')).toBe(7);
  });

  it('keeps a visitor in the same arm on every visit', () => {
    const id = '1f0c2a77-9e44-4c8f-bb1e-3a2e9d8c0f11';
    expect(landingBucket(id)).toBe(landingBucket(id));
    expect(landingBucket(id)).toBeGreaterThanOrEqual(0);
    expect(landingBucket(id)).toBeLessThan(100);
  });

  it('splits visitors close to the configured share', () => {
    let inV0 = 0;
    for (let i = 0; i < 20000; i++) if (landingVariant({ terminalId: `t-${i}-x`, percent: 10, isApp: false }) === 'v0') inV0++;
    expect(inV0 / 20000).toBeGreaterThan(0.09);
    expect(inV0 / 20000).toBeLessThan(0.11);
  });

  it('never shows v0 at 0%, always at 100%', () => {
    expect(landingVariant({ terminalId: 'abc', percent: 0, isApp: false })).toBe('control');
    expect(landingVariant({ terminalId: 'abc', percent: 100, isApp: false })).toBe('v0');
  });

  it('leaves out the app and visitors without a terminal (first visit, crawlers)', () => {
    expect(landingVariant({ terminalId: 'abc', percent: 100, isApp: true })).toBeNull();
    expect(landingVariant({ terminalId: undefined, percent: 100, isApp: false })).toBeNull();
    expect(landingVariant({ terminalId: '', percent: 100, isApp: false })).toBeNull();
  });
});

describe('DR-56 — the split between the two designs (owner 2026-11-16)', () => {
  const { ownBucket, parseOwnShare, ctaStyle } = require('./landingVariant');
  const ids = Array.from({ length: 40000 }, (_, i) => `term-${i}-${(i * 7919) % 104729}`);

  it('takes v0m only out of the new-landing share: control and the share itself are unchanged', () => {
    ids.forEach(t => {
      const before = landingVariant({ terminalId: t, percent: 20, isApp: false });
      const after = landingVariant({ terminalId: t, percent: 20, isApp: false, ownShare: 50 });
      if (before === 'control') expect(after).toBe('control');
      else expect(['v0', 'v0m']).toContain(after);
    });
  });

  it('splits the share in two halves, each with both card-button styles in half', () => {
    const arms: Record<string, string[]> = { v0: [], v0m: [] };
    ids.forEach(t => {
      const arm = landingVariant({ terminalId: t, percent: 20, isApp: false, ownShare: 50 });
      if (arm === 'v0' || arm === 'v0m') arms[arm].push(t);
    });
    const total = arms.v0.length + arms.v0m.length;
    expect(arms.v0m.length / total).toBeGreaterThan(0.47);
    expect(arms.v0m.length / total).toBeLessThan(0.53);
    (['v0', 'v0m'] as const).forEach(arm => {
      const outline = arms[arm].filter(t => ctaStyle({ terminalId: t }) === 'outline').length / arms[arm].length;
      expect(outline).toBeGreaterThan(0.46);
      expect(outline).toBeLessThan(0.54);
    });
  });

  it('is the same for a terminal on every call, and off at share 0', () => {
    expect(ownBucket('abc')).toBe(ownBucket('abc'));
    expect(ids.some(t => landingVariant({ terminalId: t, percent: 100, isApp: false, ownShare: 0 }) === 'v0m')).toBe(false);
    expect(ids.every(t => landingVariant({ terminalId: t, percent: 100, isApp: false, ownShare: 100 }) === 'v0m')).toBe(true);
  });

  it('keeps the app, first visits and the preview out of both designs', () => {
    expect(landingVariant({ terminalId: 'abc', percent: 100, isApp: true, ownShare: 100 })).toBeNull();
    expect(landingVariant({ terminalId: undefined, percent: 100, isApp: false, ownShare: 100 })).toBeNull();
    expect(landingVariant({ terminalId: 'abc', percent: 100, isApp: false, preview: true, ownShare: 100 })).toBe('preview');
  });

  it('reads the share: unset = 50, unreadable or 0 = off, capped at 100', () => {
    expect(parseOwnShare(undefined)).toBe(100);
    expect(parseOwnShare('')).toBe(100);
    expect(parseOwnShare('0')).toBe(0);
    expect(parseOwnShare('abc')).toBe(0);
    expect(parseOwnShare('-5')).toBe(0);
    expect(parseOwnShare('30')).toBe(30);
    expect(parseOwnShare('250')).toBe(100);
  });
});

describe('DR-56 landing v0 — owner preview', () => {
  it('shows the new landing to whoever has the preview cookie, even at 0% and without a terminal', () => {
    expect(landingVariant({ terminalId: undefined, percent: 0, isApp: false, preview: true })).toBe('preview');
    expect(landingVariant({ terminalId: 'abc', percent: 0, isApp: false, preview: true })).toBe('preview');
  });

  it('keeps the preview out of both arms (its events must not count in the test)', () => {
    expect(landingVariant({ terminalId: 'abc', percent: 100, isApp: false, preview: true })).toBe('preview');
  });

  it('reads only the exact value 1 from the cookie', () => {
    expect(isLandingPreview('1')).toBe(true);
    expect(isLandingPreview(undefined)).toBe(false);
    expect(isLandingPreview('0')).toBe(false);
    expect(isLandingPreview('true')).toBe(false);
  });
});

describe('DR-56 landing v0 — links carry their origin', () => {
  it('adds ref, block and position and keeps the search on the semantic route', () => {
    const url = landingUrl('/s/tehran/', { text: 'سرگیجه' }, 'symptom', 3);
    const parsed = new URL(url, 'https://www.paziresh24.com');
    expect(parsed.pathname).toBe('/s/tehran/');
    expect(parsed.searchParams.get('text')).toBe('سرگیجه');
    expect(parsed.searchParams.get('ref')).toBe(LANDING_REF);
    expect(parsed.searchParams.get('lb')).toBe('symptom');
    expect(parsed.searchParams.get('lp')).toBe('3');
  });

  it('is registered under the exact value the gateway allows (semantic-search rules.json)', () => {
    expect(LANDING_REF).toBe('search_landing');
  });

  it('keeps turn_type for online links and drops empty params', () => {
    const parsed = new URL(landingUrl('/s/tehran/psychology/', { turn_type: 'consult', text: undefined }, 'quick_actions', 2), 'https://x');
    expect(parsed.searchParams.get('turn_type')).toBe('consult');
    expect(parsed.searchParams.has('text')).toBe(false);
  });
});

describe('DR-56 landing v0 — main site only', () => {
  it('runs on www.paziresh24.com (and localhost for checks), never on a partner or another host', () => {
    expect(isLandingHost('www.paziresh24.com')).toBe(true);
    expect(isLandingHost('localhost')).toBe(true);
    expect(isLandingHost('nobat.sbmu.ac.ir')).toBe(false);
    expect(isLandingHost('paziresh24.com')).toBe(false);
    expect(isLandingHost(undefined)).toBe(false);
  });
});

describe('DR-56 card buttons: filled or hollow, inside the new landing (owner, 2026-10-30)', () => {
  const ids = Array.from({ length: 4000 }, (_, i) => `t-${i}`);
  it('splits every share of the new landing about half and half (independent of the landing bucket)', () => {
    // review 2026-10-30: an FNV hash mod 2 is the parity of the input, so an unmixed bit followed the landing bucket
    const many = Array.from({ length: 40000 }, (_, i) => `${(i * 2654435761) >>> 0}-${i}`);
    [1, 5, 7, 10, 33].forEach(percent => {
      const inArm = many.filter(id => landingBucket(id) < percent);
      const hollow = inArm.filter(id => ctaStyle({ terminalId: id }) === 'outline').length / inArm.length;
      expect([percent, hollow > 0.42 && hollow < 0.58]).toEqual([percent, true]);
    });
  });
  it('lets a link pick a style for a look in the preview only (?dr56cta=outline|filled, 0 clears); no terminal means filled', () => {
    expect(ctaStyle({ terminalId: 't-1', override: 'outline', preview: true })).toBe('outline');
    expect(ctaStyle({ terminalId: 't-1', override: 'filled', preview: true })).toBe('filled');
    // a measured visitor keeps the terminal's half whatever cookie a look left behind
    expect(ctaStyle({ terminalId: 't-1', override: 'outline' })).toBe(ctaStyle({ terminalId: 't-1' }));
    expect(ctaStyle({ terminalId: null, override: 'bogus' })).toBe('filled');
    expect(ctaCookieFor('?dr56=1&dr56cta=outline')).toContain('dr56_cta=outline');
    expect(ctaCookieFor('?dr56cta=0')).toContain('max-age=0');
    expect(ctaCookieFor('?dr56=1')).toBeNull();
  });
});
