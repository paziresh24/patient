import { LOCAL_PRIVATE_SPECIALISTS } from './config';
import { firstTurnLabel, hasIndexedInPersonTurn, rankLocalSpecialists, smoothedSatisfaction } from './rankLocalSpecialists';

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
