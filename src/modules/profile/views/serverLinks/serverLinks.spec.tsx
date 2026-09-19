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
    display_name: `پزشک ${i}`,
    slug: `دکتر-${i}`,
    expertises: [{ alias_title: 'متخصص پوست' }],
  }));

  it('renders a real <a href="/dr/<slug>/"> for every doctor with a slug', () => {
    const html = decode(renderToString(<CenterDoctorLinks centerName="بیمارستان رازی" doctors={doctors} />));
    const hrefs = html.match(/<a [^>]*href="\/dr\/[^"]+\/"/g) ?? [];
    expect(hrefs).toHaveLength(150);
    expect(html).toContain('href="/dr/دکتر-0/"');
    expect(html).toContain('پزشک 149');
  });

  it('skips doctors without slug and de-duplicates', () => {
    const html = decode(
      renderToString(
        <CenterDoctorLinks
          centerName="x"
          doctors={[{ display_name: 'a', slug: 's1' }, { display_name: 'a', slug: 's1' }, { display_name: 'b' }]}
        />,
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
    expect(html).toMatch(/<a [^>]*href="\/s\/ir\/neurology\/"/);
    expect(html).toContain('مغز و اعصاب');
  });
});

describe('SimilarDoctorsLinks (server HTML)', () => {
  it('renders anchors for similar doctors and a link to the listing', () => {
    const html = decode(
      renderToString(
        <SimilarDoctorsLinks
          data={{
            cityName: 'تهران',
            groupName: 'مغز و اعصاب',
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

  it('renders nothing without doctors', () => {
    expect(renderToString(<SimilarDoctorsLinks data={null} />)).toBe('');
  });
});
