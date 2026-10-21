/**
 * @jest-environment node
 */
import { DataProvider } from '@plasmicapp/host';
import React from 'react';
import { renderToString } from 'react-dom/server';
import PlasmicSearchResults from '.plasmic/plasmic/paziresh_24_search/PlasmicSearchResults';

/**
 * Server render (CDN-cached HTML): `window` does not exist. A price the API sends ready-made must still be
 * in the HTML on both the promoted and the regular card; only the `consult_services` fallback, which needs
 * the page address, is left to the browser.
 */

// Signed out: the corporate online-visit pieces (corporate/rollout.ts) stay off.
jest.mock('@/modules/login/store/userInfo', () => ({ useUserInfoStore: (select: (state: unknown) => unknown) => select({ isLogin: false, info: {} }) }));
jest.mock('next/router', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), query: {}, asPath: '/s/tehran/', pathname: '/s/[[...params]]', isReady: true }),
}));
jest.mock('.plasmic/plasmic/paziresh_24_search/plasmic', () => ({ _useGlobalVariants: () => ({ screen: [] }) }));
jest.mock('.plasmic/plasmic/paziresh_24_search/PlasmicStyleTokensProvider', () => ({ _useStyleTokens: () => [] }));
jest.mock('@/common/services/plasmicSplunkEvent', () => ({ __esModule: true, default: jest.fn() }));
jest.mock('.plasmic/ProductCard', () => ({
  __esModule: true,
  default: (props: { title?: string; price?: React.ReactNode }) => (
    <div data-card={props.title}>
      <span data-price="">{props.price}</span>
    </div>
  ),
}));

const doctor = (title: string, slug: string, price?: string) => ({
  _id: `doctor_${slug}_1`,
  id: slug,
  title,
  slug,
  url: `/dr/${slug}/`,
  display_expertise: 'متخصص قلب و عروق',
  is_bulk: false,
  badges: [],
  actions: [],
  centers: [],
  ...(price ? { price } : {}),
  consult_services: [{ free_price: 4987000, id: `${slug}-service` }],
});

const html = (promoted: object, regular: object) =>
  renderToString(
    <DataProvider name="Growthbook" data={{ isReady: false, features: undefined }}>
      <PlasmicSearchResults
        searchResultResponse={{ search: { result: [regular] } }}
        searchConsultResponse={{ search: { result: [promoted] } }}
        location={{ id: -1, name: 'تهران' }}
        imageSrcPrefix=""
      />
    </DataProvider>,
  );

describe('online-visit price on the server render', () => {
  it('keeps a price the API sends ready-made, on both cards', () => {
    const out = html(doctor('هاله اسفندیاری', 'haleh', '۹۸,۰۰۰ تومان'), doctor('کامبیز پر آذران', 'kambiz', '۵۰۰,۰۰۰ تومان'));
    expect(out).toContain('ویزیت آنلاین: ۹۸,۰۰۰ تومان');
    expect(out).toContain('ویزیت آنلاین: ۵۰۰,۰۰۰ تومان');
  });

  it('renders without crashing when only consult_services is sent (price is filled in the browser)', () => {
    const out = html(doctor('هاله اسفندیاری', 'haleh'), doctor('کامبیز پر آذران', 'kambiz'));
    expect(out).toContain('هاله اسفندیاری');
    expect(out).toContain('کامبیز پر آذران');
  });
});
