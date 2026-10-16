import { isInPersonView, toInPersonCard, toInPersonResults } from './inPersonView';

/**
 * «نوبت حضوری» filter (Hamidi, 2026-10-16). The card is the real first hit of
 * `/seapi/v1/search/tehran?text=سردرد&turn_type=non-consult` as search-service sends it in this view
 * since 2026-10-16 (search-service !49): no online-visit button, `consult_services` kept.
 */
const apiCard = () => ({
  _id: 'doctor_a0830233-d311-4a2c-8871-978afb1eaa06_1',
  slug: 'دکتر-نیلوفر-عبدی-0',
  title: 'نیلوفر عبدی',
  actions: [
    {
      title: 'نوبت‌دهی',
      outline: false,
      top_title: '<span>اولین نوبت: <b>27 مهر 4 عصر</b></span>',
      url: '/dr/دکتر-نیلوفر-عبدی-0/',
    },
  ],
  consult_services: [{ free_price: 2800000, id: 'a084e06c-d960-4a4f-b739-9b64eda79e9b' }],
});

describe('in-person view', () => {
  it('only turn_type=non-consult is the in-person view', () => {
    expect(isInPersonView('non-consult')).toBe(true);
    expect(isInPersonView('consult')).toBe(false);
    expect(isInPersonView(undefined)).toBe(false);
    expect(isInPersonView(['non-consult'])).toBe(false);
  });

  it('clears what the online price line reads; buttons are left as the API sent them', () => {
    const input = apiCard();
    const card = toInPersonCard(input);
    expect(card.consult_services).toEqual([]);
    expect((card as { price?: unknown }).price).toBeUndefined();
    expect(card.actions).toBe(input.actions);
  });

  it('does not touch the input (the cached response feeds the profile preview)', () => {
    const input = apiCard();
    toInPersonCard(input);
    expect(input.consult_services).toHaveLength(1);
  });

  it('cards with nothing online keep their identity; the list too', () => {
    const inPersonOnly = { ...apiCard(), consult_services: [] };
    const centre = { _id: 'center_1', title: 'کلینیک' };
    const list: Array<{ _id: string }> = [inPersonOnly, centre];
    expect(toInPersonResults(list)).toBe(list);
    const out = toInPersonResults([inPersonOnly, apiCard()]);
    expect(out[0]).toBe(inPersonOnly);
    expect(out[1].consult_services).toEqual([]);
  });
});
