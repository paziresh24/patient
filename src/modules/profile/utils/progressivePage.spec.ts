import { pickHeadImage, progressiveHeadArgs, revealSectionStates, isProgressiveProfileShell } from './progressivePage';

describe('isProgressiveProfileShell', () => {
  const base = { shouldFetchOnClient: true, hasInformation: false, isSsrErrorPage: false };
  it('on for a client-fetch shell', () => {
    expect(isProgressiveProfileShell(base)).toBe(true);
  });
  it('on when SSR delivered no information', () => {
    expect(isProgressiveProfileShell({ ...base, shouldFetchOnClient: false })).toBe(true);
  });
  it('off for a full SSR render', () => {
    expect(isProgressiveProfileShell({ ...base, shouldFetchOnClient: false, hasInformation: true })).toBe(false);
  });
  it('off for an SSR error page', () => {
    expect(isProgressiveProfileShell({ ...base, isSsrErrorPage: true })).toBe(false);
  });
});

describe('revealSectionStates', () => {
  it('is per position: a repeated id early in the order is not held back by a later pending section', () => {
    const ready = (id: string) => id !== 'reviews';
    expect(revealSectionStates(['booking', 'widgets', 'reviews', 'widgets'] as any, ready as any)).toEqual([
      'decided',
      'decided',
      'pending',
      'pending',
    ]);
  });
  it('a revealed section never goes back to its skeleton when its readiness flips back', () => {
    const revealed = new Set<string>();
    let chatPending = false;
    const ready = (id: string) => id !== 'booking' || !chatPending;
    expect(revealSectionStates(['booking', 'risman'] as any, ready as any, revealed)).toEqual(['decided', 'decided']);
    chatPending = true; // the gate's query key moved to the user id and is loading again
    expect(revealSectionStates(['booking', 'risman'] as any, ready as any, revealed)).toEqual(['decided', 'decided']);
    // without the set (another doctor): readiness decides as before
    expect(revealSectionStates(['booking', 'risman'] as any, ready as any)).toEqual(['pending', 'pending']);
  });
  it('repeated ids are remembered per occurrence', () => {
    const revealed = new Set<string>(['widgets#0']);
    expect(revealSectionStates(['widgets', 'widgets'] as any, () => false, revealed)).toEqual(['decided', 'pending']);
  });
  it('everything decided when not progressive (ready always true)', () => {
    expect(revealSectionStates(['about', 'seo'] as any, () => true)).toEqual(['decided', 'decided']);
  });
});

describe('progressiveHeadArgs', () => {
  const seed = { display_name: 'الف ب', image: 'https://pic/1', expertiseText: 'قلب | عروق' };
  const real = { displayName: undefined, imageUrl: '', serviceList: [], pageViewCount: undefined, subTitle: 'x' };

  it('falls back to the seed while real values are pending; the view count is a placeholder', () => {
    const out = progressiveHeadArgs(real, { seed, pieces: { expertise: undefined, pageView: undefined } as any });
    expect(out.displayName).toBe('الف ب');
    expect(out.serviceList).toEqual(['قلب', 'عروق']);
    expect(out.pageViewCount).toBeUndefined();
    expect(out.pageViewPending).toBe(true);
  });

  it('real values win once present', () => {
    const out = progressiveHeadArgs(
      { ...real, displayName: 'واقعی', serviceList: ['x'], pageViewCount: 5 },
      { seed, pieces: { expertise: [], pageView: 5, fullName: {} } as any },
    );
    expect(out).toMatchObject({ displayName: 'واقعی', serviceList: ['x'], pageViewCount: 5, pageViewPending: false });
  });

  it('seed name beats the slug-derived display_name while the name piece is pending', () => {
    const out = progressiveHeadArgs({ ...real, displayName: 'دکتر الف ب 1' }, { seed, pieces: { fullName: undefined } as any });
    expect(out.displayName).toBe('الف ب');
  });

  it('no seed → only the view-count placeholder flag', () => {
    expect(progressiveHeadArgs(real, { seed: null, pieces: {} as any })).toEqual({ ...real, pageViewPending: true });
  });

  it('SSR render (no progress) → args unchanged', () => {
    expect(progressiveHeadArgs(real, null)).toBe(real);
  });
});

describe('pickHeadImage', () => {
  const seedImage = 'https://pic.paziresh24.com/api/image/72066';
  const thumb = 'https://pic.paziresh24.com/api/image/72066?p=thumb';
  const other = 'https://pic.paziresh24.com/api/image/99?p=thumb';
  const noimage = 'https://www.paziresh24.com/api/getImage/p24/search-men/noimage.png';

  it('seed from the first frame while the profile URL is unknown', () => {
    expect(pickHeadImage({ seedImage, finalUrl: noimage, finalKnown: false, finalLoaded: false })).toBe(seedImage);
  });
  it('keeps the seed when the profile shows the same picture (thumb of the same id)', () => {
    expect(pickHeadImage({ seedImage, finalUrl: thumb, finalKnown: true, finalLoaded: true })).toBe(seedImage);
  });
  it('a different picture replaces the seed only after it loaded', () => {
    expect(pickHeadImage({ seedImage, finalUrl: other, finalKnown: true, finalLoaded: false })).toBe(seedImage);
    expect(pickHeadImage({ seedImage, finalUrl: other, finalKnown: true, finalLoaded: true })).toBe(other);
  });
  it('no seed: unknown (placeholder) until final, never the pending noimage fallback', () => {
    expect(pickHeadImage({ finalUrl: noimage, finalKnown: false, finalLoaded: false })).toBeUndefined();
    expect(pickHeadImage({ finalUrl: thumb, finalKnown: true, finalLoaded: false })).toBe(thumb);
    expect(pickHeadImage({ finalUrl: noimage, finalKnown: true, finalLoaded: false })).toBe(noimage);
  });
});
