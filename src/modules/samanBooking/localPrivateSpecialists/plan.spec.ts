import { LOCAL_PRIVATE_SPECIALISTS, LocalPrivateSpecialistsConfig, SuggestionPlan } from './config';
import { assemblePlan, interleave, planCandidates, planSlug, tierCounts, weightedPosition } from './plan';

const OWN = 'own';
const plan: SuggestionPlan = {
  preferred: [{ slugs: ['p1', 'p2', 'p3'] }, { slugs: ['g2'], title: 'متخصصان داخلی', badge: 'متخصص داخلی' }],
  localOnline: { includeExpertise: ['پوست'], excludeExpertise: ['دانشجو'], max: 2, title: 'آنلاین', mixIntoPreferred: true },
  nationalOnline: { route: 'ir/dermatology', includeExpertise: ['پوست'], minSatisfaction: 90, minRates: 50, max: 2, title: 'برتر' },
};
const config = {
  city: 'kermanshah',
  cityName: 'کرمانشاه',
  groupSlug: 'dermatology',
  expertiseName: 'پوست',
  includeExpertise: ['متخصص بیماریهای پوست'],
  excludeExpertise: ['دانشجو'],
  privateOfficesOnly: false,
  minSatisfaction: 80,
  minRates: 10,
  order: 'first-turn',
  plan,
} as LocalPrivateSpecialistsConfig & { plan: SuggestionPlan };

const local = [{ id: '1', city_name: 'کرمانشاه', map: { lat: 1, lon: 1 } }];
const elsewhere = [{ id: '2', city_name: 'تهران', map: { lat: 1, lon: 1 } }];
const hit = (slug: string, extra: Record<string, unknown> = {}) => ({
  type: 'doctor',
  title: slug,
  url: `/dr/${slug}/`,
  display_expertise: 'متخصص بیماریهای پوست',
  presence_freeturn: '1792416600',
  satisfaction: 90,
  rates_count: 100,
  centers: local,
  ...extra,
});

