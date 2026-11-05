/**
 * @jest-environment-options {"url": "https://www.paziresh24.com/s/tehran/?text=%D8%AF%D8%B1%D8%AF"}
 */
import { DataProvider } from '@plasmicapp/host';
import { render, screen } from '@testing-library/react';
import React from 'react';
import PlasmicSearchResults from '.plasmic/plasmic/paziresh_24_search/PlasmicSearchResults';
import PlasmicProductCard from '.plasmic/plasmic/paziresh_24_search/PlasmicProductCard';

/**
 * Owner decision 2026-11-05: every listing card shows the doctor's expertises as chips, the promoted
 * «پیشنهاد ویزیت آنلاین» card included. Before, only a doctor with a hand-set `keyword_tags_user_priority_1`
 * got chips (ملینا اقبال); everyone else — and the promoted card, which was never given the expertises —
 * got one plain text line. The plain line stays only as the fallback for a card with no expertises.
 * Red on the old code (2 of 3 fail), green on the new.
 */

jest.mock('@/modules/login/store/userInfo', () => ({ useUserInfoStore: (select: (state: unknown) => unknown) => select({ isLogin: false, info: {} }) }));
jest.mock('next/router', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), query: {}, asPath: '/s/tehran/', pathname: '/s/[[...params]]', isReady: true }),
}));
jest.mock('.plasmic/plasmic/paziresh_24_search/plasmic', () => ({ _useGlobalVariants: () => ({ screen: [] }) }));
jest.mock('.plasmic/plasmic/paziresh_24_search/PlasmicStyleTokensProvider', () => ({ _useStyleTokens: () => [] }));
jest.mock('@/common/services/plasmicSplunkEvent', () => ({ __esModule: true, default: jest.fn() }));

beforeAll(() => {
  (globalThis as unknown as { clarity: unknown }).clarity = jest.fn();
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: () => ({ matches: false, addEventListener: jest.fn(), removeEventListener: jest.fn(), addListener: jest.fn(), removeListener: jest.fn() }),
  });
});

const expertises = [
  { degree: { name: 'فلوشیپ' }, expertise: { name: 'آندویورولوژی' } },
  { degree: { name: 'متخصص' }, expertise: { name: 'جراحی کلیه' } },
];

const doctor = (title: string, slug: string, extra: Record<string, unknown> = {}) => ({
  _id: `doctor_${slug}_1`,
  id: slug,
  title,
  slug,
  url: `/dr/${slug}/`,
  display_expertise: 'متن ساده',
  expertises,
  is_bulk: false,
  badges: [],
  actions: [],
  centers: [],
  ...extra,
});

describe('expertise chips on every listing card', () => {
  it('hands the expertises to the promoted card and to a regular card without keyword tags', () => {
    render(
      <DataProvider name="Growthbook" data={{ isReady: false, features: undefined }}>
        <PlasmicSearchResults
          searchResultResponse={{ search: { result: [doctor('مهدی فارغی', 'fareghi')] } }}
          searchConsultResponse={{ search: { result: [doctor('علیرضا گلشن', 'golshan')] } }}
          location={{ id: -1, name: 'تهران' }}
          imageSrcPrefix=""
        />
      </DataProvider>,
    );
    // Both cards render the expertise chips (TagsRow renders one element per tag).
    expect(screen.getAllByText('فلوشیپ آندویورولوژی').length).toBeGreaterThanOrEqual(2);
  });

  it('shows chips and no plain line when expertises exist, and no keyword tags are needed', () => {
    render(<PlasmicProductCard title="مهدی فارغی" subTitle="متن ساده" certificates={{ expertises }} url={{ destination: '/dr/x/' }} />);
    expect(screen.getByText('فلوشیپ آندویورولوژی')).toBeTruthy();
    expect(screen.queryByText('متن ساده')).toBeNull();
  });

  it('falls back to the plain line when the card has no expertises', () => {
    render(<PlasmicProductCard title="مرکز" subTitle="متن ساده" certificates={{}} url={{ destination: '/center/x/' }} />);
    expect(screen.getByText('متن ساده')).toBeTruthy();
  });
});
