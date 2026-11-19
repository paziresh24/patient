import { UNIVERSITY_OF_CENTER } from './universityCenters';
import {
  realTurnSuggestions,
  samanOpenCandidates,
  profileSuggestionMode,
  showAsideOnlineRecommend,
  universityCity,
  expertiseRelation,
  expertisesOf,
  universityCandidates,
  universityContext,
  universityContextOfCenter,
  universityEmptyLink,
} from './rank';

// Real Isfahan (mui) centers from universityCenters.ts: 272 = Feiz eye hospital, 305 and 501 = other mui centers.
const FEIZ = '272';
const OTHER_MUI = '501';
const OFFICE = 'office-not-in-any-university';
const NOW = 1_795_000_000; // seconds
const FUTURE = NOW + 86_400;
const PAST = NOW - 86_400;

const exp = (name: string, group: string, degree = 'متخصص') => ({
  degree: { name: degree },
  expertise: { name },
  // every expertise also sits in catch-all groups; only the first one may count
  expertise_groups: [{ name: group }, { name: 'کرونا ویروس' }],
});
const hit = (title: string, expertises: any[], centers: string[], turns: Record<string, number> = {}) => ({
  type: 'doctor',
  title,
  url: `/dr/${title.replace(/\s+/g, '-')}/`,
  expertises,
  centers: centers.map(id => ({ id, name: `center ${id}` })),
  freeturns_info: Object.entries(turns).map(([center_id, freeturn]) => ({ center_id, freeturn: String(freeturn) })),
});

const EYE = [exp('چشم پزشکی', 'چشم پزشکی')];
const ctx = universityContext([{ id: FEIZ }, { id: OFFICE }])!;

describe('universityContext', () => {
  it('a doctor with a university center is a university doctor of that university', () => {
    expect(ctx.university).toBe('mui');
    expect(ctx.centerIds).toEqual([FEIZ]);
    expect(ctx.universityCenterIds).toEqual(expect.arrayContaining([FEIZ, OTHER_MUI]));
  });
  it('an office-only doctor is not', () => {
    expect(universityContext([{ id: OFFICE }, { id: '5532' }])).toBeNull();
    expect(universityContext(undefined)).toBeNull();
  });
  it('the booking page reads the center being booked', () => {
    expect(universityContextOfCenter(FEIZ)?.university).toBe('mui');
    expect(universityContextOfCenter(OFFICE)).toBeNull();
  });
});

describe('expertiseRelation', () => {
  const own = expertisesOf({ expertises: [exp('گوش و حلق و بینی و جراحی سر و گردن', 'گوش، حلق و بینی')] });
  it('a shared catch-all group («کرونا ویروس») does not make ENT and internal medicine close', () => {
    expect(expertiseRelation(own, expertisesOf({ expertises: [exp('بیماریهای داخلی', 'داخلی')] }))).toBeNull();
  });
  it('same expertise name is «same», a fellowship of the same field is «close»', () => {
    const eye = expertisesOf({ expertises: EYE });
    expect(expertiseRelation(eye, expertisesOf({ expertises: EYE }))).toBe('same');
    expect(expertiseRelation(eye, expertisesOf({ expertises: [exp('گلوکوم', 'چشم پزشکی', 'فلوشیپ')] }))).toBe('close');
  });
  it('an optometrist is not suggested instead of an ophthalmologist', () => {
    const eye = expertisesOf({ expertises: EYE });
    expect(expertiseRelation(eye, expertisesOf({ expertises: [exp('بینایی سنجی', 'چشم پزشکی', 'کارشناس ارشد')] }))).toBeNull();
  });
  it('adult gastroenterology is close to neither pediatric gastroenterology nor a transplant surgeon', () => {
    const gi = expertisesOf({ expertises: [exp('گوارش و کبد بالغین', 'گوارش و معده', 'فوق تخصص')] });
    expect(expertiseRelation(gi, expertisesOf({ expertises: [exp('گوارش اطفال', 'گوارش و معده', 'فوق تخصص')] }))).toBeNull();
    expect(
      expertiseRelation(gi, expertisesOf({ expertises: [exp('پیوند کبد', 'گوارش و معده', 'فلوشیپ'), exp('جراحی عمومی', 'جراحی')] })),
    ).toBeNull();
  });
  it('reads the profile shape (expertise_name/degree_name + group_expertises)', () => {
    const profile = expertisesOf({
      group_expertises: [{ name: 'چشم پزشکی', en_slug: 'ophthalmology' }],
      expertises: [{ expertise_name: 'چشم پزشکی', degree_name: 'متخصص', slug: 'ophthalmology' }],
    });
    expect(expertiseRelation(profile, expertisesOf({ expertises: EYE }))).toBe('same');
  });
});

