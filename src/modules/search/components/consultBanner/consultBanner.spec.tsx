import { render, screen } from '@testing-library/react';
import ConsultBanner from './consultBanner';

let mockLive: {
  selectedCategory?: { title: string; value: string };
  selectedSubCategory?: any;
  isConsult: boolean;
  isInPersonView?: boolean;
  searchCity?: any;
};

jest.mock('../../hooks/useSearch', () => ({ useSearch: () => mockLive }));
jest.mock('../../hooks/useSearchRouting', () => ({ useSearchRouting: () => ({ changeRoute: jest.fn() }) }));
jest.mock('@/common/apis/services/search/search', () => ({ useSearch: () => ({ data: undefined, isLoading: false, isSuccess: false }) }));
jest.mock('@/modules/profile/hooks/useDoctorRateDetails', () => ({ doctorSlugFromSearchHit: () => '', useRaviCardRate: () => undefined }));
jest.mock('@/common/services/splunk', () => ({ splunkInstance: () => ({ sendEvent: jest.fn() }) }));
jest.mock('@/common/components/atom/modal', () => () => null);
jest.mock('../card/card', () => () => null);
jest.mock('./doctor-group.webp', () => ({ src: '' }));

const heart = { title: 'قلب و عروق', value: 'cardiovascular' };
const kids = { title: 'اطفال', value: 'pediatrics' };
const text = () => document.body.textContent ?? '';

describe('ConsultBanner hold (docs/performance.md §۳.۲۱)', () => {
  it('shows nothing while held before its first reveal, then the final shape at once', () => {
    mockLive = { selectedCategory: undefined, isConsult: false };
    const { rerender } = render(<ConsultBanner hold />);
    expect(text()).toBe('');

    // the category arrives while the skeleton is still up: no reshaping yet
    mockLive = { selectedCategory: heart, isConsult: false };
    rerender(<ConsultBanner hold />);
    expect(text()).toBe('');

    rerender(<ConsultBanner hold={false} />);
    expect(screen.getByText(/قلب و عروق/)).toBeTruthy();
  });

  it('keeps the shown category while held and takes the new one on reveal', () => {
    mockLive = { selectedCategory: heart, isConsult: false };
    const { rerender } = render(<ConsultBanner />);
    mockLive = { selectedCategory: kids, isConsult: false };
    rerender(<ConsultBanner hold />);
    expect(text()).toContain('قلب و عروق');
    rerender(<ConsultBanner hold={false} />);
    expect(text()).toContain('اطفال');
  });

  it('hides at once on consult, even while held', () => {
    mockLive = { selectedCategory: heart, isConsult: false };
    const { rerender } = render(<ConsultBanner />);
    mockLive = { selectedCategory: heart, isConsult: true };
    rerender(<ConsultBanner hold />);
    expect(text()).toBe('');
  });

  it('«نوبت حضوری» filter: no online-visit invitation (Hamidi, 2026-10-16)', () => {
    mockLive = { selectedCategory: heart, isConsult: false, isInPersonView: true };
    render(<ConsultBanner />);
    expect(text()).toBe('');
  });
});
