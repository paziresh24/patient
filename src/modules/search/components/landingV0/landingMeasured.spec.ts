import { triageShares } from './landingTriage';

import { landingFacts, RowSort, sortCards } from './landingMeasures';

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

  it('shows the site’s own wait label with its report count, never the minutes field that disagrees with it', () => {
    expect(
      landingFacts({
        waiting_time: 'کمتر از نیم ساعت',
        waiting_time_info: { average_waiting_time: '00:01:00', waiting_time: 0.58, waiting_time_count: 12 },
        insurances: ['تامین اجتماعی', 3],
      }),
    ).toEqual({ waitLabel: 'کمتر از نیم ساعت', waitReports: 12, insurances: ['تامین اجتماعی'] });
    expect(landingFacts({ waiting_time: 'هر چیز دیگر' }).waitLabel).toBeUndefined();
  });

  it('sorts the same cards by satisfaction, wait or the earliest turn; a card without the measure keeps its order after', () => {
    const cards = [
      { id: 'a', satisfaction: 90, rates_count: 50, waiting_time: 'کمتر از یک ساعت', waiting_time_info: { waiting_time_count: 20 } },
      { id: 'b', satisfaction: 99, rates_count: 3, freeturns_info: [{ freeturn: '200' }, { freeturn: '10', center_id: '5532' }] },
      {
        id: 'c',
        satisfaction: 95,
        rates_count: 40,
        waiting_time: 'کمتر از نیم ساعت',
        waiting_time_info: { waiting_time_count: 15 },
        freeturns_info: [{ freeturn: '100' }, { freeturn: '50' }],
      },
      { id: 'd' },
    ];
    const ids = (sort: string) => sortCards(cards, sort as RowSort).map(c => String(c.id));
    // b has too few ratings to be ranked by them
    expect(ids('rate')).toEqual(['c', 'a', 'b', 'd']);
    expect(ids('wait')).toEqual(['c', 'a', 'b', 'd']);
    expect(ids('soon')).toEqual(['c', 'b', 'a', 'd']);
  });
});
