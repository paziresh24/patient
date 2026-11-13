import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import PlasmicBookingAddressesCard from '../../../../../.plasmic/plasmic/paziresh_24_booking/PlasmicBookingAddressesCard';
import { OFFICE_NAME_WITHOUT_LINK } from '../../utils/officeNameWithoutLink';

/** The office name in the profile's address card led to /dr/<office slug>, a 404 (Splunk profile_error, 2026-11-11). */
beforeAll(() => {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => undefined,
    removeListener: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
});

const renderCard = (props: Record<string, unknown>) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <PlasmicBookingAddressesCard {...(props as any)} />
    </QueryClientProvider>,
  );

describe('profile address card: office name', () => {
  it('an office name is plain text, with no link', () => {
    const { container } = renderCard({
      centerType: 'office',
      slug: 'مطب-دکتر-بنیامین-رحیمی',
      information: { name: 'بنیامین', family: 'رحیمی' },
      link: OFFICE_NAME_WITHOUT_LINK,
    });
    expect(container.querySelector('a[href*="/dr/"], a[href*="/center/"]')).toBeNull();
    expect(container.querySelector('[data-office-name]')?.textContent).toBe('مطب بنیامین رحیمی');
  });

  it('a hospital keeps its link', () => {
    const { container } = renderCard({ centerType: 'hospital', slug: 'بیمارستان-تریتا', title: 'بیمارستان تریتا' });
    expect(decodeURIComponent(container.querySelector('a[href*="/center/"]')?.getAttribute('href') ?? '')).toBe('/center/بیمارستان-تریتا');
  });
});
