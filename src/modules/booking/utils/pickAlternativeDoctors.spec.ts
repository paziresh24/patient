import { parseTomanText, pickAlternativeDoctors } from './pickAlternativeDoctors';

const hit = (slug: string, price: string, satisfaction: number, rates: number, topTitle = '<span>پاسخ: <b>حدود ۱ ساعت دیگر</b></span>') => ({
  slug,
  price,
  satisfaction,
  rates_count: rates,
  actions: [{ title: 'ویزیت آنلاین', top_title: topTitle, url: `/factor/v2/${slug}/1` }],
});

describe('parseTomanText', () => {
  it('reads search price text in Persian or Latin digits', () => {
    expect(parseTomanText('350,000 تومان')).toBe(350000);
    expect(parseTomanText('۹۸,۰۰۰ تومان')).toBe(98000);
    expect(parseTomanText(undefined)).toBeUndefined();
  });
});

describe('pickAlternativeDoctors', () => {
  const hits = [
    hit('current', '500,000 تومان', 95, 900),
    hit('cheap-good', '300,000 تومان', 96, 800),
    hit('cheap-few-reviews', '200,000 تومان', 100, 3),
    hit('pricey-best', '900,000 تومان', 99, 2000, '<span>پاسخ: <b>آنلاین و آماده مشاوره</b></span>'),
    hit('fast-ok', '450,000 تومان', 90, 300, '<span>پاسخ: <b>آنلاین و آماده مشاوره</b></span>'),
  ];

  it('never suggests the same doctor', () => {
    expect(pickAlternativeDoctors(hits, { mode: 'other', currentSlug: 'current' }).map(d => d.slug)).not.toContain('current');
  });

  it('cheaper: only doctors below the current price, best rated first', () => {
    const slugs = pickAlternativeDoctors(hits, { mode: 'cheaper', currentSlug: 'current' }).map(d => d.slug);
    expect(slugs).toEqual(['cheap-good', 'fast-ok']);
  });

  it('cheaper: uses the current doctor price from the hits, else the given one', () => {
    const slugs = pickAlternativeDoctors(hits.slice(1), { mode: 'cheaper', currentSlug: 'gone', currentPriceToman: 320000 }).map(d => d.slug);
    expect(slugs).toEqual(['cheap-good']);
  });

  it('faster: only doctors answering clearly earlier than the held turn, earliest first', () => {
    const at = (min: number) => 1_800_000_000 + min * 60;
    const timed = [
      { ...hit('current', '500,000 تومان', 95, 900), consult_freeturn: at(240) },
      { ...hit('night', '300,000 تومان', 99, 900), consult_freeturn: at(600) },
      { ...hit('same-time', '300,000 تومان', 99, 900), consult_freeturn: at(230) },
      { ...hit('soon', '300,000 تومان', 90, 300), consult_freeturn: at(10) },
      { ...hit('soon-better', '300,000 تومان', 97, 900), consult_freeturn: at(10) },
      { ...hit('in-an-hour', '300,000 تومان', 99, 900), consult_freeturn: at(60) },
      { ...hit('no-time', '300,000 تومان', 99, 900) },
    ];
    const slugs = pickAlternativeDoctors(timed, { mode: 'faster', currentSlug: 'current', currentTurnAt: at(240) * 1000, limit: 5 }).map(d => d.slug);
    expect(slugs).toEqual(['soon-better', 'soon', 'in-an-hour']);
  });

  it('faster: nothing when the held turn time is unknown', () => {
    expect(pickAlternativeDoctors(hits.slice(1), { mode: 'faster', currentSlug: 'current' })).toEqual([]);
  });

  it('skips doctors with too few reviews to trust', () => {
    expect(pickAlternativeDoctors(hits, { mode: 'cheaper', currentSlug: 'current', limit: 5 }).map(d => d.slug)).not.toContain('cheap-few-reviews');
  });

  it('caps the list', () => {
    expect(pickAlternativeDoctors(hits, { mode: 'other', currentSlug: 'x', limit: 2 })).toHaveLength(2);
  });
});