describe('universityCandidates', () => {
  const own = expertisesOf({ expertises: EYE });
  const run = (hits: any[]) => universityCandidates(hits, ctx, own, 'دکتر-خودش', NOW);

  it('orders same center before the rest of the university, same expertise before close', () => {
    const list = run([
      hit('univ same', EYE, [OTHER_MUI], { [OTHER_MUI]: FUTURE }),
      hit('center close', [exp('گلوکوم', 'چشم پزشکی', 'فلوشیپ')], [FEIZ], { [FEIZ]: FUTURE }),
      hit('univ close', [exp('گلوکوم', 'چشم پزشکی', 'فلوشیپ')], [OTHER_MUI], { [OTHER_MUI]: FUTURE }),
      hit('center same', EYE, [FEIZ], { [FEIZ]: FUTURE }),
    ]);
    expect(list.map(c => [c.hit.title, c.tier])).toEqual([
      ['center same', 1],
      ['center close', 2],
      ['univ same', 3],
      ['univ close', 4],
    ]);
  });
  it('never a doctor outside the university, never the doctor himself, never a service listing', () => {
    const list = run([
      hit('outside', EYE, [OFFICE], { [OFFICE]: FUTURE }),
      { ...hit('self', EYE, [FEIZ], { [FEIZ]: FUTURE }), url: '/dr/دکتر-خودش/' },
      hit('درمانگاه جنرال چشم', EYE, [FEIZ], { [FEIZ]: FUTURE }),
    ]);
    expect(list).toEqual([]);
  });
  it('a turn at his own office does not count — only an indexed future turn at a university center (Dr. Karbasi, 2026-11-18)', () => {
    const list = run([
      hit('office turn only', EYE, [FEIZ, OFFICE], { [FEIZ]: PAST, [OFFICE]: FUTURE }),
      hit('university turn', EYE, [FEIZ], { [FEIZ]: FUTURE }),
    ]);
    expect(list.map(c => c.hit.title)).toEqual(['university turn']);
    expect(list[0].centerIds).toEqual([FEIZ]);
  });
});

