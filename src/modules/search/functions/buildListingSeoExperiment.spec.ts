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

  it('emits nothing rather than invalid markup when the crumbs are unusable', () => {
    expect(buildListingBreadcrumbJsonLd(undefined)).toBeNull();
    expect(buildListingBreadcrumbJsonLd([])).toBeNull();
    expect(buildListingBreadcrumbJsonLd([{ name: 'بی‌لینک' }])).toBeNull();
    expect(buildListingBreadcrumbJsonLd([{ href: 'https://www.paziresh24.com/' }])).toBeNull();
  });

  it('drops an incomplete MIDDLE crumb but keeps positions contiguous', () => {
    const crumb = buildListingBreadcrumbJsonLd([crumbs[0], { name: 'بدون لینک' }, crumbs[2]]) as any;
    expect(crumb.itemListElement.map((i: any) => i.position)).toEqual([1, 2]);
    expect(crumb.itemListElement[1].name).toBe('پوست و مو');
  });

  it('keeps a trailing crumb that has no href, because Google does not require item on the last one', () => {
    const crumb = buildListingBreadcrumbJsonLd([crumbs[0], crumbs[1], { name: 'پوست و مو' }]) as any;
    expect(crumb.itemListElement).toHaveLength(3);
    expect(crumb.itemListElement[2]).toEqual({ '@type': 'ListItem', position: 3, name: 'پوست و مو' });
    expect('item' in crumb.itemListElement[2]).toBe(false);
  });

  it('emits nothing when only the site root survives', () => {
    expect(buildListingBreadcrumbJsonLd([crumbs[0], { href: 'https://www.paziresh24.com/s/x/' }])).toBeNull();
  });

  // Keying "is this the last one?" off the input array let one piece of trailing junk delete the
  // real last crumb, and the <2 rule then threw the whole trail away.
  it.each([
    ['an empty trailing object', [crumbs[0], { name: 'پوست و مو' }, {}]],
    ['a trailing crumb with no name', [crumbs[0], { name: 'پوست و مو' }, { href: 'https://x/' }]],
    ['a null trailing crumb', [crumbs[0], { name: 'پوست و مو' }, null as any]],
  ])('keeps the real last crumb despite %s', (_label, input) => {
    const crumb = buildListingBreadcrumbJsonLd(input as any) as any;
    expect(crumb).not.toBeNull();
    expect(crumb.itemListElement).toHaveLength(2);
    expect(crumb.itemListElement[1]).toEqual({ '@type': 'ListItem', position: 2, name: 'پوست و مو' });
  });

  it('absolutises a relative href', () => {
    const crumb = buildListingBreadcrumbJsonLd([crumbs[0], { href: '/s/tehran/', name: 'تهران' }]) as any;
    expect(crumb.itemListElement[1].item).toBe('https://www.paziresh24.com/s/tehran/');
  });

  it('refuses anything that is not the CMS crumb array', () => {
    expect(buildListingBreadcrumbJsonLd({ '@type': 'BreadcrumbList' } as any)).toBeNull();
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
