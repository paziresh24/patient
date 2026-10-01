import fs from 'fs';
import path from 'path';
import buildListingSeoExperiment, {
  buildListingBreadcrumbJsonLd,
  earliestSlot,
  listingJsonLds,
  listingPath,
} from './buildListingSeoExperiment';

const crumbs = [
  { href: 'https://www.paziresh24.com/', name: 'پذیرش۲۴' },
  { href: 'https://www.paziresh24.com/s/isfahan/', name: 'اصفهان' },
  { href: 'https://www.paziresh24.com/s/isfahan/dermatology/', name: 'پوست و مو' },
];
const result = [
  { type: 'doctor', title: 'مارال یزدان پناه', prefix: 'دکتر', url: '/dr/دکتر-مارال-یزدان-پناه-0/', rates_count: 1037,
    actions: [{ title: 'نوبت‌دهی', top_title: '<span>اولین نوبت: <b>29 شهریور 8 صبح</b></span>' }] },
  { type: 'doctor', title: 'مینو جلوان', prefix: 'دکتر', url: '/dr/دکتر-مینو-جلوان/', rates_count: 99,
    actions: [{ title: 'نوبت‌دهی', top_title: '<span>اولین نوبت: <b>فردا 4 عصر</b></span>' }] },
  { type: 'doctor', title: 'یاسر عسکری', prefix: 'دکتر', url: '/dr/x/', rates_count: 2064,
    actions: [{ title: 'ویزیت آنلاین', top_title: '<span>پاسخ: <b>آنلاین و آماده مشاوره</b></span>' }] },
];
const routes = ['/s/isfahan/dermatology/'];

describe('buildListingSeoExperiment', () => {
  it('does nothing for routes outside the experiment list', () => {
    expect(buildListingSeoExperiment({ asPath: '/s/tabriz/dermatology/', routes, crumbs, total: 167, result })).toBeNull();
  });

  it('keeps the CMS template on filtered, paginated or text views of a treated route', () => {
    expect(buildListingSeoExperiment({ asPath: '/s/isfahan/dermatology/?page=2', routes, crumbs, total: 167, result })).toBeNull();
  });

  it('builds a title and description from the live result', () => {
    const seo = buildListingSeoExperiment({ asPath: '/s/isfahan/dermatology', routes, crumbs, total: 167, result })!;
    expect(seo.title).toBe('بهترین دکتر پوست و مو اصفهان، نوبت اینترنتی از فردا');
    expect(seo.description).toContain('۱۶۷ پزشک پوست و مو در اصفهان');
    expect(seo.description).toContain('اولین نوبت خالی: فردا 4 عصر');
    expect(seo.description).toContain('نظر بیماران');
  });

  it('does not promise today/tomorrow when the earliest slot is later', () => {
    const later = [result[0]];
    const seo = buildListingSeoExperiment({ asPath: '/s/isfahan/dermatology/', routes, crumbs, total: 167, result: later })!;
    expect(seo.title).toBe('بهترین دکتر پوست و مو اصفهان، نوبت اینترنتی');
  });

  it('emits a valid BreadcrumbList and an ItemList of doctors', () => {
    const jsonlds = buildListingSeoExperiment({ asPath: '/s/isfahan/dermatology/', routes, crumbs, total: 167, result })!
      .jsonlds as any[];
    const breadcrumb = jsonlds.find(item => item['@type'] === 'BreadcrumbList');
    const list = jsonlds.find(item => item['@type'] === 'ItemList');
    expect(breadcrumb['@type']).toBe('BreadcrumbList');
    expect(breadcrumb.itemListElement).toHaveLength(3);
    expect(list['@type']).toBe('ItemList');
    expect(list.itemListElement[0]).toMatchObject({ position: 1, name: 'دکتر مارال یزدان پناه' });
    expect(list.itemListElement[0].url.startsWith('https://www.paziresh24.com/dr/')).toBe(true);
  });

  it('gives up rather than guess when the city or specialty is unknown', () => {
    expect(buildListingSeoExperiment({ asPath: '/s/isfahan/dermatology/', routes, crumbs: crumbs.slice(0, 1), total: 167, result })).toBeNull();
  });
});

describe('earliestSlot', () => {
  it('prefers today, then tomorrow, then the first date', () => {
    expect(earliestSlot(result)).toBe('فردا 4 عصر');
    expect(earliestSlot([result[0]])).toBe('29 شهریور 8 صبح');
    expect(earliestSlot([])).toBeNull();
  });
});

describe('listingPath', () => {
  it('drops the query and normalises the trailing slash', () => {
    expect(listingPath('/s/isfahan/dermatology?x=1')).toBe('/s/isfahan/dermatology/');
  });
});