describe('place order (owner 2026-11-19: Isfahan first, then other cities nearest first)', () => {
  const own = expertisesOf({ expertises: EYE });
  // real mui centers; their places come from the hits, as in the search index (map + city_name)
  const ISF_OTHER = '270';
  const KASHAN = '271';
  const NAJAFABAD = '12fe38ec-7e4a-11eb-8bac-005056b09c11';
  const FAR = '1cd55951-63fb-11ed-8dd2-005056ade667';
  const at = (id: string, city: string, lat: number, lon: number) => ({ id, name: `بیمارستان ${city} ${id}`, city_name: city, map: { lat, lon } });
  const placed = (title: string, expertises: any[], center: any, turn = FUTURE) => ({
    ...hit(title, expertises, [center.id], { [center.id]: turn }),
    centers: [center],
  });
  const feiz = at(FEIZ, 'اصفهان', 32.66, 51.67);
  const list = universityCandidates(
    [
      placed('kashan same', EYE, at(KASHAN, 'کاشان', 33.98, 51.43)), // ~148 km
      placed('far same', EYE, at(FAR, 'شهرضا', 32.0, 51.87), FUTURE - 100), // ~75 km, soonest turn
      placed('najafabad same', EYE, at(NAJAFABAD, 'نجف آباد', 32.63, 51.36)), // ~29 km
      placed('isfahan close', [exp('گلوکوم', 'چشم پزشکی', 'فلوشیپ')], at(ISF_OTHER, 'اصفهان', 32.64, 51.69)),
      placed('isfahan same', EYE, at(ISF_OTHER, 'اصفهان', 32.64, 51.69), FUTURE + 999),
      placed('feiz close', [exp('گلوکوم', 'چشم پزشکی', 'فلوشیپ')], feiz),
      placed('feiz same', EYE, feiz, FUTURE + 999),
    ],
    ctx,
    own,
    'self',
    NOW,
  );
  it('own center → same city (same expertise first) → other cities by distance, whatever the turn time', () => {
    expect(list.map(c => c.hit.title)).toEqual([
      'feiz same',
      'feiz close',
      'isfahan same',
      'isfahan close',
      'najafabad same',
      'far same',
      'kashan same',
    ]);
  });
  it('keeps the distance and same-city facts for the card and the events', () => {
    const byTitle = Object.fromEntries(list.map(c => [c.hit.title, c]));
    expect(byTitle['isfahan same'].sameCity).toBe(true);
    expect(byTitle['najafabad same'].sameCity).toBe(false);
    expect(Math.round(byTitle['najafabad same'].distanceKm!)).toBeGreaterThan(20);
    expect(Math.round(byTitle['najafabad same'].distanceKm!)).toBeLessThan(40);
    expect(byTitle['kashan same'].distanceKm!).toBeGreaterThan(byTitle['far same'].distanceKm!);
  });
  it('two hospitals of one city sort together, by that city\'s nearest hospital', () => {
    const KASHAN_2 = '26b47476-5d5f-11f0-a777-fa163e8a0bb8';
    const together = universityCandidates(
      [
        placed('kashan far hospital', EYE, at(KASHAN_2, 'کاشان', 34.1, 51.5), FUTURE - 50), // a little further, sooner turn
        placed('far', EYE, at(FAR, 'شهرضا', 32.0, 51.87)),
        placed('kashan near hospital', EYE, at(KASHAN, 'کاشان', 33.98, 51.43)),
      ],
      ctx,
      own,
      'self',
      NOW,
      undefined,
      [{ id: FEIZ, location: { lat: 32.66, lon: 51.67 }, city: 'اصفهان' }],
    );
    expect(together.map(c => c.hit.title)).toEqual(['far', 'kashan far hospital', 'kashan near hospital']);
  });
  it('the page\'s own center location is used when no hit carries the own center', () => {
    const noOwnInHits = universityCandidates(
      [placed('kashan', EYE, at(KASHAN, 'کاشان', 33.98, 51.43)), placed('najafabad', EYE, at(NAJAFABAD, 'نجف آباد', 32.63, 51.36))],
      ctx,
      own,
      'self',
      NOW,
      undefined,
      [{ id: FEIZ, location: { lat: 32.66, lon: 51.67 }, city: 'اصفهان' }],
    );
    expect(noOwnInHits.map(c => c.hit.title)).toEqual(['najafabad', 'kashan']);
  });
});

describe('who is shown: Saman picks whom to check, the real turn decides', () => {
  const own = expertisesOf({ expertises: EYE });
  const candidates = universityCandidates(
    [
      hit('a', EYE, [FEIZ, OFFICE], { [FEIZ]: FUTURE }),
      hit('b', EYE, [FEIZ], { [FEIZ]: FUTURE }),
      hit('c', EYE, [FEIZ], { [FEIZ]: FUTURE }),
      hit('d', EYE, [OTHER_MUI], { [OTHER_MUI]: FUTURE }),
      hit('e', EYE, [FEIZ], { [FEIZ]: FUTURE }),
    ],
    ctx,
    own,
    'self',
    NOW,
  );
  const status = (center: string, ok: boolean) => ({ centers: [{ id: center, availability_status: { booking_available: ok } }] });
  const byTitle: Record<string, any> = {
    a: { centers: [status(FEIZ, false).centers[0], status(OFFICE, true).centers[0]] }, // open only at his office
    b: status(FEIZ, true),
    c: status(FEIZ, true),
    d: status(OTHER_MUI, true),
    e: undefined, // Saman did not answer: skipped, never assumed
  };
  const open = samanOpenCandidates(candidates, candidates.map(c => byTitle[c.hit.title]));

  it('checks only doctors Saman calls open AT a counted university center, in candidate order', () => {
    expect(open.map(c => [c.hit.title, c.centerId])).toEqual([
      ['b', FEIZ],
      ['c', FEIZ],
      ['d', OTHER_MUI],
    ]);
  });
  it('shows only those with a real free turn (Saman open but no free time = not shown — Dr. Jamshidian)', () => {
    const shown = realTurnSuggestions(open, [null, { from: NOW + 500, serviceId: 's-c' }, { from: NOW + 100, serviceId: 's-d' }]);
    expect(shown.map(s => [s.hit.title, s.slot, s.serviceId])).toEqual([
      ['c', NOW + 500, 's-c'],
      ['d', NOW + 100, 's-d'], // own center first even with a later turn
    ]);
  });
  it('same place and expertise: the sooner real turn first (Dr. Barfi: Erfani 1 آذر before Attaran 14 آذر)', () => {
    const shown = realTurnSuggestions(open, [{ from: NOW + 900, serviceId: 's-b' }, { from: NOW + 300, serviceId: 's-c' }, null]);
    expect(shown.map(s => s.hit.title)).toEqual(['c', 'b']);
  });
  it('a check not answered (undefined) is never shown; at most 3', () => {
    expect(realTurnSuggestions(open, [undefined, undefined, undefined])).toEqual([]);
    const many = [...open, ...open].map((c, i) => ({ ...c, slug: `${c.slug}${i}` }));
    expect(realTurnSuggestions(many, many.map(() => ({ from: NOW + 1, serviceId: 's' })))).toHaveLength(3);
  });
});