describe('planCandidates: a group of the profile doctor\'s own clinic (centerIds)', () => {
  const CLINIC = 'clinic-center';
  const atClinic = (extra: Record<string, unknown> = {}) => ({ centers: [{ id: CLINIC, city_name: 'کرمانشاه', map: { lat: 1, lon: 1 } }], ...extra });
  const clinicPlan: SuggestionPlan = { ...plan, preferred: [{ slugs: [], centerIds: [CLINIC], badge: 'نوبت در همین کلینیک' }, { slugs: ['named'] }] };
  const clinicConfig = { ...config, plan: clinicPlan } as LocalPrivateSpecialistsConfig & { plan: SuggestionPlan };
  const result = planCandidates(
    [
      hit(OWN, atClinic()),
      hit('colleague', atClinic()),
      hit('colleague-resident', atClinic({ display_expertise: 'دانشجوی تخصص بیماریهای پوست' })), // not the specialty
      hit('colleague-weak', atClinic({ satisfaction: 50 })), // below the quality floor
      hit('colleague-phone', atClinic({ is_bulk: true })), // phone-only: never
      hit('named', { centers: elsewhere, satisfaction: 40, rates_count: 1 }), // named: exempt from the floor
      hit('other'),
    ],
    [],
    clinicConfig,
    OWN,
  );

  it('keeps the clinic colleagues (specialty, quality floor, never own or phone-only) as group 0', () => {
    expect(result.preferred.map(planSlug)).toEqual(['colleague', 'named']);
    expect(result.preferred.map(doctor => doctor._group)).toEqual([0, 1]);
  });

  const bookable = (slot: string) => ({ in_person_availability: { booking_available: true, nearest_time_slot: slot } });

  it('clinic colleagues come first, ahead of the named doctors, with the CLINIC\'s own slot', () => {
    const saman = {
      colleague: { ...bookable('2026-10-26T08:00:00+03:30'), centers: [{ id: CLINIC, availability_status: { booking_available: true, nearest_time_slot: '2026-10-24T10:00:00+03:30' } }] },
      named: bookable('2026-10-24T09:00:00+03:30'),
    };
    const list = assemblePlan(result, saman, clinicPlan, config.includeExpertise);
    expect(list.map(planSlug)).toEqual(['colleague', 'named']);
    expect(list[0]._slot).toBe('2026-10-24T10:00:00+03:30');
  });

  it('a colleague bookable only at ANOTHER center is not shown as «this clinic»', () => {
    const saman = {
      // overall flag true (other center), the clinic itself closed — the case that said «همین کلینیک» but opened a closed booking
      colleague: {
        ...bookable('2026-10-26T08:15:00+03:30'),
        centers: [
          { id: CLINIC, availability_status: { booking_available: false, nearest_time_slot: '2026-10-26T08:15:00+03:30' } },
          { id: 'hospital', availability_status: { booking_available: true, nearest_time_slot: '2026-10-28T08:20:00+03:30' } },
        ],
      },
      named: bookable('2026-10-24T09:00:00+03:30'),
    };
    const list = assemblePlan(result, saman, clinicPlan, config.includeExpertise);
    // not in the clinic group: if shown at all it is an ordinary office doctor, with the aggregate slot
    expect(list.filter(doctor => doctor._tier === 'preferred').map(planSlug)).toEqual(['named']);
    expect(list.find(doctor => planSlug(doctor) === 'colleague')?._tier).toBe('office');
  });

  it('the same colleague can still come as an ordinary office doctor (bookable elsewhere), never twice', () => {
    const saman = {
      colleague: {
        ...bookable('2026-10-26T08:15:00+03:30'),
        centers: [{ id: CLINIC, availability_status: { booking_available: false } }, { id: 'hospital', availability_status: { booking_available: true } }],
      },
      named: bookable('2026-10-24T09:00:00+03:30'),
    };
    const withOffices = planCandidates([hit(OWN, atClinic()), hit('colleague', atClinic()), hit('named', { centers: elsewhere })], [], clinicConfig, OWN);
    const list = assemblePlan(withOffices, saman, clinicPlan, config.includeExpertise);
    expect(list.map(planSlug)).toEqual(['named', 'colleague']);
    expect(list.map(doctor => doctor._tier)).toEqual(['preferred', 'office']);
  });
});

describe('weightedPosition', () => {
  it('maps the draw onto the weights: [5,3,2] → 0 for 0-4, 1 for 5-7, 2 for 8-9', () => {
    const picks = Array.from({ length: 10 }, (_, draw) => weightedPosition([5, 3, 2], 5, draw));
    expect(picks).toEqual([0, 0, 0, 0, 0, 1, 1, 1, 2, 2]);
  });

  it('only uses weights that have a doctor, always a valid index', () => {
    expect(Array.from({ length: 10 }, (_, draw) => weightedPosition([5, 3, 2], 2, draw))).toEqual([0, 0, 0, 0, 0, 1, 1, 1, 0, 0]);
    expect(weightedPosition([5, 3, 2], 1, 9)).toBe(0);
    expect(weightedPosition([0, 0], 3, 4)).toBe(0);
    expect(weightedPosition([], 3, 4)).toBe(0);
  });
});

