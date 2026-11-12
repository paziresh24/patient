import { triageShares } from './landingTriage';

import { RowSort, sortCards } from './landingMeasures';

describe('DR-56 measured facts, our preview link (review 2026-11-11)', () => {
  it('measures the groups from the doctors the symptom search shows, each by their own first group (not group sizes)', () => {
    const doc = (id: string, group: string) => ({ id, url: `/dr/${id}/`, expertises: [{ expertise_groups: [{ name: group }] }] });
    const { total, shares } = triageShares(
      [doc('a', 'مغز و اعصاب'), doc('b', 'مغز و اعصاب'), doc('c', 'جراحی'), doc('d', 'توانبخشی'), { id: 'x', url: '/center/x/' }],
      [{ title: 'مغز و اعصاب', url: '/s/tehran/neurology/', count: 1445 }],
      '/s/tehran/?text=x',
    );
    expect(total).toBe(4);
    expect(shares.map(s => [s.title, s.percent, s.url])).toEqual([
      ['مغز و اعصاب', 50, '/s/tehran/neurology/'],
      ['جراحی', 25, '/s/tehran/?text=x'],
      ['توانبخشی', 25, '/s/tehran/?text=x'],
    ]);
    expect(triageShares([], [], '/').shares).toEqual([]);
    expect(triageShares(undefined, undefined, '/').total).toBe(0);
  });

  it('sorts the same cards by satisfaction, number of ratings or the earliest online visit; a card without it keeps its order after', () => {
    const cards = [
      { id: 'a', satisfaction: 90, rates_count: 50, consult_active_booking: true, consult_freeturn: 300 },
      { id: 'b', satisfaction: 99, rates_count: 3, consult_active_booking: false, consult_freeturn: 10 },
      { id: 'c', satisfaction: 95, rates_count: 40, consult_active_booking: true, consult_freeturn: 100 },
      { id: 'd' },
    ];
    const ids = (sort: RowSort) => sortCards(cards, sort).map(c => String(c.id));
    // b has too few ratings to be ranked by satisfaction, and takes no online visits now
    expect(ids('rate')).toEqual(['c', 'a', 'b', 'd']);
    expect(ids('reviews')).toEqual(['a', 'c', 'b', 'd']);
    expect(ids('online')).toEqual(['c', 'a', 'b', 'd']);
  });
});
