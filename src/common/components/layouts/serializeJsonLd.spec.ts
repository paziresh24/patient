import serializeJsonLd from './serializeJsonLd';

describe('serializeJsonLd', () => {
  it('cannot be made to close the script tag', () => {
    const html = serializeJsonLd({ name: 'x</script><img src=1 onerror=alert(1)>' }) as string;
    expect(html).not.toContain('</script>');
    expect(html).not.toContain('<');
    expect(JSON.parse(html).name).toBe('x</script><img src=1 onerror=alert(1)>');
  });

  it('cannot be escaped out of in any casing or comment form', () => {
    for (const payload of ['</script>', '</ScRiPt >', '<!--', '<![CDATA[']) {
      const html = serializeJsonLd({ name: payload }) as string;
      expect(html).not.toContain('<');
      expect(JSON.parse(html).name).toBe(payload);
    }
  });

  // A throw here is a Next SSR 500 for the whole page, so every one of these must return null
  // rather than escape — and null, not the string 'null', so <Seo> can drop the tag entirely.
  it.each([
    ['a circular structure', () => { const o: any = {}; o.self = o; return o; }],
    ['a BigInt', () => ({ n: BigInt(1) })],
    ['a toJSON that throws', () => ({ toJSON() { throw new Error('no'); } })],
    ['a getter that throws', () => ({ get boom() { throw new Error('no'); } })],
    ['a toJSON returning a circular value', () => ({ toJSON() { const o: any = {}; o.self = o; return o; } })],
  ])('returns null instead of throwing on %s', (_label, make) => {
    expect(serializeJsonLd((make as () => unknown)())).toBeNull();
  });

  it.each([
    ['undefined', undefined], ['null', null], ['a function', () => 1], ['a symbol', Symbol('x')],
    ['false', false], ['zero', 0], ['an empty string', ''],
    ['an empty object', {}], ['an empty array', []],
  ])('declines %s rather than emitting a document that is not one', (_label, value) => {
    expect(serializeJsonLd(value)).toBeNull();
  });

  // A toJSON can turn an object into something that is not a document at all.
  it.each([
    ['toJSON returning null', { toJSON() { return null; } }],
    ['toJSON returning a number', { toJSON() { return 5; } }],
    ['toJSON returning a string', { toJSON() { return 'hi'; } }],
    ['a Date', new Date('2026-10-01T00:00:00.000Z')],
    ['a boxed boolean', new Boolean(false)],
  ])('declines %s, which serialises to something that is not a document', (_label, value) => {
    expect(serializeJsonLd(value)).toBeNull();
  });

  it('leaves ordinary structured data byte-identical to JSON.stringify', () => {
    const doc = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ position: 1 }] };
    expect(serializeJsonLd(doc)).toBe(JSON.stringify(doc));
  });

  it('leaves a value that already looks escaped byte-identical to JSON.stringify', () => {
    const doc = { name: 'literal \\u003c stays' };
    expect(serializeJsonLd(doc)).toBe(JSON.stringify(doc));
  });

  it('escapes < inside object keys too, and the key survives the round trip', () => {
    expect(JSON.parse(serializeJsonLd({ 'a<b': 1 }) as string)).toEqual({ 'a<b': 1 });
  });

  it('round-trips Persian text unchanged', () => {
    expect(JSON.parse(serializeJsonLd({ name: 'پوست و مو' }) as string).name).toBe('پوست و مو');
  });
});
