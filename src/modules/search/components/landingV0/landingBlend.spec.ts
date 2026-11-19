import { blendCards, blendScore } from './landingMeasures';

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
