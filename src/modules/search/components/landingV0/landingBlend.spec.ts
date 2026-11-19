import { blendCards, blendScore, onlineNowQualifies, randomRowTitle } from './landingMeasures';

const now = 1_800_000_000;
const card = (id: string, satisfaction: number, rates_count: number, inHours: number | null, online = true) => ({
  id,
  satisfaction,
  rates_count,
  consult_active_booking: online,
  consult_freeturn: inHours === null ? undefined : now + inHours * 3600,
});

describe('DR-56 v0m: the first row, soonest online visit blended with quality (owner 2026-11-17)', () => {
  it('a long record beats a few perfect ratings at the same time', () => {
    const order = blendCards([card('few', 100, 5, 0), card('many', 99, 1416, 0)] as never, now).map(c => c.id);
    expect(order).toEqual(['many', 'few']);
  });

  it('waiting costs two points an hour: free now beats slightly better in three hours, not much better in half an hour', () => {
    expect(blendCards([card('later', 99, 1000, 3), card('now', 96, 1000, 0)] as never, now).map(c => c.id)).toEqual(['now', 'later']);
    expect(blendCards([card('soon', 99, 1000, 0.5), card('now', 96, 1000, 0)] as never, now).map(c => c.id)).toEqual(['soon', 'now']);
  });

  it('a doctor without online visits goes last, and ties keep the search order', () => {
    const order = blendCards(
      [card('office', 100, 900, 0, false), card('a', 98, 500, 0), card('b', 98, 500, 0)] as never,
      now,
    ).map(c => c.id);
    expect(order).toEqual(['a', 'b', 'office']);
  });

  it('a past or missing free time is read as now / as twelve hours', () => {
    expect(blendScore(card('past', 90, 50, -2) as never, now)).toBeCloseTo(90);
    expect(blendScore(card('none', 90, 50, null) as never, now)).toBeCloseTo(90 - 24);
  });
});

describe('DR-56 v0m, tenth round', () => {
  it('the random row reads «درمانگران <specialty> در <city>»', () => {
    expect(randomRowTitle('مغز و اعصاب', 'تهران', false)).toBe('درمانگران مغز و اعصاب در تهران');
    expect(randomRowTitle('مغز و اعصاب', '', false)).toBe('درمانگران مغز و اعصاب');
  });

  it('«online now» keeps only doctors free online within 30 minutes with 50+ ratings and 95%+ satisfaction', () => {
    const ok = card('ok', 96, 60, 0.25);
    expect(onlineNowQualifies(ok as never, now)).toBe(true);
    expect(onlineNowQualifies(card('late', 99, 500, 1) as never, now)).toBe(false);
    expect(onlineNowQualifies(card('few', 99, 20, 0) as never, now)).toBe(false);
    expect(onlineNowQualifies(card('low', 90, 500, 0) as never, now)).toBe(false);
    expect(onlineNowQualifies(card('office', 99, 500, 0, false) as never, now)).toBe(false);
  });
});
