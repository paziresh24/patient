/**
 * @jest-environment-options {"url": "https://www.paziresh24.com/s/tehran/?text=%D8%AF%D8%B1%D8%AF"}
 */
import { DataProvider } from '@plasmicapp/host';
import { render, screen } from '@testing-library/react';
import React from 'react';
import PlasmicSearchResults from '.plasmic/plasmic/paziresh_24_search/PlasmicSearchResults';

/**
 * The promoted «پیشنهاد ویزیت آنلاین پذیرش24» card must show the online-visit price exactly like the
 * regular cards. Live 2026-10-16 (`/s/tehran/?text=درد قفسه سینه`): the API sent no `price` for any card,
 * only `consult_services[0].free_price`; the regular cards fell back to it, the promoted card did not.
 */

// Signed out: the corporate online-visit pieces (corporate/rollout.ts) stay off.
jest.mock('@/modules/login/store/userInfo', () => ({ useUserInfoStore: (select: (state: unknown) => unknown) => select({ isLogin: false, info: {} }) }));
jest.mock('next/router', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), query: {}, asPath: '/s/tehran/', pathname: '/s/[[...params]]', isReady: true }),
}));
jest.mock('.plasmic/plasmic/paziresh_24_search/plasmic', () => ({ _useGlobalVariants: () => ({ screen: [] }) }));
jest.mock('.plasmic/plasmic/paziresh_24_search/PlasmicStyleTokensProvider', () => ({ _useStyleTokens: () => [] }));
jest.mock('@/common/services/plasmicSplunkEvent', () => ({ __esModule: true, default: jest.fn() }));
// Each card renders its title and its price line, so the test reads what the patient would read.
jest.mock('.plasmic/ProductCard', () => ({
  __esModule: true,
  default: (props: { title?: string; price?: React.ReactNode }) => (
    <div data-testid="card">
      <span>{props.title}</span>
      <span data-testid="price">{props.price}</span>
    </div>
  ),
}));

beforeAll(() => {
  (globalThis as unknown as { clarity: unknown }).clarity = jest.fn();
});

const doctor = (title: string, slug: string, freePrice: number) => ({
  _id: `doctor_${slug}_1`,
  id: slug,
  title,
  slug,
  url: `/dr/${slug}/`,
  display_expertise: 'متخصص قلب و عروق',
  is_bulk: false,
  satisfaction: 96,
  rates_count: 67,
  badges: [],
  actions: [],
  centers: [],
  consult_services: [{ free_price: freePrice, id: `${slug}-service` }],
});

describe('promoted online-visit card price', () => {
  it('shows the online-visit price on the promoted card when the API sends only consult_services', () => {
    render(
      <DataProvider name="Growthbook" data={{ isReady: false, features: undefined }}>
        <PlasmicSearchResults
          searchResultResponse={{ search: { result: [doctor('کامبیز پر آذران', 'kambiz', 7500000)] } }}
          searchConsultResponse={{ search: { result: [doctor('هاله اسفندیاری', 'haleh', 4987000)] } }}
          location={{ id: -1, name: 'تهران' }}
          imageSrcPrefix=""
        />
      </DataProvider>,
    );

    const cards = screen.getAllByTestId('card');
    const promoted = cards.find(card => card.textContent?.includes('هاله اسفندیاری'));
    const regular = cards.find(card => card.textContent?.includes('کامبیز پر آذران'));
    expect(promoted).toBeDefined();
    expect(regular).toBeDefined();
    expect(regular?.textContent).toContain('ویزیت آنلاین:');
    expect(regular?.textContent).toContain('۷۵۰٬۰۰۰');
    expect(promoted?.textContent).toContain('ویزیت آنلاین:');
    expect(promoted?.textContent).toContain('۴۹۸٬۷۰۰');
  });
});
