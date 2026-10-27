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
  {
    type: 'doctor',
    title: 'مارال یزدان پناه',
    prefix: 'دکتر',
    url: '/dr/دکتر-مارال-یزدان-پناه-0/',
    rates_count: 1037,
    star: 4.75,
    display_expertise: 'متخصص پوست و مو',
    image: 'https://pic.paziresh24.com/api/image/1',
    actions: [{ title: 'نوبت‌دهی', top_title: '<span>اولین نوبت: <b>29 شهریور 8 صبح</b></span>' }],
  },
  {
    type: 'doctor',
    title: 'مینو جلوان',
    prefix: 'دکتر',
    url: '/dr/دکتر-مینو-جلوان/',
    rates_count: 99,
    star: 4.6,
    display_expertise: 'متخصص پوست و مو',
    actions: [{ title: 'نوبت‌دهی', top_title: '<span>اولین نوبت: <b>فردا 4 عصر</b></span>' }],
  },
  {
    type: 'doctor',
    title: 'یاسر عسکری',
    prefix: 'دکتر',
    url: '/dr/x/',
    rates_count: 2064,
    star: 4.9,
    display_expertise: 'متخصص پوست و مو',
    actions: [{ title: 'ویزیت آنلاین', top_title: '<span>پاسخ: <b>آنلاین و آماده مشاوره</b></span>' }],
  },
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

  it('carries each doctor as a Physician with the rating the card already shows', () => {
    const [, list] = buildListingSeoExperiment({ asPath: '/s/isfahan/dermatology/', routes, crumbs, total: 167, result })!.jsonlds as any[];
    const first = list.itemListElement[0];
    expect(first.item).toMatchObject({
      '@type': 'Physician',
      'name': 'دکتر مارال یزدان پناه',
      'image': 'https://pic.paziresh24.com/api/image/1',
      'aggregateRating': { '@type': 'AggregateRating', 'ratingValue': 4.8, 'ratingCount': 1037, 'bestRating': 5, 'worstRating': 0 },
    });
    expect(first.item.url).toBe(first.url);
    // display_expertise is a free-text title («دانشجوی تخصص …», sometimes repeated), not a schema.org specialty.
    expect('medicalSpecialty' in first.item).toBe(false);
  });

  it('publishes the number the card prints (4.55 and 4.85 render as 4.6 and 4.9 on live cards)', () => {
    const cards = [
      { ...result[0], star: 4.55 },
      { ...result[0], star: 4.85 },
    ];
    const [, list] = buildListingSeoExperiment({ asPath: '/s/isfahan/dermatology/', routes, crumbs, total: 167, result: cards })!
      .jsonlds as any[];
    expect(list.itemListElement.map((e: any) => e.item.aggregateRating.ratingValue)).toEqual([4.6, 4.9]);
  });

  it.each([
    ['a NaN star', { star: NaN }],
    ['a star above 5', { star: 7 }],
    ['a string count', { rates_count: '2074' }],
    ['a NaN count', { rates_count: NaN }],
  ])('omits aggregateRating for %s instead of publishing an invalid one', (_, patch) => {
    const cards = [{ ...result[0], ...patch } as any];
    const [, list] = buildListingSeoExperiment({ asPath: '/s/isfahan/dermatology/', routes, crumbs, total: 167, result: cards })!
      .jsonlds as any[];
    expect(list.itemListElement[0].item.aggregateRating).toBeUndefined();
  });

  it('omits aggregateRating for a doctor with no reviews rather than inventing one', () => {
    const unrated = [{ ...result[0], rates_count: 0, star: 0 }];
    const [, list] = buildListingSeoExperiment({ asPath: '/s/isfahan/dermatology/', routes, crumbs, total: 167, result: unrated })!
      .jsonlds as any[];
    expect(list.itemListElement[0].item.aggregateRating).toBeUndefined();
    expect(list.itemListElement[0].item['@type']).toBe('Physician');
  });

  it('leaves out fields the card did not send', () => {
    const [, list] = buildListingSeoExperiment({ asPath: '/s/isfahan/dermatology/', routes, crumbs, total: 167, result })!.jsonlds as any[];
    expect('image' in list.itemListElement[1].item).toBe(false);
  });

  it('gives up rather than guess when the city or specialty is unknown', () => {
    expect(
      buildListingSeoExperiment({ asPath: '/s/isfahan/dermatology/', routes, crumbs: crumbs.slice(0, 1), total: 167, result }),
    ).toBeNull();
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

  // Every rule in absoluteHttpHref gets its own case: the hunk shipped once with no coverage at all,
  // and the one defect in it was an ordering bug no existing test could see.
  it.each([
    ['LRM at both ends', '‎https://www.paziresh24.com/‎'],
    ['ALM at the start', '؜https://www.paziresh24.com/'],
    ['an isolate at the end', 'https://www.paziresh24.com/⁦'],
    ['a mark before trailing whitespace', 'https://www.paziresh24.com/‎ '],
    ['whitespace before a leading mark', ' ‎https://www.paziresh24.com/'],
  ])('cleans %s off an href and keeps the URL', (_label, href) => {
    const crumb = buildListingBreadcrumbJsonLd([{ href, name: 'پذیرش۲۴' }, crumbs[1]]) as any;
    expect(crumb).not.toBeNull();
    expect(crumb.itemListElement[0].item).toBe('https://www.paziresh24.com/');
  });

  it.each([
    ['an LRM', 'https://www.paziresh24.com/a‎b/'],
    ['an ALM', 'https://www.paziresh24.com/a؜b/'],
    ['an isolate', 'https://www.paziresh24.com/a⁦b/'],
  ])('refuses %s inside the URL, which would change the path rather than clean it', (_label, href) => {
    expect(buildListingBreadcrumbJsonLd([{ href, name: 'ریشه' }, crumbs[1]])).toBeNull();
  });

  it('strips bidi marks a Persian CMS leaves on an href', () => {
    const crumb = buildListingBreadcrumbJsonLd([
      { href: '‎https://www.paziresh24.com/‎', name: 'پذیرش۲۴' },
      crumbs[1],
    ]) as any;
    expect(crumb.itemListElement[0].item).toBe('https://www.paziresh24.com/');
  });

  it('refuses an href with whitespace inside it, which would not match the rendered link', () => {
    expect(buildListingBreadcrumbJsonLd([{ href: 'https://x.test/a b/', name: 'ریشه' }, crumbs[1]])).toBeNull();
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
  const org = { '@context': 'https://schema.org', '@type': 'Organization', name: 'پذیرش۲۴' };
  const site = { '@context': 'https://schema.org', '@type': 'WebSite', name: 'Paziresh24' };
  const minimal = [{ '@type': 'Organization', name: 'پذیرش۲۴' }, { '@type': 'WebPage', name: 'دکتر پوست اصفهان' }];

  it('prepends a BreadcrumbList and keeps what the page ships today', () => {
    const docs = listingJsonLds(crumbs) as any[];
    expect(docs).toHaveLength(2);
    expect(docs[0]['@type']).toBe('BreadcrumbList');
    expect(docs[0].itemListElement).toHaveLength(3);
    expect(docs[1]).toBe(crumbs);
  });

  // Five earlier versions each misfiled a document. The contract now is that a value it does not
  // recognise is emitted exactly as today, as ONE element, and nothing is added.
  it.each([
    ['a homogeneous document array', minimal],
    ['documents carrying @context', [org, site]],
    ['a document last', [...crumbs, org]],
    ['a document first', [org, ...crumbs]],
    ['a single document', [org]],
    ['a document with no @context', [{ '@type': 'FAQPage', mainEntity: [] }]],
    ['a @graph wrapper', [{ '@graph': [{ '@type': 'FAQPage' }] }]],
    ['a nested array element', [[{ '@type': 'FAQPage' }]]],
    ['a string element', ['x', ...crumbs]],
    ['a bare object, not an array', { '@type': 'MedicalClinic', name: 'c' }],
    ['crumbs with a relative href', [{ href: '/', name: 'خانه' }, { href: '/s/isfahan/', name: 'اصفهان' }]],
    ['a one-crumb array', [crumbs[0]]],
  ])('adds nothing and passes %s through as one element', (_label, input) => {
    expect(listingJsonLds(input as any)).toEqual([input]);
  });

  it('emits nothing at all when there is nothing to pass on', () => {
    expect(listingJsonLds(undefined)).toEqual([]);
    expect(listingJsonLds(null)).toEqual([]);
  });

  it('still recognises a crumb array whose last entry has no href', () => {
    const docs = listingJsonLds([crumbs[0], crumbs[1], { name: 'پوست و مو' }]) as any[];
    expect(docs[0]['@type']).toBe('BreadcrumbList');
    expect(docs[0].itemListElement).toHaveLength(3);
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
      // pageJsonLds = listingPageJsonLds(...), which starts from listingJsonLds (DR-43, areaPages.spec.ts)
      expect(prop).toMatch(/jsonlds=\{(listingJsonLds\(|experimentSeo\.jsonlds|pageJsonLds)/);
      expect(prop).not.toContain('seoInfo?.jsonld]');
    }
    expect(page).toMatch(/const pageJsonLds = useMemo\(\s*\(\) => listingPageJsonLds\(/);
  });
});