describe('live-check regressions (2026-11-18, 36 real university doctors)', () => {
  const own = expertisesOf({ expertises: EYE });

  it('never suggests the same person under another profile (Dr. Athari, two slugs)', () => {
    const list = universityCandidates(
      [{ ...hit('بابک اطهری', EYE, [FEIZ], { [FEIZ]: FUTURE }), url: '/dr/دکتر-بابک-اطهری-2/' }, hit('دیگری', EYE, [FEIZ], { [FEIZ]: FUTURE })],
      ctx,
      own,
      'دکتر-بابک-اطهری',
      NOW,
      'بابک اطهری',
    );
    expect(list.map(c => c.hit.title)).toEqual(['دیگری']);
  });

  it('a placeholder expertise («نامشخص») or a PhD does not make a glaucoma fellow «close» to immunology (Dr. Naderi)', () => {
    const naderi = expertisesOf({
      group_expertises: [{ name: 'سایر' }],
      expertises: [
        { expertise_name: 'نامشخص', degree_name: 'نامشخص' },
        { expertise_name: 'گلوکوم', degree_name: 'فلوشیپ' },
      ],
    });
    expect(expertiseRelation(naderi, expertisesOf({ expertises: [exp('ایمنی شناسی پزشکی', 'سایر', 'دکترای تخصصی')] }))).toBeNull();
    expect(expertiseRelation(naderi, expertisesOf({ expertises: [exp('پزشکی اجتماعی', 'سایر')] }))).toBeNull();
    expect(expertiseRelation(own, expertisesOf({ expertises: [exp('چشم پزشکی', 'چشم پزشکی', 'دکترای تخصصی')] }))).toBeNull();
  });

  it('a shared wide group is not «close»: rheumatology ↔ orthopedics (both «استخوان و مفاصل»)', () => {
    const rheum = expertisesOf({ expertises: [exp('روماتولوژی', 'استخوان و مفاصل', 'فوق تخصص')] });
    expect(expertiseRelation(rheum, expertisesOf({ expertises: [exp('ارتوپدی', 'استخوان و مفاصل')] }))).toBeNull();
    // the field's generalist and a subspecialist stay close, both ways
    const cornea = expertisesOf({ expertises: [exp('بیماریهای قرنیه و خارج چشمی', 'چشم پزشکی', 'فلوشیپ')] });
    expect(expertiseRelation(cornea, expertisesOf({ expertises: EYE }))).toBe('close');
    expect(expertiseRelation(expertisesOf({ expertises: EYE }), cornea)).toBe('close');
  });

  it('imaging services are not suggested on a doctor\'s page, but are on a service\'s own page', () => {
    const radiology = [exp('رادیولوژی', 'تصویربرداری')];
    const hits = [hit('ام آر آی بیمارستان کازرون', radiology, [OTHER_MUI], { [OTHER_MUI]: FUTURE }), hit('سی تی اسکن', radiology, [OTHER_MUI], { [OTHER_MUI]: FUTURE })];
    const doctorPage = universityCandidates(hits, ctx, expertisesOf({ expertises: radiology }), 'دکتر-فاطمه-زارعی', NOW, 'فاطمه زارعی');
    expect(doctorPage).toEqual([]);
    const servicePage = universityCandidates(hits, ctx, expertisesOf({ expertises: radiology }), 'دکتر-کلینیک-سونوگرافی-3', NOW, 'کلینیک سونوگرافی');
    expect(servicePage).toHaveLength(2);
  });

  it('same place and expertise: the earliest indexed turn is checked first (only SAMAN_CHECKED are read)', () => {
    const list = universityCandidates(
      [hit('late', EYE, [OTHER_MUI], { [OTHER_MUI]: FUTURE + 5000 }), hit('soon', EYE, [OTHER_MUI], { [OTHER_MUI]: FUTURE })],
      ctx,
      own,
      'self',
      NOW,
    );
    expect(list.map(c => c.hit.title)).toEqual(['soon', 'late']);
  });
});

