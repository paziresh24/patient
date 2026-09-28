import { assembleProfile } from './assembleProfile';
import { FIXTURE_SLUG, fixtureResponses as R } from './__fixtures__/aggregatorPieces';

// assembleProfile is pure; its module graph still imports the API clients (fetchers), so stub them.
jest.mock('@/common/apis/client', () => ({ drProfileClient: {}, hamdastClient: {}, apiGatewayClient: {} }));
jest.mock('@/common/services/splunk', () => ({ splunkInstance: () => ({ sendEvent: jest.fn() }) }));

const full = {
  slugInfo: R.slugValidation,
  validatedSlug: FIXTURE_SLUG,
  fullProfile: null,
  rateDetails: R.rateDetails,
  reviews: R.reviews,
  waitingTime: R.waitingTime,
  risman: null,
  fullName: R.fullName,
  expertise: R.expertise,
  image: R.image,
  biography: R.biography,
  medicalCode: '123456',
  centers: R.centers,
  keywordTags: [],
  gallery: R.gallery,
  pageView: 15238,
  onlineServices: R.onlineServices,
  onlineChannels: R.onlineChannels,
  internalLinks: R.internalLinks,
  userData: { user_id: 777 },
  widgets: { widgets: [], widgetsData: {} },
  bikoInsurance: null,
  centerFacilities: {},
  samanAvailability: null,
};
const ctx = {
  isServer: false,
  options: {
    useNewDoctorFullNameAPI: true,
    useNewDoctorExpertiseAPI: true,
    useNewDoctorImageAPI: true,
    useNewDoctorBiographyAPI: true,
    useNewDoctorCentersAPI: true,
    useNewDoctorGalleryAPI: true,
  },
};

describe('assembleProfile', () => {
  it('with every piece equals the aggregator snapshot (client)', () => {
    expect(assembleProfile(full as any, ctx)).toMatchSnapshot();
  });

  it('pending pieces yield undefined parts, not empty ones', () => {
    const { props } = assembleProfile(
      { validatedSlug: FIXTURE_SLUG, fullName: R.fullName, image: R.image, expertise: R.expertise } as any,
      ctx,
    );
    expect(props.information.display_name).toBe('تست نمونه');
    expect(props.centers).toBeUndefined();
    expect(props.feedbacks).toBeUndefined();
    expect(props.media?.gallery).toBeUndefined();
    expect(props.similarLinks).toBeUndefined();
  });

  it('failed piece (null) yields the same empty value the aggregator used', () => {
    const { props } = assembleProfile({ ...full, gallery: null, internalLinks: null } as any, ctx);
    expect(props.media?.gallery ?? []).toEqual([]);
    expect(Array.isArray(props.similarLinks)).toBe(true);
  });
});
