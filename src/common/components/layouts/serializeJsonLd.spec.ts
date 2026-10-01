import serializeJsonLd from './serializeJsonLd';

describe('serializeJsonLd', () => {
  it('cannot be made to close the script tag', () => {
    const html = serializeJsonLd({ name: 'x</script><img src=1 onerror=alert(1)>' });
    expect(html).not.toContain('</script>');
    expect(html).not.toContain('<img');
    expect(JSON.parse(html).name).toBe('x</script><img src=1 onerror=alert(1)>');
  });

  it('cannot be escaped out of in any casing or comment form', () => {
    for (const payload of ['</script>', '</ScRiPt >', '<!--', '<![CDATA[']) {
      expect(serializeJsonLd({ name: payload })).not.toContain('<');
      expect(JSON.parse(serializeJsonLd({ name: payload })).name).toBe(payload);
    }
  });

  it('never throws, because a throw here is a 500 for the whole page', () => {
    expect(serializeJsonLd(undefined)).toBe('null');
    expect(serializeJsonLd(() => 1)).toBe('null');
    expect(serializeJsonLd(Symbol('x'))).toBe('null');
  });

  it('leaves ordinary structured data byte-identical to JSON.stringify', () => {
    const doc = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [] };
    expect(serializeJsonLd(doc)).toBe(JSON.stringify(doc));
  });

  it('leaves a value that already looks escaped byte-identical to JSON.stringify', () => {
    const doc = { name: 'literal \\u003c stays' };
    expect(serializeJsonLd(doc)).toBe(JSON.stringify(doc));
    expect(JSON.parse(serializeJsonLd(doc)).name).toBe('literal \\u003c stays');
  });

  it('escapes < inside object keys too, and the key survives the round trip', () => {
    expect(JSON.parse(serializeJsonLd({ 'a<b': 1 }))).toEqual({ 'a<b': 1 });
  });

  it('round-trips Persian text unchanged', () => {
    expect(JSON.parse(serializeJsonLd({ name: 'پوست و مو' })).name).toBe('پوست و مو');
  });
});