describe('wiring decisions (profile card, aside, partner sites)', () => {
  it('university doctor: only the university suggestion — no substitute popup, no online-visit banner', () => {
    expect(profileSuggestionMode({ hasLocalConfig: false, university: ctx, partnerKey: null })).toEqual({
      local: false,
      university: true,
      substitutePopup: false,
      onlineVisitBanner: false,
    });
  });
  it('non-university doctor on paziresh24.com keeps the popup and the banner', () => {
    expect(profileSuggestionMode({ hasLocalConfig: false, university: null, partnerKey: null })).toMatchObject({
      university: false,
      substitutePopup: true,
      onlineVisitBanner: true,
    });
  });
  it('on any partner site the online-visit banner is never shown', () => {
    expect(profileSuggestionMode({ hasLocalConfig: false, university: null, partnerKey: 'negahhospital' }).onlineVisitBanner).toBe(false);
  });
  it('a per-profile local config wins over everything', () => {
    expect(profileSuggestionMode({ hasLocalConfig: true, university: ctx, partnerKey: 'mui' })).toEqual({
      local: true,
      university: false,
      substitutePopup: false,
      onlineVisitBanner: false,
    });
  });
  it('the aside online «منتخب مراجعین» list is hidden for a university doctor only', () => {
    expect(showAsideOnlineRecommend(true, [{ id: FEIZ }], null)).toBe(false);
    expect(showAsideOnlineRecommend(true, [{ id: OFFICE }], null)).toBe(true);
    expect(showAsideOnlineRecommend(false, [{ id: OFFICE }], null)).toBe(false);
  });
  it('reads the university center city from profile centers (city_en_slug) and DrProfile centers (city.slug)', () => {
    expect(universityCity([{ id: OFFICE, city_en_slug: 'tehran' }, { id: FEIZ, city: 'اصفهان', city_en_slug: 'isfahan' }], ctx)).toBe('isfahan');
    expect(universityCity([{ id: FEIZ, city: { slug: 'isfahan' } }], ctx)).toBe('isfahan');
    expect(universityCity([{ id: FEIZ }], null)).toBeUndefined();
  });
  it('the map holds medical universities only — no private partner hospitals', () => {
    const keys = new Set(Object.values(UNIVERSITY_OF_CENTER));
    ['apadana', 'negahhospital', 'moheb-kowsar', 'behafarin', 'bahar-hc', 'bahar-clinic', 'tjmedicine'].forEach(key =>
      expect(keys.has(key)).toBe(false),
    );
    ['mui', 'sums', 'hums', 'tums'].forEach(key => expect(keys.has(key)).toBe(true));
  });
  it('a doctor whose name contains «بخش» is still a doctor (no service-word false positive)', () => {
    const list = universityCandidates([hit('الله بخش کریمی', EYE, [FEIZ], { [FEIZ]: FUTURE })], ctx, expertisesOf({ expertises: EYE }), 'self', NOW, 'خودش');
    expect(list).toHaveLength(1);
  });
});

describe('universityEmptyLink', () => {
  it('links the doctor\'s own university center page, never an office', () => {
    const centers = [
      { id: OFFICE, slug: 'office-x', name: 'مطب' },
      { id: FEIZ, slug: 'بیمارستان-فیض', name: 'بیمارستان فیض' },
    ];
    expect(universityEmptyLink(centers, ctx)).toEqual({
      title: 'همهٔ پزشکان بیمارستان فیض',
      href: `/center/${encodeURIComponent('بیمارستان-فیض')}/`,
    });
    expect(universityEmptyLink([{ id: OFFICE, slug: 'office-x' }], ctx)).toBeUndefined();
    expect(universityEmptyLink(centers, null)).toBeUndefined();
  });
});
