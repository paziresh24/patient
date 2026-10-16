import { hasOnlineVisitAction, isInPersonView, toInPersonCard, toInPersonResults } from './inPersonView';

/**
 * «نوبت حضوری» filter (Hamidi, 2026-10-16): the card is the real first hit of
 * `/seapi/v1/search/tehran?text=سردرد&turn_type=non-consult` captured that day, trimmed to the fields
 * the card reads for its buttons and its «ویزیت آنلاین: …» price line.
 */
const liveCard = () => ({
  _id: 'doctor_a0830233-d311-4a2c-8871-978afb1eaa06_1',
  slug: 'دکتر-نیلوفر-عبدی-0',
  title: 'نیلوفر عبدی',
  actions: [
    {
      title: 'ویزیت آنلاین',
      outline: false,
      top_title: '<span>پاسخ: <b>کمتر از سه ساعت دیگر</b></span>',
      url: '/factor/v2/دکتر-نیلوفر-عبدی-0/a084e06c-d960-4a4f-b739-9b64eda79e9b',
    },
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

  it('drops the online-visit button and everything the online price line reads', () => {
    const card = toInPersonCard(liveCard());
    expect(card.actions.map(a => a.title)).toEqual(['نوبت‌دهی']);
    expect(card.actions[0].url).toBe('/dr/دکتر-نیلوفر-عبدی-0/');
    expect(card.consult_services).toEqual([]);
    expect((card as { price?: unknown }).price).toBeUndefined();
    expect(hasOnlineVisitAction(card.actions)).toBe(false);
    expect(card.title).toBe('نیلوفر عبدی');
  });

  it('does not touch the input (the list is shared with analytics)', () => {
    const input = liveCard();
    toInPersonCard(input);
    expect(input.actions).toHaveLength(2);
    expect(input.consult_services).toHaveLength(1);
  });

  it('keeps a card whose only button is online visit (never leaves a card without a button)', () => {
    const onlineOnly = { ...liveCard(), actions: [liveCard().actions[0]] };
    expect(toInPersonCard(onlineOnly)).toBe(onlineOnly);
  });

  it('the card as the search API sends it in this view (no online button, online price data kept): no price line', () => {
    // search-service drops the button for turn_type=non-consult but keeps consult_services (profile preview).
    const fromApi = { ...liveCard(), actions: [liveCard().actions[1]] };
    const card = toInPersonCard(fromApi);
    expect(card.actions.map(a => a.title)).toEqual(['نوبت‌دهی']);
    expect(card.consult_services).toEqual([]);
    expect((card as { price?: unknown }).price).toBeUndefined();
    expect(fromApi.consult_services).toHaveLength(1);
  });

  it('cards with nothing online keep their identity; the list too', () => {
    const inPersonOnly = { ...liveCard(), actions: [liveCard().actions[1]], consult_services: [] };
    const centre = { _id: 'center_1', title: 'کلینیک' };
    const list: Array<{ _id: string; actions?: unknown }> = [inPersonOnly, centre];
    expect(toInPersonResults(list)).toBe(list);
    const mixed = [inPersonOnly, liveCard()];
    const out = toInPersonResults(mixed);
    expect(out[0]).toBe(inPersonOnly);
    expect(out[1].actions).toHaveLength(1);
  });
});
