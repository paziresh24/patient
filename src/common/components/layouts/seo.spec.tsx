// next/head portals into document.head, which is not reliable under jsdom + RTL without a full Next
// app context; render children inline so the emitted <script> can be read directly.
jest.mock('next/head', () => {
  const React = require('react');
  return { __esModule: true, default: ({ children }: { children: React.ReactNode }) => React.createElement(React.Fragment, null, children) };
});
jest.mock('next/router', () => ({ useRouter: () => ({ asPath: '/s/tehran/' }) }));

import { render } from '@testing-library/react';
import { listingJsonLds } from '@/modules/search/functions/buildListingSeoExperiment';
import Seo from './seo';

/**
 * The consumer view. Every previous guard on DR-51 tested a helper in isolation and stayed green
 * while the page shipped the raw CMS array; this asserts what actually reaches the document.
 */
const scripts = (container: HTMLElement) =>
  Array.from(container.querySelectorAll('script[type="application/ld+json"]'));

const cmsCrumbs = [
  { href: 'https://www.paziresh24.com/', name: 'پذیرش۲۴' },
  { href: 'https://www.paziresh24.com/s/tehran/', name: 'تهران' },
];

describe('Seo + listingJsonLds, as the document sees it', () => {
  it('emits a BreadcrumbList Google can parse, from the raw CMS crumb array', () => {
    const { container } = render(<Seo title="t" jsonlds={listingJsonLds(cmsCrumbs)} />);
    const emitted = scripts(container);
    expect(emitted).toHaveLength(1);
    const doc = JSON.parse(emitted[0].innerHTML);
    expect(doc['@context']).toBe('https://schema.org');
    expect(doc['@type']).toBe('BreadcrumbList');
    expect(doc.itemListElement[0]).toEqual({
      '@type': 'ListItem',
      position: 1,
      name: 'پذیرش۲۴',
      item: 'https://www.paziresh24.com/',
    });
  });

  it('never puts a bare {href,name} crumb in the document', () => {
    const faq = { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: [] };
    const { container } = render(<Seo title="t" jsonlds={listingJsonLds([...cmsCrumbs, faq])} />);
    for (const script of scripts(container)) {
      expect(JSON.parse(script.innerHTML)['@type']).toBeDefined();
      expect(script.innerHTML).not.toContain('"href"');
    }
  });

  it('emits no script at all when there is nothing to say', () => {
    const { container } = render(<Seo title="t" jsonlds={listingJsonLds(undefined)} />);
    expect(scripts(container)).toHaveLength(0);
  });

  it('emits no tag for a nullish entry, rather than the document null', () => {
    const { container } = render(<Seo title="t" jsonlds={[undefined as any, null as any]} />);
    expect(scripts(container)).toHaveLength(0);
  });

  it('emits no tag for a value JSON.stringify throws on, and does not take the page down', () => {
    const circular: any = {}; circular.self = circular;
    const { container } = render(<Seo title="t" jsonlds={[circular]} />);
    expect(scripts(container)).toHaveLength(0);
  });

  it.each([[false], [0], ['']  , [{}], [[]]])('emits no tag for %p, which is not a document', value => {
    const { container } = render(<Seo title="t" jsonlds={[value as any]} />);
    expect(scripts(container)).toHaveLength(0);
  });

  it('still emits the real documents alongside one it had to drop', () => {
    const circular: any = {}; circular.self = circular;
    const { container } = render(<Seo title="t" jsonlds={[circular, ...listingJsonLds(cmsCrumbs)]} />);
    expect(scripts(container)).toHaveLength(1);
    expect(JSON.parse(scripts(container)[0].innerHTML)['@type']).toBe('BreadcrumbList');
  });

  it('a crumb name cannot close the script tag', () => {
    const evil = [cmsCrumbs[0], { href: 'https://www.paziresh24.com/s/x/', name: 'x</script><img src=1 onerror=alert(1)>' }];
    const { container } = render(<Seo title="t" jsonlds={listingJsonLds(evil)} />);
    const html = scripts(container)[0].innerHTML;
    // jsdom stores script innerHTML verbatim rather than re-parsing it, so an <img> would not
    // appear here even without the escaping — the string assertion is what actually guards this.
    expect(html).not.toContain('</script>');
    expect(html).not.toContain('<');
    expect(JSON.parse(html).itemListElement[1].name).toBe('x</script><img src=1 onerror=alert(1)>');
  });
});
