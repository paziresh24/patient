import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DoctorInvoiceNotice } from './doctorInvoiceNotice';
import { validateDoctorSlug } from '@/common/apis/services/doctor/validateDoctorSlug';

let mockExpertises: any[] = [];
let mockImage: { image: string } | undefined;
const mockDoctorInfoProps: any[] = [];

jest.mock('next/config', () => () => ({ publicRuntimeConfig: {}, serverRuntimeConfig: {} }));
jest.mock('@/common/services/splunk', () => ({ splunkInstance: () => ({ sendEvent: jest.fn() }) }));
jest.mock('@/modules/booking/hooks/factor/useFactorDoctorData', () => ({
  useFactorDoctorData: () => ({
    fullName: { data: { name: 'الف', family: 'ب' }, isLoading: false },
    expertises: { data: mockExpertises, isLoading: false },
    image: { data: mockImage },
  }),
}));
jest.mock('@/common/apis/services/doctor/getDoctorCenters', () => ({ getDoctorCenters: jest.fn(async () => []) }));
jest.mock('@/common/apis/services/doctor/validateDoctorSlug', () => ({ validateDoctorSlug: jest.fn(async () => ({})) }));
jest.mock('@/modules/profile/functions/getRateDetailsData', () => ({
  getRateDetailsData: jest.fn(async () => null),
  mapRateDetailsToCardRate: () => undefined,
  PROFILE_VISIBLE_RATE_MIN_COUNT: 5,
}));
jest.mock('@/common/apis/services/hami/chatLifecycleSettings', () => ({
  chatLifecycleHoursToDisplayDays: () => 3,
  useChatLifecycleAutoCloseHours: () => ({ data: undefined, isLoading: false }),
}));
jest.mock('@/common/apis/services/doctor/getDoctorOnlineChannels', () => ({ useDoctorOnlineChannels: () => ({ data: [] }) }));
jest.mock('@/modules/booking/hooks/factor/useInvoiceNoticeFreeturn', () => ({
  useInvoiceNoticeFreeturn: () => ({ freeturnText: 'امروز', legacyFreeturnText: 'امروز حدود ساعت ۱۸:۰۰', isFreeturnLoading: false }),
}));
jest.mock('@/modules/booking/hooks/factor/priorDoctorData', () => ({ priorDoctorData: () => undefined }));
jest.mock('@/modules/myTurn/components/doctorInfo', () => ({
  __esModule: true,
  default: (props: any) => {
    mockDoctorInfoProps.push(props);
    return null;
  },
}));
jest.mock('@/modules/profile/utils/seedPiecesFromSearch', () => ({ findSearchDoctor: () => undefined }));

const renderNotice = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <DoctorInvoiceNotice slug="dr-x" serviceId="s1" userCenterId="c1" abTest={{ isTrustUi: false, abGroup: null }} />
    </QueryClientProvider>,
  );

describe('DoctorInvoiceNotice legacy bubble', () => {
  it('says «جلسهٔ آنلاین با شما خواهم داشت» for a psychologist', async () => {
    mockExpertises = [{ groups: [{ id: 1, name: 'روانشناسی', en_slug: 'psychology' }], expertise: { name: 'روانشناسی عمومی' } }];
    renderNotice();
    expect(await screen.findByText(/جلسهٔ آنلاین با شما خواهم داشت/)).toBeTruthy();
    expect(screen.queryByText(/آنلاین ویزیت خواهم کرد/)).toBeNull();
  });

  it('keeps «شما را آنلاین ویزیت خواهم کرد» for a doctor', async () => {
    mockExpertises = [{ groups: [{ id: 2, name: 'پوست و مو', en_slug: 'dermatology' }], expertise: { name: 'پوست' } }];
    renderNotice();
    expect(await screen.findByText(/شما را آنلاین ویزیت خواهم کرد/)).toBeTruthy();
    expect(screen.queryByText(/جلسهٔ آنلاین با شما/)).toBeNull();
  });
});

describe('DoctorInvoiceNotice avatar', () => {
  const LEGACY = '/getImage/p24/search-women/9dcea5b218a3a0101129a52d63c27d24.jpg';
  const lastProps = () => mockDoctorInfoProps[mockDoctorInfoProps.length - 1];

  beforeEach(() => {
    mockExpertises = [];
    mockDoctorInfoProps.length = 0;
    (validateDoctorSlug as jest.Mock).mockReset();
  });

  it('shows the user_id photo even when the profile left the legacy image in the cache (no reload)', async () => {
    mockImage = { image: LEGACY };
    (validateDoctorSlug as jest.Mock).mockResolvedValue({ user_id: 11820107 });
    renderNotice();
    await waitFor(() => expect(lastProps().avatar).toBe('https://pic.paziresh24.com/api/image/11820107?p=thumb'));
    expect(mockDoctorInfoProps.some(p => String(p.avatar ?? '').includes('getImage'))).toBe(false);
  });

  it('shows the same photo with an empty cache (after a reload)', async () => {
    mockImage = undefined;
    (validateDoctorSlug as jest.Mock).mockResolvedValue({ user_id: 11820107 });
    renderNotice();
    await waitFor(() => expect(lastProps().avatar).toBe('https://pic.paziresh24.com/api/image/11820107?p=thumb'));
  });

  it('never flashes the legacy image while the user_id is still loading', async () => {
    mockImage = { image: LEGACY };
    (validateDoctorSlug as jest.Mock).mockReturnValue(new Promise(() => {}));
    renderNotice();
    await waitFor(() => expect(mockDoctorInfoProps.length).toBeGreaterThan(0));
    expect(mockDoctorInfoProps.every(p => !p.avatar)).toBe(true);
    expect(lastProps().isLoading).toBe(true);
  });

  it('falls back to the API image only when the doctor has no user_id', async () => {
    mockImage = { image: LEGACY };
    (validateDoctorSlug as jest.Mock).mockResolvedValue({});
    renderNotice();
    await waitFor(() => expect(lastProps().avatar).toContain(LEGACY));
  });
});
