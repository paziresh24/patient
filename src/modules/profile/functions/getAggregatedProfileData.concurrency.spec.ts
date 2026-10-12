import { getAggregatedProfileData } from './getAggregatedProfileData';
import { validateDoctorSlug } from '@/common/apis/services/doctor/validateDoctorSlug';
import { getDoctorBiography } from '@/common/apis/services/doctor/getDoctorBiography';
import { resolveDoctorProfileSlugNavigation, shouldLookupFullProfileForSlug } from '@/modules/profile/utils/resolveDoctorProfileSlugNavigation';
import * as profilePieces from './profilePieces';
import { fetchDoctorGalleryFromDrprofile } from '@/modules/profile/utils/fetchDoctorGalleryFromDrprofile';

const SLUG = 'دکتر-تست-همزمانی';

jest.mock('@/common/apis/client', () => ({
  apiGatewayClient: { get: jest.fn() },
  drProfileClient: { get: jest.fn() },
  hamdastClient: { get: jest.fn() },
}));

jest.mock('@/common/apis/services/doctor/validateDoctorSlug', () => ({
  validateDoctorSlug: jest.fn(),
}));

jest.mock('@/common/apis/services/doctor/getDoctorBiography', () => ({
  getDoctorBiography: jest.fn(),
}));

jest.mock('@/modules/profile/utils/resolveDoctorProfileSlugNavigation', () => ({
  resolveDoctorProfileSlugNavigation: jest.fn(),
  shouldLookupFullProfileForSlug: jest.fn(),
}));

jest.mock('@/modules/profile/utils/reportSlugNavigation', () => ({
  reportSlugNavigation: jest.fn(),
  reportSlugValidationError: jest.fn(),
}));

jest.mock('@/common/services/splunk', () => ({
  splunkInstance: () => ({ sendEvent: jest.fn() }),
}));

jest.mock('@/modules/profile/utils/profileApiSourceBySlugFlag', () => ({
  isProfileMicroserviceEnabledForSlug: () => false,
}));

jest.mock('./getProfileData', () => ({
  getProfile: jest.fn(),
}));

jest.mock('./assembleProfile', () => ({
  assembleProfile: jest.fn((pieces: any) => ({
    props: {
      assembled: true,
      pageView: pieces.pageView,
      keywordTags: pieces.keywordTags,
      gallery: pieces.gallery,
      centers: pieces.centers,
      information: { id: 1, user_id: '42' },
    },
  })),
}));

jest.mock(
  './profilePieces',
  () => {
    const actual = jest.requireActual('./profilePieces');
    return {
      ...actual,
      fetchRateDetails: jest.fn(),
      fetchReviews: jest.fn(),
      fetchWaitingTime: jest.fn(),
      fetchRisman: jest.fn(),
      fetchFullName: jest.fn(),
      fetchExpertise: jest.fn(),
      fetchImage: jest.fn(),
      fetchMedicalCode: jest.fn(),
      fetchCenters: jest.fn(),
      fetchKeywordTags: jest.fn(),
      fetchGallery: jest.fn(),
      fetchPageView: jest.fn(),
      fetchOnlineServices: jest.fn(),
      fetchInternalLinks: jest.fn(),
      fetchUserData: jest.fn(),
      fetchWidgets: jest.fn(),
      fetchBikoInsurance: jest.fn(),
      fetchCenterFacilities: jest.fn(),
    };
  },
);

// Gallery util is fully replaced so the preloaded-centers passthrough can be asserted.
jest.mock('@/modules/profile/utils/fetchDoctorGalleryFromDrprofile', () => ({
  fetchDoctorGalleryFromDrprofile: jest.fn(),
}));

const slow = <T,>(ms: number, value: T): Promise<T> =>
  new Promise(resolve => setTimeout(() => resolve(value), ms));

const CENTERS = [
  { id: '5532', user_center_id: 'c-consult' },
  { id: '10', city: { slug: 'tehran' }, city_en_slug: 'tehran' },
];

const piecesMocks = profilePieces as unknown as Record<string, jest.Mock>;
const mockedValidate = validateDoctorSlug as jest.Mock;
const mockedBiography = getDoctorBiography as jest.Mock;
const mockedNavigation = resolveDoctorProfileSlugNavigation as unknown as jest.Mock;
const mockedShouldLookup = shouldLookupFullProfileForSlug as unknown as jest.Mock;
const mockedGalleryUtil = fetchDoctorGalleryFromDrprofile as jest.Mock;