describe('buildListingBreadcrumbJsonLd', () => {
  it('turns the CMS {href,name} array into a BreadcrumbList Google can read', () => {
    const crumb = buildListingBreadcrumbJsonLd(crumbs) as any;
    expect(crumb['@context']).toBe('https://schema.org');
    expect(crumb['@type']).toBe('BreadcrumbList');
    expect(crumb.itemListElement).toHaveLength(3);
    expect(crumb.itemListElement[0]).toEqual({
      '@type': 'ListItem',
      position: 1,
      name: 'پذیرش۲۴',
      item: 'https://www.paziresh24.com/',
    });
    expect(crumb.itemListElement[2].position).toBe(3);
  });

  it('keeps a trailing crumb with no href, because Google does not require item on the last one', () => {
    const crumb = buildListingBreadcrumbJsonLd([crumbs[0], crumbs[1], { name: 'پوست و مو' }]) as any;
    expect(crumb.itemListElement).toHaveLength(3);
    expect(crumb.itemListElement[2]).toEqual({ '@type': 'ListItem', position: 3, name: 'پوست و مو' });
    expect('item' in crumb.itemListElement[2]).toBe(false);
  });

  // Dropping a crumb renumbers the ones after it, which publishes a hierarchy that does not exist.
  // Every one of these must yield no breadcrumb rather than a plausible-looking wrong one.
  it.each([
    ['a middle crumb with no href', [crumbs[0], { name: 'اصفهان' }, crumbs[2]]],
    ['a middle crumb with no name', [crumbs[0], { href: 'https://www.paziresh24.com/s/isfahan/' }, crumbs[2]]],
    ['a first crumb with no href', [{ name: 'پذیرش۲۴' }, crumbs[1]]],
    ['a whitespace-only name', [crumbs[0], { href: 'https://x.test/', name: '   ' }]],
    ['a non-string name', [crumbs[0], { href: 'https://x.test/', name: { deep: 1 } as any }]],
    ['an empty trailing object', [crumbs[0], { name: 'پوست و مو' }, {}]],
    ['a null crumb', [crumbs[0], null as any, crumbs[2]]],
  ])('emits nothing rather than a falsified trail: %s', (_label, input) => {
    expect(buildListingBreadcrumbJsonLd(input as any)).toBeNull();
  });

  // Without this, an implementation that returned null for everything would pass the block above.
  it('still builds the shortest valid trail', () => {
    const crumb = buildListingBreadcrumbJsonLd([crumbs[0], crumbs[1]]) as any;
    expect(crumb.itemListElement).toHaveLength(2);
    expect(crumb.itemListElement[1].item).toBe('https://www.paziresh24.com/s/isfahan/');
  });

  it('trims an href before judging it, and emits the trimmed value', () => {
    const crumb = buildListingBreadcrumbJsonLd([
      { href: '  https://www.paziresh24.com/  ', name: 'پذیرش۲۴' },
      crumbs[1],
    ]) as any;
    expect(crumb.itemListElement[0].item).toBe('https://www.paziresh24.com/');
  });

  it('validates hrefs instead of rewriting them, so a hostile value cannot be laundered', () => {
    for (const href of ['javascript:alert(1)', 'data:text/html,<script>', '//evil.test/x', '../relative/']) {
      expect(buildListingBreadcrumbJsonLd([{ href, name: 'ریشه' }, crumbs[1]])).toBeNull();
    }
  });

  it('refuses anything that is not the CMS crumb array', () => {
    expect(buildListingBreadcrumbJsonLd(undefined)).toBeNull();
    expect(buildListingBreadcrumbJsonLd([])).toBeNull();
    expect(buildListingBreadcrumbJsonLd({ '@type': 'BreadcrumbList' } as any)).toBeNull();
  });

  it('emits nothing when only the site root is left', () => {
    expect(buildListingBreadcrumbJsonLd([crumbs[0]])).toBeNull();
  });
});