describe('planCandidates', () => {
  const city = [
    hit(OWN),
    hit('p1', { satisfaction: 40, rates_count: 1, centers: elsewhere }), // preferred: no quality/area filter
    hit('p2', { is_bulk: true }), // phone-only: never
    hit('g2', { display_expertise: 'متخصص بیماریهای داخلی' }),
    hit('lo', { consult_active_booking: true }),
    hit('lo-resident', { consult_active_booking: true, display_expertise: 'دانشجوی تخصص بیماریهای پوست' }),
    hit('lo-weak', { consult_active_booking: true, satisfaction: 60 }),
    hit('office'),
    hit('office-no-turn', { presence_freeturn: null }),
  ];
  const national = [
    hit('n1', { consult_active_booking: true, centers: elsewhere, display_expertise: 'دانشجوی تخصص بیماریهای پوست', satisfaction: 99, rates_count: 600 }),
    hit('n-local', { consult_active_booking: true, satisfaction: 99, rates_count: 600 }), // lives in the city: local, not national
    hit('n-weak', { consult_active_booking: true, centers: elsewhere, satisfaction: 85, rates_count: 600 }),
    hit('p3', { consult_active_booking: true, centers: elsewhere, satisfaction: 99, rates_count: 600 }),
  ];
  const result = planCandidates(city, national, config, OWN);

  it('keeps preferred doctors (with their group) whatever their rating, never the own or bulk ones', () => {
    expect(result.preferred.map(planSlug)).toEqual(['p1', 'g2']);
    expect(result.preferred.map(doctor => doctor._group)).toEqual([0, 1]);
  });

  it('local online: online-visit specialists of the city above the quality floor, not residents', () => {
    expect(result.localOnline.map(planSlug)).toEqual(['lo']);
  });

  it('office: the regular in-person list without preferred doctors', () => {
    expect(result.office.map(planSlug)).toEqual(['lo', 'office']);
  });

  it('national online: other cities, the plan floor (residents allowed), never preferred doctors', () => {
    expect(result.nationalOnline.map(planSlug)).toEqual(['n1']);
  });
});

