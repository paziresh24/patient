import { render, screen } from '@testing-library/react';
import { OfficeFacilitiesWidget } from './officeFacilitiesWidget';
import type { CheraghFacilitiesPublicData } from '@/modules/profile/utils/cheraghFacilitiesProfile';

jest.mock('@/common/services/splunk', () => ({
  splunkInstance: jest.fn(() => ({ sendEvent: jest.fn() })),
}));

const NAMES = [
  'جای پارک',
  'آسانسور',
  'مناسب ویلچر',
  'نزدیک مترو',
  'قهوه',
  'وای‌فای',
  'سالن انتظار',
  'سرویس بهداشتی',
  'تهویه مطبوع',
];

const fullData: CheraghFacilitiesPublicData = {
  general: NAMES.map((name, index) => ({ name, key: `k${index}` })),
  access: {
    title: 'دسترسی‌ها',
    items: NAMES.slice(0, 4).map((name, index) => ({ name, key: `k${index}` })),
  },
  amenities: {
    title: 'امکانات رفاهی',
    items: NAMES.slice(4).map((name, index) => ({ name, key: `k${index + 4}` })),
  },
  other: { title: 'سایر', items: [{ name: 'قهوه رایگان', key: 'c1' }] },
  note: ['ورودی از کوچهٔ دوم'],
};

describe('OfficeFacilitiesWidget', () => {
  it('shows at most 6 chips inline with a +N overflow chip', () => {
    render(<OfficeFacilitiesWidget data={fullData} centerId={5} doctorName="دکتر تست" profileSlug="t" />);

    expect(screen.getByText('دسترسی‌ها و امکانات')).toBeInTheDocument();
    expect(screen.getByText('همهٔ امکانات')).toBeInTheDocument();
    expect(screen.getByText('+۳ مورد دیگر')).toBeInTheDocument();

    NAMES.slice(0, 6).forEach((name) => {
      expect(screen.getByText(name)).toBeInTheDocument();
    });
    // سرریز فقط داخل sheet است، نه ردیف بیرونی
    expect(screen.queryByText('سالن انتظار')).not.toBeInTheDocument();
    expect(screen.queryByText('تهویه مطبوع')).not.toBeInTheDocument();
  });

  it('renders nothing when there is no data', () => {
    const { container } = render(
      <OfficeFacilitiesWidget data={{}} centerId={5} doctorName="دکتر تست" profileSlug="t" />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('falls back to inline notes when only notes exist', () => {
    render(
      <OfficeFacilitiesWidget data={{ note: ['ورودی از کوچهٔ دوم'] }} centerId={5} doctorName="دکتر تست" profileSlug="t" />,
    );
    expect(screen.getByText('دسترسی‌ها و امکانات')).toBeInTheDocument();
    expect(screen.getByText('ورودی از کوچهٔ دوم')).toBeInTheDocument();
    expect(screen.queryByText(/مورد دیگر/)).not.toBeInTheDocument();
  });
});
