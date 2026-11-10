const { consultLegacyRedirects, consultRetiredRedirects, GROUP_SLUG_BY_ID, TOPIC_TARGET } = require('./consultLegacyRedirects');

describe('consultLegacyRedirects', () => {
  const rules = consultLegacyRedirects();
  const byFrom = Object.fromEntries(rules.map((r) => [r.source, r.destination]));

  it('keeps every rule in the shape the search landing expects', () => {
    rules.forEach((r) => {
      expect(r.source).toMatch(/^\/consult\/[^/]+\/$/);
      expect(r.destination).toMatch(/^\/s\/ir\/[^/]+\/\?turn_type=consult$/);
      expect(typeof r.permanent).toBe('boolean');
    });
  });

  it('has no source twice (the first would silently win)', () => {
    expect(new Set(rules.map((r) => r.source)).size).toBe(rules.length);
  });

  it('sends the old group id to the group slug', () => {
    expect(byFrom['/consult/gexp21/']).toBe('/s/ir/psychology/?turn_type=consult');
    expect(byFrom['/consult/gexp14/']).toBe('/s/ir/dermatology/?turn_type=consult');
    expect(Object.keys(GROUP_SLUG_BY_ID).length).toBeGreaterThan(30);
  });

  it('gives expertise slugs the exp- prefix, also for the capitalised blog links', () => {
    expect(byFrom['/consult/midwifery/']).toBe('/s/ir/exp-midwifery/?turn_type=consult');
    expect(byFrom['/consult/speech-Therapy/']).toBe('/s/ir/exp-speech-therapy/?turn_type=consult');
    expect(byFrom['/consult/Pediatric-orthopedics/']).toBe('/s/ir/exp-pediatric-orthopedics/?turn_type=consult');
  });

  it('keeps retired-topic redirects temporary and one-to-one ones permanent', () => {
    expect(rules.find((r) => r.source === '/consult/thyroid/').permanent).toBe(false);
    expect(rules.find((r) => r.source === '/consult/gexp21/').permanent).toBe(true);
    expect(rules.find((r) => r.source === '/consult/midwifery/').permanent).toBe(true);
  });

  it('url-encodes Persian text-search targets', () => {
    expect(byFrom['/consult/marriage/']).toBe(`/s/ir/${encodeURIComponent('q-ازدواج')}/?turn_type=consult`);
    expect(Object.keys(TOPIC_TARGET).length).toBeGreaterThan(15);
  });

  it('sends the retired /consult/ sections where the old origin did, never to an empty listing', () => {
    const retired = consultRetiredRedirects();
    const r = Object.fromEntries(retired.map((x) => [x.source, x]));
    expect(r['/consult/vip/'].destination).toBe('/');
    expect(r['/consult/vip/:path*/'].destination).toBe('/');
    ['educational', 'medicine', 'testresults'].forEach((s) => {
      expect(r[`/consult/${s}/`].destination).toBe('/s/?turn_type=consult');
    });
    // none of them is shadowed by a specialty rule with the same source
    const specialty = new Set(rules.map((x) => x.source));
    retired.forEach((x) => expect(specialty.has(x.source)).toBe(false));
  });
});
