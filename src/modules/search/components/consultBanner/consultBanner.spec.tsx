import { fireEvent, render, screen } from '@testing-library/react';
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
    expect(screen.getByTestId('consult-banner')).toBeTruthy();
  });

  it('stays visible while held once shown, and keeps the same single slim bar', () => {
    mockLive = { selectedCategory: heart, isConsult: false };
    const { rerender } = render(<ConsultBanner />);
    mockLive = { selectedCategory: kids, isConsult: false };
    rerender(<ConsultBanner hold />);
    expect(screen.getAllByTestId('consult-banner')).toHaveLength(1);
    rerender(<ConsultBanner hold={false} />);
    expect(screen.getAllByTestId('consult-banner')).toHaveLength(1);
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

describe('ConsultBanner slim bar + dismiss (2026-10-31)', () => {
  beforeEach(() => {
    document.cookie = 'closeConsultBanner=; max-age=0; path=/';
  });

  it('is one slim line with the 2-minute promise and a close button', () => {
    mockLive = { selectedCategory: heart, isConsult: false };
    render(<ConsultBanner />);
    expect(text()).toContain('گفتگو و مشاوره فوری با پزشک متخصص در ۲ دقیقه');
    expect(screen.getByRole('button', { name: 'بستن' })).toBeTruthy();
    expect(document.querySelector('img')).toBeNull();
  });

  it('the close button hides it and remembers for two months in a cookie, without opening the banner', () => {
    mockLive = { selectedCategory: heart, isConsult: false };
    render(<ConsultBanner />);
    fireEvent.click(screen.getByRole('button', { name: 'بستن' }));
    expect(screen.queryByTestId('consult-banner')).toBeNull();
    expect(document.cookie).toContain('closeConsultBanner=1');
  });

  it('does not show for a visitor who closed it before', () => {
    document.cookie = 'closeConsultBanner=1; path=/';
    mockLive = { selectedCategory: undefined, isConsult: false };
    render(<ConsultBanner />);
    expect(screen.queryByTestId('consult-banner')).toBeNull();
  });
});
