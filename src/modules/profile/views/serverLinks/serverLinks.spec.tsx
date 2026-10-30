/**
 * @jest-environment node
 */
/**
 * Crawlable internal links must exist in the SERVER HTML (renderToString), not only after JS.
 */
import { renderToString } from 'react-dom/server';
import CenterDoctorLinks from './centerDoctorLinks';
import SimilarDoctorsLinks from './similarDoctorsLinks';
import ProfileSeoSimilarLinks from '.plasmic/ProfileSeoSimilarLinks';

// production build has next.config trailingSlash: true
process.env.__NEXT_TRAILING_SLASH = 'true';

const decode = (html: string) => decodeURI(html.replace(/&amp;/g, '&'));

describe('CenterDoctorLinks (server HTML)', () => {
  const doctors = Array.from({ length: 150 }, (_, i) => ({
    name: `دکتر پزشک ${i}`,
    url: `/dr/دکتر-${i}/`,
    expertise: 'متخصص پوست',
  }));

  it('renders a real <a href="/dr/<slug>/"> for every doctor given (search-filtered list)', () => {
    const html = decode(renderToString(<CenterDoctorLinks centerName="بیمارستان رازی" doctors={doctors} />));
    const hrefs = html.match(/<a [^>]*href="\/dr\/[^"]+\/"/g) ?? [];
    expect(hrefs).toHaveLength(150);
    expect(html).toContain('href="/dr/دکتر-0/"');
    expect(html).toContain('دکتر پزشک 149');
  });

  it('is collapsed behind one <details> row with the count in Persian digits; links stay in the HTML', () => {
    const html = decode(renderToString(<CenterDoctorLinks centerName="بیمارستان رازی" doctors={doctors} />));
    expect(html).toMatch(/^<details/);
    expect(html).not.toMatch(/<details[^>]* open/);
    expect(html).toMatch(/<summary[^>]*>.*همه پزشکان این مرکز \(۱۵۰\).*<\/summary>/s);
    expect(html.match(/href="\/dr\//g) ?? []).toHaveLength(150);
  });

  it('ignores items that are not /dr/ links', () => {
    const html = decode(
      renderToString(
        <CenterDoctorLinks centerName="x" doctors={[{ name: 'a', url: '/dr/s1/' }, { name: 'b', url: '' }] as any} />,
      ),
    );
    expect(html.match(/href="\/dr\//g) ?? []).toHaveLength(1);
  });

  it('renders nothing for an empty list', () => {
    expect(renderToString(<CenterDoctorLinks centerName="x" doctors={[]} />)).toBe('');
  });
});

describe('ProfileSeoSimilarLinks (Plasmic wrapper)', () => {
  it('renders the related-specialty item as a real anchor with href', () => {
    const html = decode(renderToString(<ProfileSeoSimilarLinks title="مغز و اعصاب" url="/s/ir/neurology/" />));
    expect(html).toMatch(/<a [^>]*href="\/s\/ir\/neurology\/"[^>]*>(?:(?!<\/a>).)*مغز و اعصاب(?:(?!<\/a>).)*<\/a>/s);
  });
});

describe('SimilarDoctorsLinks area links (DR-43, server HTML)', () => {
  const base = { cityName: 'تهران', label: 'متخصصان زنان در تهران', listUrl: '/s/tehran/exp-x/', doctors: [] as any[] };
  const areaLinks = [{ label: 'پزشکان زنان، زایمان و نازایی سعادت‌آباد', url: '/s/tehran/obstetrics-gynecology/saadat-abad/' }];

  it('renders a plain <a href> to the neighbourhood listing, with or without named doctors', () => {
    for (const doctors of [[], [{ name: 'دکتر الف', url: '/dr/دکتر-الف/' }]]) {
      const html = decode(renderToString(<SimilarDoctorsLinks data={{ ...base, doctors, areaLinks }} />));
      expect(html).toContain('href="/s/tehran/obstetrics-gynecology/saadat-abad/"');
      expect(html).toContain('پزشکان زنان، زایمان و نازایی سعادت‌آباد');
    }
  });

  it('unchanged without area links', () => {
    expect(renderToString(<SimilarDoctorsLinks data={base} />)).not.toContain('saadat-abad');
  });

  it('ignores a link that is not a listing page', () => {
    const html = decode(renderToString(<SimilarDoctorsLinks data={{ ...base, areaLinks: [{ label: 'x', url: 'https://evil.example/' }, { label: 'y', url: '/dr/a/' }] }} />));
    expect(html).not.toContain('evil.example');
    expect(html).not.toContain('/dr/a/');
  });
});

describe('SimilarDoctorsLinks (server HTML)', () => {
  it('renders anchors for similar doctors and a link to the listing', () => {
    const html = decode(
      renderToString(
        <SimilarDoctorsLinks
          data={{
            cityName: 'تهران',
            label: 'متخصصان مغز و اعصاب در تهران',
            listUrl: '/s/tehran/neurology/',
            doctors: [
              { name: 'دکتر الف', url: '/dr/دکتر-الف/', expertise: 'متخصص مغز' },
              { name: 'دکتر ب', url: '/dr/دکتر-ب/' },
            ],
          }}
        />,
      ),
    );
    expect(html).toContain('href="/dr/دکتر-الف/"');
    expect(html).toContain('href="/dr/دکتر-ب/"');
    expect(html).toContain('href="/s/tehran/neurology/"');
    expect(html).toContain('تهران');
  });

  it('without named doctors (recommend flag off) still renders the listing link, and no /dr/ link', () => {
    const html = decode(
      renderToString(
        <SimilarDoctorsLinks
          data={{ cityName: 'تهران', label: 'پزشکان عمومی تهران', listUrl: '/s/tehran/general-practitioner/', doctors: [] }}
        />,
      ),
    );
    expect(html).toContain('href="/s/tehran/general-practitioner/"');
    expect(html).toMatch(/>پزشکان عمومی تهران</);
    expect(html).not.toContain('پزشکان پزشک');
    expect(html).not.toContain('href="/dr/');
    expect(html).not.toContain('پزشکان مشابه');
  });

  it('renders nothing without data', () => {
    expect(renderToString(<SimilarDoctorsLinks data={null} />)).toBe('');
  });
});
