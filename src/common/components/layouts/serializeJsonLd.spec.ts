import serializeJsonLd from './serializeJsonLd';

describe('serializeJsonLd', () => {
  it('cannot be made to close the script tag', () => {
    const html = serializeJsonLd({ name: 'x</script><img src=1 onerror=alert(1)>' });
    expect(html).not.toContain('</script>');
    expect(html).not.toContain('<img');
    expect(JSON.parse(html).name).toBe('x</script><img src=1 onerror=alert(1)>');
  });

  it('leaves ordinary structured data byte-identical to JSON.stringify', () => {
    const doc = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [] };
    expect(serializeJsonLd(doc)).toBe(JSON.stringify(doc));
  });

  it('round-trips Persian text unchanged', () => {
    expect(JSON.parse(serializeJsonLd({ name: 'پوست و مو' })).name).toBe('پوست و مو');
  });
});
