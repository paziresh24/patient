import { LOCAL_PRIVATE_SPECIALISTS } from './config';
import {
  firstTurnLabel,
  hasIndexedInPersonTurn,
  rankLocalSpecialists,
  smoothedSatisfaction,
  uniqueByDoctorName,
} from './rankLocalSpecialists';

const config = LOCAL_PRIVATE_SPECIALISTS['دکتر-عبدالمجید-طاهری-0'];
const hit = (title: string, extra: Record<string, unknown> = {}) => ({
  type: 'doctor',
  title,
  url: `/dr/${title}/`,
  display_expertise: 'متخصص رادیولوژی',
  ...extra,
});

describe('rankLocalSpecialists', () => {
  it('drops the own doctor, other specialties and dental radiology', () => {
    const ranked = rankLocalSpecialists(
      [
        hit('دکتر-عبدالمجید-طاهری-0'),
        hit('a'),
        hit('b', { display_expertise: 'متخصص رادیولوژی دهان و فک و صورت' }),
        hit('c', { display_expertise: 'متخصص قلب' }),
        hit('d', { type: 'center' }),
      ],
      config,
      'دکتر-عبدالمجید-طاهری-0',
    );
    expect(ranked.map(item => item.title)).toEqual(['a']);
  });

  it('orders by smoothed satisfaction, unrated last in search order', () => {
    const ranked = rankLocalSpecialists(
      [
        hit('unrated-1'),
        hit('one-review', { satisfaction: 100, rates_count: 1 }),
        hit('many-reviews', { satisfaction: 95, rates_count: 299 }),
        hit('unrated-2'),
        hit('mid', { satisfaction: 90, rates_count: 90 }),
      ],
      config,
    );
    expect(ranked.map(item => item.title)).toEqual(['many-reviews', 'mid', 'one-review', 'unrated-1', 'unrated-2']);
  });

  it('pre-filters to online-booking doctors with an indexed first turn', () => {
    expect(hasIndexedInPersonTurn(hit('a', { presence_freeturn: '1792416600' }))).toBe(true);
    expect(hasIndexedInPersonTurn(hit('b', { presence_freeturn: null }))).toBe(false);
    expect(hasIndexedInPersonTurn(hit('c', { presence_freeturn: '1792416600', is_bulk: true }))).toBe(false);
  });

  it('reads the first-turn label of the booking action as plain text', () => {
    const doctor = hit('a', {
      actions: [
        { title: 'ویزیت آنلاین', top_title: '<span>پاسخ: <b>آنلاین</b></span>' },
        { title: 'نوبت‌دهی', top_title: '<span>اولین نوبت: <b>29 مهر 5 عصر</b></span>' },
      ],
    });
    expect(firstTurnLabel(doctor)).toBe('اولین نوبت: 29 مهر 5 عصر');
    expect(firstTurnLabel(hit('b', { actions: [{ title: 'نوبت‌دهی', top_title: '' }] }))).toBe('');
  });

  it('returns null score without reviews', () => {
    expect(smoothedSatisfaction(90, 0)).toBeNull();
    expect(smoothedSatisfaction(null, 10)).toBeNull();
  });
});

