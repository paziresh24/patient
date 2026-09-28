import { progressiveHeadArgs, revealSectionStates, isProgressiveProfileShell } from './progressivePage';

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
  it('everything decided when not progressive (ready always true)', () => {
    expect(revealSectionStates(['about', 'seo'] as any, () => true)).toEqual(['decided', 'decided']);
  });
});

describe('progressiveHeadArgs', () => {
  const seed = { display_name: 'الف ب', image: 'https://pic/1', expertiseText: 'قلب | عروق', pageView: '12' };
  const real = { displayName: undefined, imageUrl: '', serviceList: [], pageViewCount: undefined, subTitle: 'x' };

  it('falls back to the seed while real values are pending', () => {
    const out = progressiveHeadArgs(real, seed, { expertise: undefined, pageView: undefined } as any);
    expect(out.displayName).toBe('الف ب');
    expect(out.imageUrl).toBe('https://pic/1');
    expect(out.serviceList).toEqual(['قلب', 'عروق']);
    expect(out.pageViewCount).toBe('12');
  });

  it('real values win once present', () => {
    const out = progressiveHeadArgs(
      { ...real, displayName: 'واقعی', imageUrl: 'https://real', serviceList: ['x'], pageViewCount: 5 },
      seed,
      { expertise: [], pageView: 5, fullName: {} } as any,
    );
    expect(out).toMatchObject({ displayName: 'واقعی', imageUrl: 'https://real', serviceList: ['x'], pageViewCount: 5 });
  });

  it('seed name beats the slug-derived display_name while the name piece is pending', () => {
    const out = progressiveHeadArgs({ ...real, displayName: 'دکتر الف ب 1' }, seed, { fullName: undefined } as any);
    expect(out.displayName).toBe('الف ب');
  });

  it('no seed → args unchanged', () => {
    expect(progressiveHeadArgs(real, null, {} as any)).toEqual(real);
  });
});