describe('assemblePlan', () => {
  const inPerson = (slot: string, online = false) => ({
    in_person_availability: { booking_available: true, nearest_time_slot: slot },
    online_visit_availability: { booking_available: online },
  });
  const onlineOnly = { in_person_availability: { booking_available: false }, online_visit_availability: { booking_available: true } };
  const closed = { in_person_availability: { booking_available: false }, online_visit_availability: { booking_available: false } };

  const candidates = {
    preferred: [
      { ...hit('late'), _group: 0 },
      { ...hit('early-low', { satisfaction: 70 }), _group: 0 },
      { ...hit('early-online'), _group: 0 },
      { ...hit('online-only'), _group: 0 },
      { ...hit('closed'), _group: 0 },
      { ...hit('internist'), _group: 1 },
    ],
    localOnline: [hit('lo1', { consult_freeturn: 1792500000 }), hit('lo2', { consult_freeturn: 1792400000 })],
    office: [hit('o1'), hit('o2'), hit('o3'), hit('o-closed')],
    nationalOnline: [hit('n1'), hit('n2'), hit('n3')],
  };
  const saman = {
    late: inPerson('2026-10-26T08:00:00+03:30'),
    'early-low': inPerson('2026-10-24T16:00:00+03:30'),
    'early-online': inPerson('2026-10-24T09:00:00+03:30', true),
    'online-only': onlineOnly,
    closed,
    internist: inPerson('2026-10-24T08:00:00+03:30'),
    lo1: onlineOnly,
    lo2: onlineOnly,
    o1: inPerson('2026-10-25T08:00:00+03:30'),
    o2: inPerson('2026-10-25T08:00:00+03:30'),
    o3: inPerson('2026-10-25T08:00:00+03:30'),
    'o-closed': closed,
    n1: onlineOnly,
    n2: closed,
    n3: onlineOnly,
  };

  it('preferred: same-day turns equal, online bonus, then later days, online-only last; local online mixed in', () => {
    const doctors = assemblePlan(candidates, saman, plan);
    expect(doctors.map(planSlug)).toEqual([
      'early-online',
      'early-low',
      'lo2', // local online after every two preferred, earliest online day first
      'late',
      'online-only',
      'lo1',
      'internist', // group 2 after group 1
      'o1',
      'o2',
      'n1', // national online after every two offices
      'o3',
      'n3',
    ]);
    expect(doctors.find(doctor => planSlug(doctor) === 'online-only')).toEqual(expect.objectContaining({ _mode: 'online', _slot: null }));
    expect(doctors[0]).toEqual(expect.objectContaining({ _tier: 'preferred', _mode: 'in-person', _slot: '2026-10-24T09:00:00+03:30' }));
    expect(tierCounts(doctors)).toEqual({ preferred: 5, 'local-online': 2, office: 3, 'national-online': 2 });
  });

  it('without mixing, local online comes right after the preferred doctors', () => {
    const doctors = assemblePlan(candidates, saman, { ...plan, localOnline: { ...plan.localOnline, mixIntoPreferred: false } });
    expect(doctors.slice(0, 8).map(planSlug)).toEqual(['early-online', 'early-low', 'late', 'online-only', 'internist', 'lo2', 'lo1', 'o1']);
  });

  it('nobody preferred bookable: offices with national online in between', () => {
    const doctors = assemblePlan({ ...candidates, preferred: [], localOnline: [] }, saman, plan);
    expect(doctors.map(planSlug)).toEqual(['o1', 'o2', 'n1', 'o3', 'n3']);
  });

  it('no offices either: the national online doctors alone', () => {
    const doctors = assemblePlan({ preferred: [], localOnline: [], office: [], nationalOnline: candidates.nationalOnline }, saman, plan);
    expect(doctors.map(planSlug)).toEqual(['n1', 'n3']);
  });

  it('a doctor already listed (local online, also an office) does not break «two offices, one online»', () => {
    const doctors = assemblePlan(
      { ...candidates, preferred: [], office: [{ ...hit('o-dup'), title: 'lo2' }, hit('o1'), hit('o2'), hit('o3')] },
      { ...saman, 'o-dup': inPerson('2026-10-24T08:00:00+03:30') },
      { ...plan, localOnline: { ...plan.localOnline, mixIntoPreferred: false } },
    );
    expect(doctors.map(planSlug)).toEqual(['lo2', 'lo1', 'o1', 'o2', 'n1', 'o3', 'n3']);
  });

  it('specialtyFirst: first group, own-specialty offices (national mixed in) and online, then the other group', () => {
    const mixed = {
      ...candidates,
      localOnline: [
        hit('lo-own', { consult_freeturn: 1792500000 }),
        hit('lo-other', { consult_freeturn: 1792400000, display_expertise: 'متخصص بیماریهای داخلی' }),
      ],
    };
    const doctors = assemblePlan(
      mixed,
      { ...saman, 'lo-own': onlineOnly, 'lo-other': onlineOnly },
      { ...plan, specialtyFirst: true },
      ['متخصص بیماریهای پوست'],
    );
    expect(doctors.map(planSlug)).toEqual([
      'early-online',
      'early-low',
      'late',
      'online-only', // group 1
      'o1',
      'o2',
      'n1', // offices with national online in between
      'o3',
      'lo-own', // own-specialty local online
      'n3', // remaining national online (same specialty)
      'internist', // group 2
      'lo-other', // other local online
    ]);
  });

  it('offices: Saman’s nearest slot decides, not the search index', () => {
    const doctors = assemblePlan(
      { preferred: [], localOnline: [], office: [hit('later'), hit('sooner')], nationalOnline: [] },
      { later: inPerson('2026-10-24T09:41:00+03:30'), sooner: inPerson('2026-10-24T09:30:00+03:30') },
      plan,
    );
    expect(doctors.map(planSlug)).toEqual(['sooner', 'later']);
  });

  it('one card per doctor (two profiles of one doctor)', () => {
    const doctors = assemblePlan(
      { ...candidates, preferred: [{ ...hit('late'), _group: 0 }], office: [{ ...hit('o1'), title: 'late' }] },
      saman,
      plan,
    );
    expect(doctors.filter(doctor => doctor.title === 'late')).toHaveLength(1);
  });
});

describe('interleave', () => {
  it('puts one extra after every n, at most max, the rest after', () => {
    expect(interleave<number | string>([1, 2, 3, 4, 5], ['a', 'b', 'c'], 2, 2)).toEqual([1, 2, 'a', 3, 4, 'b', 5, 'c']);
    expect(interleave<string>([], ['a'], 2, 2)).toEqual(['a']);
  });
});

describe('real plan configs', () => {
  it('every preferred slug is unique across groups and never the profile itself', () => {
    Object.entries(LOCAL_PRIVATE_SPECIALISTS)
      .filter(([, value]) => value.plan)
      .forEach(([own, value]) => {
        const slugs = value.plan!.preferred.flatMap(group => group.slugs);
        expect(new Set(slugs).size).toBe(slugs.length);
        expect(slugs).not.toContain(own);
      });
  });
});
