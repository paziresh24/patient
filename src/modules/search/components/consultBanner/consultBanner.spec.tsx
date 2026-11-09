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

describe('ConsultBanner slim bar, no close button (owner 2026-11-09)', () => {
  beforeEach(() => {
    document.cookie = 'closeConsultBanner=; max-age=0; path=/';
  });

  it('is one slim line with the 2-minute promise and no close button', () => {
    mockLive = { selectedCategory: heart, isConsult: false };
    render(<ConsultBanner />);
    expect(text()).toContain('گفتگوی فوری با پزشک در ۲ دقیقه');
    expect(screen.queryByRole('button', { name: 'بستن' })).toBeNull();
    expect(document.querySelector('img')).toBeNull();
  });

  it('says each thing once: no «گفتگو» next to «مشاوره», no «پزشک» next to «متخصص» (owner review 2026-10-31)', () => {
    mockLive = { selectedCategory: heart, isConsult: false };
    render(<ConsultBanner />);
    const label = screen.getByTestId('consult-banner').textContent ?? '';
    expect(label.includes('مشاوره') && label.includes('گفتگو')).toBe(false);
    expect(label.includes('متخصص') && label.includes('پزشک')).toBe(false);
  });

  it('draws its edge with a dark border so the bar shows without colour vision', () => {
    mockLive = { selectedCategory: undefined, isConsult: false };
    render(<ConsultBanner />);
    const bar = screen.getByTestId('consult-banner');
    expect(bar.style.borderColor).not.toBe('');
    expect(bar.className).toContain('border');
  });

  it('shows again for a visitor who closed it under the old two-month cookie', () => {
    document.cookie = 'closeConsultBanner=1; path=/';
    mockLive = { selectedCategory: heart, isConsult: false };
    render(<ConsultBanner />);
    expect(screen.getByTestId('consult-banner')).toBeTruthy();
  });
});