const setupHappyPath = (slowMs = 90) => {
  mockedValidate.mockResolvedValue({ slug: SLUG });
  mockedShouldLookup.mockReturnValue(false);
  mockedNavigation.mockReturnValue({
    type: 'ok',
    slugInfo: { user_id: 42, owner_id: 7, server_id: 3 },
    validatedSlug: SLUG,
    fullProfileData: null,
  });
  mockedBiography.mockResolvedValue({ biography: 'بیوگرافی تست' });

  piecesMocks.fetchRateDetails.mockResolvedValue({ hide_rates: false });
  piecesMocks.fetchReviews.mockResolvedValue({});
  piecesMocks.fetchWaitingTime.mockResolvedValue([]);
  piecesMocks.fetchRisman.mockResolvedValue(null);
  piecesMocks.fetchFullName.mockResolvedValue({ name: 'نام', family: 'خانوادگی' });
  piecesMocks.fetchExpertise.mockResolvedValue([
    { expertise: 'قلب', groups: [{ id: 1, en_slug: 'cardio' }], graduation_date: null },
  ]);
  piecesMocks.fetchImage.mockResolvedValue({ image: 'x.jpg' });
  piecesMocks.fetchMedicalCode.mockResolvedValue('');
  piecesMocks.fetchCenters.mockResolvedValue(CENTERS);

  // The stages that used to run sequentially after the batch:
  piecesMocks.fetchKeywordTags.mockImplementation(() => slow(slowMs, ['tag']));
  piecesMocks.fetchGallery.mockImplementation(() => slow(slowMs, [{ id: 'g1' }]));
  piecesMocks.fetchPageView.mockImplementation(() => slow(slowMs, 5));
  piecesMocks.fetchOnlineServices.mockImplementation(() => slow(slowMs, { services: [], channels: ['chat'] }));
  piecesMocks.fetchInternalLinks.mockImplementation(() => slow(slowMs, []));
  piecesMocks.fetchUserData.mockImplementation(() => slow(slowMs, { user_id: '42' }));
  piecesMocks.fetchWidgets.mockResolvedValue({ widgets: [], widgetsData: {} });
  piecesMocks.fetchBikoInsurance.mockResolvedValue(null);
  piecesMocks.fetchCenterFacilities.mockResolvedValue({});
  mockedGalleryUtil.mockResolvedValue([{ id: 'g1' }]);
};

const callAggregator = (overrides: Record<string, unknown> = {}) =>
  getAggregatedProfileData(SLUG, undefined, true, {
    useProfileMicroservice: false,
    useNewDoctorFullNameAPI: true,
    useNewDoctorExpertiseAPI: true,
    useNewDoctorImageAPI: true,
    useNewDoctorBiographyAPI: true,
    useNewDoctorCentersAPI: true,
    useNewDoctorGalleryAPI: true,
    fetchExpertiseKeywordTags: true,
    ...overrides,
  });

describe('getAggregatedProfileData SSR fetch concurrency', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('overlaps post-batch fetches instead of running them sequentially (TTFB)', async () => {
    setupHappyPath(90);

    const startedAt = Date.now();
    const result = (await callAggregator()) as { props: Record<string, any> };
    const elapsed = Date.now() - startedAt;

    // Six 90ms stages used to add up to ~540ms serial time; overlapped they cost
    // one stage. Generous CI margin — the discriminating bound is old ≈ 640ms+.
    expect(elapsed).toBeLessThan(400);

    expect(result.props.assembled).toBe(true);
    expect(result.props.pageView).toBe(5);
    expect(result.props.keywordTags).toEqual(['tag']);
    expect(result.props.gallery).toEqual([{ id: 'g1' }]);
  }, 15000);

  it('passes the batch centers to the gallery fetch (no duplicate getDoctorCenters round-trip)', async () => {
    setupHappyPath(0);

    await callAggregator();

    expect(piecesMocks.fetchGallery).toHaveBeenCalledWith(SLUG, undefined, CENTERS);
  });

  it('still propagates an uncaught biography retry failure to the caller', async () => {
    setupHappyPath(0);
    // Batch biography arrives empty → dedicated retry → rejection must surface.
    mockedBiography.mockReset();
    mockedBiography.mockResolvedValueOnce({ biography: '   ' });
    mockedBiography.mockRejectedValueOnce(new Error('bio retry boom'));

    await expect(callAggregator()).rejects.toThrow('bio retry boom');
  });

  it('skips page-view and user-data fetches for university/partner pages', async () => {
    setupHappyPath(0);

    await getAggregatedProfileData(SLUG, 'sharif', true, {
      useProfileMicroservice: false,
      useNewDoctorFullNameAPI: true,
      useNewDoctorExpertiseAPI: true,
      useNewDoctorImageAPI: true,
      useNewDoctorBiographyAPI: true,
      useNewDoctorCentersAPI: true,
      useNewDoctorGalleryAPI: true,
    });

    expect(piecesMocks.fetchPageView).not.toHaveBeenCalled();
    expect(piecesMocks.fetchUserData).not.toHaveBeenCalled();
    expect(piecesMocks.fetchGallery).toHaveBeenCalledWith(SLUG, 'sharif', CENTERS);
  });
});