describe('listingJsonLds — what the page actually ships', () => {
  it('converts the CMS crumb array', () => {
    const [doc] = listingJsonLds(crumbs) as any[];
    expect(doc['@type']).toBe('BreadcrumbList');
    expect(doc.itemListElement).toHaveLength(3);
  });

  it('never lets the bare {href,name} array reach the page', () => {
    for (const docs of [listingJsonLds(crumbs), listingJsonLds([{ name: 'تنها' }])]) {
      for (const doc of docs as any[]) {
        expect(doc['@type']).toBeDefined();
        expect(doc['@context']).toBeDefined();
      }
    }
  });

  it('passes real structured data through', () => {
    const faq = [{ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: [] }];
    expect(listingJsonLds(faq)).toEqual(faq);
  });

  // Splitting on `@type` let a crumb carrying one be waved through as a document and emitted raw,
  // and renumbered the trail around it. The split is on `@context`.
  it('treats a crumb that happens to carry @type as a crumb, not as a document', () => {
    const docs = listingJsonLds([
      { href: 'https://www.paziresh24.com/', name: 'پذیرش۲۴', '@type': 'x' },
      crumbs[1],
      crumbs[2],
    ]) as any[];
    expect(docs).toHaveLength(1);
    expect(docs[0]['@type']).toBe('BreadcrumbList');
    expect(docs[0].itemListElement).toHaveLength(3);
    expect(JSON.stringify(docs)).not.toContain('"href"');
  });

  // `some()` here shipped the raw {href,name} blob whenever one real document sat beside the crumbs
  // — the exact defect this whole change exists to remove.
  it('converts the crumbs AND keeps the document when the array is mixed', () => {
    const faq = { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: [] };
    const docs = listingJsonLds([...crumbs, faq]) as any[];
    expect(docs).toHaveLength(2);
    expect(docs[0]['@type']).toBe('BreadcrumbList');
    expect(docs[1]).toBe(faq);
    expect(JSON.stringify(docs)).not.toContain('"href"');
  });

  // Two earlier versions split on the ABSENCE of a key (@type, then @context). Each time, the CMS
  // only had to stamp that key onto its crumbs for the raw blob to ship as a document.
  it.each([
    ['@type', { href: 'https://www.paziresh24.com/', name: 'پذیرش۲۴', '@type': 'x' }],
    ['@context', { href: 'https://www.paziresh24.com/', name: 'پذیرش۲۴', '@context': 'https://schema.org' }],
    ['both', { href: 'https://www.paziresh24.com/', name: 'پذیرش۲۴', '@type': 'x', '@context': 'https://schema.org' }],
  ])('treats a crumb stamped with %s as a crumb, not as a document', (_label, first) => {
    const docs = listingJsonLds([first, crumbs[1], crumbs[2]]) as any[];
    expect(docs).toHaveLength(1);
    expect(docs[0]['@type']).toBe('BreadcrumbList');
    expect(docs[0].itemListElement).toHaveLength(3);
    expect(JSON.stringify(docs)).not.toContain('"href"');
  });

  // A document is not required to carry @context when it is embedded; dropping it lost content.
  it.each([
    ['a document with no @context', { '@type': 'FAQPage', mainEntity: [] }],
    ['a @graph wrapper', { '@graph': [{ '@type': 'FAQPage' }] }],
  ])('keeps %s, and still builds the breadcrumb beside it', (_label, doc) => {
    const docs = listingJsonLds([...crumbs, doc]) as any[];
    expect(docs).toHaveLength(2);
    expect(docs[0]['@type']).toBe('BreadcrumbList');
    expect(docs[1]).toEqual(doc);
  });

  it('keeps a document even when the crumbs beside it are unusable', () => {
    const doc = { '@type': 'FAQPage', mainEntity: [] };
    expect(listingJsonLds([{ name: 'تنها' }, doc])).toEqual([doc]);
  });

  it('never returns the caller its own array', () => {
    const input = [{ '@type': 'FAQPage' }];
    expect(listingJsonLds(input)).not.toBe(input);
  });

  it('emits nothing instead of a script tag holding undefined', () => {
    expect(listingJsonLds(undefined)).toEqual([]);
    expect(listingJsonLds([])).toEqual([]);
    expect(listingJsonLds([{ name: 'تنها یک پله' }])).toEqual([]);
  });
});

describe('the listing page wiring', () => {
  // The defect DR-51 fixes lives in the page, not in the helper: five open branches still carry
  // `jsonlds={[seoInfo?.jsonld]}`, and whichever lands last would silently ship the raw array again
  // with every unit test green. The real guard is seo.spec.tsx, which asserts the rendered output;
  // this one is the cheap backstop that names the line. Read inside the test so a renamed page
  // fails here by name instead of killing the whole file at collection.
  const readPage = () => fs.readFileSync(path.join(__dirname, '../../../pages/s/[[...params]].tsx'), 'utf8');

  it('routes every jsonlds prop through listingJsonLds', () => {
    const page = readPage();
    const props = page.match(/jsonlds=\{[^}]*\}/g) ?? [];
    expect(props.length).toBeGreaterThan(0);
    for (const prop of props) {
      expect(prop).toMatch(/jsonlds=\{(listingJsonLds\(|experimentSeo\.jsonlds)/);
      expect(prop).not.toContain('seoInfo?.jsonld]');
    }
  });
});