describe('Dr. Asilian rules', () => {
  const asilian = LOCAL_PRIVATE_SPECIALISTS['دکتر-علی-اصیلیان'];
  const derm = (title: string, centers: any[], extra: Record<string, unknown> = {}) => ({
    type: 'doctor',
    title,
    url: `/dr/${title}/`,
    display_expertise: 'متخصص بیماریهای پوست',
    presence_freeturn: '1792500000',
    satisfaction: 90,
    rates_count: 100,
    centers,
    ...extra,
  });
  const at = (lat: number | null, lon: number | null, city = 'اصفهان', type = 1) => ({ center_type: type, map: { lat, lon }, city_name: city });

  it('keeps any center type within 10 km, or in the city when coordinates are missing or wrong', () => {
    const ranked = rankLocalSpecialists(
      [
        derm('office-near', [at(32.63, 51.66)]),
        derm('hospital-near', [at(32.6717, 51.6473, 'اصفهان', 3)]),
        derm('clinic-no-coords', [at(null, null, 'اصفهان', 2)]),
        derm('placeholder-coords', [at(1, 1)]),
        derm('wrong-coords-far', [at(35.7, 51.4)]),
        derm('other-town-no-coords', [at(null, null, 'کاشان')]),
        derm('other-town-far', [at(33.98, 51.43, 'کاشان')]),
        derm('outside-10km', [at(32.49, 51.78, 'اصفهان')]),
      ],
      asilian,
      'دکتر-علی-اصیلیان',
    );
    expect(ranked.map(hit => hit.title)).toEqual([
      'office-near',
      'hospital-near',
      'clinic-no-coords',
      'placeholder-coords',
      'wrong-coords-far',
    ]);
  });

  it('drops residents and doctors below the quality floor (80% from 10 reviews)', () => {
    const ranked = rankLocalSpecialists(
      [
        derm('good', [at(32.63, 51.66)]),
        derm('resident', [at(32.63, 51.66)], { display_expertise: 'دانشجوی تخصص بیماریهای پوست' }),
        derm('resident-with-title', [at(32.63, 51.66)], { display_expertise: 'متخصص بیماریهای پوست, دانشجوی فلوشیپ' }),
        derm('low-satisfaction', [at(32.63, 51.66)], { satisfaction: 72, rates_count: 376 }),
        derm('few-reviews', [at(32.63, 51.66)], { satisfaction: 93, rates_count: 9 }),
        derm('no-reviews', [at(32.63, 51.66)], { satisfaction: null, rates_count: 0 }),
        derm('exactly-floor', [at(32.63, 51.66)], { satisfaction: 80, rates_count: 10 }),
      ],
      asilian,
    );
    expect(ranked.map(hit => hit.title).sort()).toEqual(['exactly-floor', 'good']);
  });

  it('orders by the earliest free turn, then satisfaction', () => {
    const ranked = rankLocalSpecialists(
      [
        derm('later', [at(32.63, 51.66)], { presence_freeturn: '1792600000', satisfaction: 99 }),
        derm('soon-ok', [at(32.63, 51.66)], { satisfaction: 82 }),
        derm('soon-best', [at(32.63, 51.66)], { satisfaction: 97 }),
      ],
      asilian,
    );
    expect(ranked.map(hit => hit.title)).toEqual(['soon-best', 'soon-ok', 'later']);
  });

  it('never applies these rules to Dr. Taheri', () => {
    expect(config.near).toBeUndefined();
    expect(config.minSatisfaction).toBeUndefined();
    expect(config.order).toBeUndefined();
    const ranked = rankLocalSpecialists([hit('no-centers', { satisfaction: 50, rates_count: 1 })], config);
    expect(ranked.map(item => item.title)).toEqual(['no-centers']);
  });
});

describe('Dr. Norouzi rules (Malayer)', () => {
  const norouzi = LOCAL_PRIVATE_SPECIALISTS['دکتر-سعید-نوروزی-0'];
  const ortho = (title: string, center: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({
    type: 'doctor',
    title,
    url: `/dr/${title}/`,
    display_expertise: 'متخصص ارتوپدی',
    presence_freeturn: '1792500000',
    satisfaction: 90,
    rates_count: 100,
    centers: [{ center_type: 1, city_name: 'ملایر', map: { lat: null, lon: null }, ...center }],
    ...extra,
  });

  it('keeps Malayer orthopedists only — not the rest of Hamadan province, not rheumatologists', () => {
    const ranked = rankLocalSpecialists(
      [
        ortho('malayer-office', {}),
        ortho('fakhrieh-clinic', { center_type: 3, map: { lat: 34.299262, lon: 48.826077 } }),
        ortho('hamadan-city', { city_name: 'همدان', map: { lat: 34.7983, lon: 48.5146 } }),
        ortho('nahavand-no-coords', { city_name: 'نهاوند' }),
        ortho('rheumatologist', {}, { display_expertise: 'فوق تخصص روماتولوژی, متخصص بیماریهای داخلی' }),
        ortho('low-rated', {}, { satisfaction: 52, rates_count: 4 }),
      ],
      norouzi,
      'دکتر-سعید-نوروزی-0',
    );
    expect(ranked.map(hit => hit.title)).toEqual(['malayer-office', 'fakhrieh-clinic']);
  });
});

describe('uniqueByDoctorName', () => {
  it('keeps the first profile of a doctor listed twice (office + clinic)', () => {
    const doctors = [
      { title: 'نادر ترکاشوند', url: '/dr/دکتر-نادر-ترکاشوند-1/' },
      { title: 'امیر وفائی', url: '/dr/دکتر-امیر-وفائی/' },
      { title: 'دکتر  نادر   ترکاشوند', url: '/dr/دکتر-نادر-ترکاشوند/' },
    ];
    expect(uniqueByDoctorName(doctors).map(doctor => doctor.url)).toEqual(['/dr/دکتر-نادر-ترکاشوند-1/', '/dr/دکتر-امیر-وفائی/']);
  });

  it('never drops entries without a name', () => {
    expect(uniqueByDoctorName([{ url: 'a' }, { url: 'b' }])).toHaveLength(2);
  });
});
