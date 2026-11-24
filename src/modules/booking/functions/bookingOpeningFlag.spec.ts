import { GrowthBook } from '@growthbook/growthbook-react';
import { BOOKING_OPENING_COUNTDOWN_FLAG, isBookingOpeningCountdownOn, isOpeningQueueDoctor } from './bookingOpeningFlag';

const gbWith = (feature?: Record<string, unknown>) =>
  new GrowthBook({ features: feature ? { [BOOKING_OPENING_COUNTDOWN_FLAG]: feature as any } : {} });

describe('isBookingOpeningCountdownOn', () => {
  it('value = allowlist of slugs: on only for those doctors (encoded or not)', () => {
    const gb = gbWith({ defaultValue: ['دکتر-الف', 'dr-b'] });
    expect(isBookingOpeningCountdownOn(gb, 'dr-b')).toBe(true);
    expect(isBookingOpeningCountdownOn(gb, encodeURIComponent('دکتر-الف'))).toBe(true);
    expect(isBookingOpeningCountdownOn(gb, 'dr-c')).toBe(false);
  });

  it('value = true (e.g. a rule on the slug attribute): on for the slugs the rule matches', () => {
    const gb = gbWith({ defaultValue: false, rules: [{ condition: { slug: 'dr-b' }, force: true }] });
    expect(isBookingOpeningCountdownOn(gb, 'dr-b')).toBe(true);
    expect(isBookingOpeningCountdownOn(gb, 'dr-c')).toBe(false);
  });

  it('absent, not loaded, empty list or anything else: off', () => {
    expect(isBookingOpeningCountdownOn(gbWith(), 'dr-b')).toBe(false);
    expect(isBookingOpeningCountdownOn(undefined, 'dr-b')).toBe(false);
    expect(isBookingOpeningCountdownOn(gbWith({ defaultValue: [] }), 'dr-b')).toBe(false);
    expect(isBookingOpeningCountdownOn(gbWith({ defaultValue: { slugs: ['dr-b'] } }), 'dr-b')).toBe(false);
    expect(isBookingOpeningCountdownOn(gbWith({ defaultValue: ['dr-b'] }), '')).toBe(false);
  });
});

describe("isOpeningQueueDoctor (the queue service's own list, not GrowthBook)", () => {
  it('on only for listed doctors (encoded or not); no list yet = off', () => {
    expect(isOpeningQueueDoctor(['دکتر-الف', 'dr-b'], 'dr-b')).toBe(true);
    expect(isOpeningQueueDoctor(['دکتر-الف'], encodeURIComponent('دکتر-الف'))).toBe(true);
    expect(isOpeningQueueDoctor(['dr-b'], 'dr-c')).toBe(false);
    expect(isOpeningQueueDoctor(undefined, 'dr-b')).toBe(false);
    expect(isOpeningQueueDoctor(['dr-b'], '')).toBe(false);
  });
});
