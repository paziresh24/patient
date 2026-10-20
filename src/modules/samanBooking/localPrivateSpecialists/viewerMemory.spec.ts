import {
  IGNORED_VIEWS_BEFORE_ROTATION,
  ViewerMemory,
  demoteIgnoredForViewer,
  pickForViewer,
  readViewerMemory,
  recordViewerClick,
  recordViewerViews,
} from './viewerMemory';

const OWN = 'دکتر-علی-اصیلیان';
const mem = (doctors: Record<string, number> = {}, tiers: ViewerMemory['tiers'] = {}): ViewerMemory => ({ doctors, tiers, updatedAt: Date.now() });
const list = [
  { slug: 'c1', _tier: 'clinic' as const },
  { slug: 'o1', _tier: 'online' as const },
  { slug: 'o2', _tier: 'online' as const },
  { slug: 'f1', _tier: 'office' as const },
];
const slugs = list.map(item => item.slug);

beforeEach(() => window.localStorage.clear());

describe('pickForViewer', () => {
  it('takes the first tier the viewer has not ignored, then the first doctor not ignored in it', () => {
    expect(pickForViewer(list, slugs, mem())).toEqual({ index: 0, tierSkips: 0 });
    expect(pickForViewer(list, slugs, mem({}, { clinic: 2 }))).toEqual({ index: 1, tierSkips: 1 });
    expect(pickForViewer(list, slugs, mem({ o1: 2 }, { clinic: 2 }))).toEqual({ index: 2, tierSkips: 1 });
    expect(pickForViewer(list, slugs, mem({}, { clinic: 2, online: 3 }))).toEqual({ index: 3, tierSkips: 2 });
  });

  it('when everything was ignored, the least-viewed doctor', () => {
    const all = mem({ c1: 5, o1: 3, o2: 2, f1: 4 }, { clinic: 2, online: 2, office: 2 });
    expect(pickForViewer(list, slugs, all)).toEqual({ index: 2, tierSkips: 3 });
  });

  it('empty list', () => {
    expect(pickForViewer([], [], mem())).toEqual({ index: -1, tierSkips: 0 });
  });
});

describe('demoteIgnoredForViewer', () => {
  it('moves ignored doctors to the end, keeping the order of both groups', () => {
    const result = demoteIgnoredForViewer(list, slugs, mem({ c1: IGNORED_VIEWS_BEFORE_ROTATION, o2: 9 }));
    expect(result.list.map(item => item.slug)).toEqual(['o1', 'f1', 'c1', 'o2']);
    expect(result.demoted).toBe(2);
  });
});

describe('storage', () => {
  it('counts views per doctor and once per tier, and a click clears them', () => {
    recordViewerViews(OWN, [
      { slug: 'o1', tier: 'online' },
      { slug: 'o2', tier: 'online' },
    ]);
    recordViewerViews(OWN, [{ slug: 'o1', tier: 'online' }]);
    expect(readViewerMemory(OWN)).toEqual(expect.objectContaining({ doctors: { o1: 2, o2: 1 }, tiers: { online: 2 } }));
    recordViewerClick(OWN, 'o1', 'online');
    expect(readViewerMemory(OWN)).toEqual(expect.objectContaining({ doctors: { o2: 1 }, tiers: {} }));
  });

  it('is per profile and stores no personal data', () => {
    recordViewerViews(OWN, [{ slug: 'o1', tier: 'online' }]);
    expect(readViewerMemory('دکتر-دیگر').doctors).toEqual({});
    expect(Object.keys(JSON.parse(window.localStorage.getItem(`p24:local-specialists:${OWN}`) ?? '{}')).sort()).toEqual([
      'doctors',
      'tiers',
      'updatedAt',
    ]);
  });

  it('survives a broken value, an expired value and a throwing storage', () => {
    window.localStorage.setItem(`p24:local-specialists:${OWN}`, '[]');
    expect(readViewerMemory(OWN).doctors).toEqual({});
    window.localStorage.setItem(
      `p24:local-specialists:${OWN}`,
      JSON.stringify({ doctors: { o1: 9 }, tiers: {}, updatedAt: Date.now() - 31 * 24 * 3600 * 1000 }),
    );
    expect(readViewerMemory(OWN).doctors).toEqual({});
    const setItem = jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    expect(() => recordViewerViews(OWN, [{ slug: 'o1', tier: 'online' }])).not.toThrow();
    setItem.mockRestore();
  });
});
