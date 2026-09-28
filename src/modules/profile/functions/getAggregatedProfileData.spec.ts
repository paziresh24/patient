import { FIXTURE_SLUG, fixtureResponses as R } from './__fixtures__/aggregatorPieces';

let lastPieces: any;
jest.mock('./assembleProfile', () => {
  const real = jest.requireActual('./assembleProfile');
  return {
    ...real,
    assembleProfile: (p: any, c: any) => {
      lastPieces = p;
      return real.assembleProfile(p, c);
    },
  };
});

jest.mock('@/common/services/splunk', () => ({ splunkInstance: () => ({ sendEvent: jest.fn() }) }));
jest.mock('@/common/apis/services/doctor/validateDoctorSlug', () => ({ validateDoctorSlug: jest.fn(async () => R.slugValidation) }));
jest.mock('./getRateDetailsData', () => ({ getRateDetailsData: jest.fn(async () => R.rateDetails) }));
jest.mock('@/common/apis/services/reviews/getReviews', () => ({ getReviews: jest.fn(async () => R.reviews) }));
jest.mock('./getAverageWaitingTime', () => ({ getAverageWaitingTime: jest.fn(async () => R.waitingTime) }));
jest.mock('@/common/apis/services/doctor/getDoctorFullName', () => ({ getDoctorFullName: jest.fn(async () => R.fullName) }));
jest.mock('@/common/apis/services/doctor/getDoctorExpertise', () => ({ getDoctorExpertise: jest.fn(async () => R.expertise) }));
jest.mock('@/common/apis/services/doctor/getDoctorImage', () => ({ getDoctorImage: jest.fn(async () => R.image) }));
jest.mock('@/common/apis/services/doctor/getDoctorBiography', () => ({ getDoctorBiography: jest.fn(async () => R.biography) }));
jest.mock('@/common/apis/services/doctor/getDoctorMedicalCode', () => ({ getDoctorMedicalCode: jest.fn(async () => R.medicalCode) }));
jest.mock('@/common/apis/services/doctor/getDoctorCenters', () => ({ getDoctorCenters: jest.fn(async () => R.centers) }));
jest.mock('@/common/apis/services/doctor/getDoctorCenterServices', () => ({ getDoctorCenterServices: jest.fn(async () => R.onlineServices) }));
jest.mock('@/common/apis/services/doctor/getDoctorOnlineChannels', () => ({ getDoctorOnlineChannels: jest.fn(async () => R.onlineChannels) }));
jest.mock('@/common/apis/services/doctor/getDoctorKeywordTags', () => ({ getDoctorKeywordTags: jest.fn(async () => []) }));
jest.mock('@/modules/profile/utils/fetchDoctorGalleryFromDrprofile', () => ({ fetchDoctorGalleryFromDrprofile: jest.fn(async () => R.gallery) }));
jest.mock('@/common/apis/services/profile/internalLinks', () => ({ internalLinks: jest.fn(async () => R.internalLinks) }));
jest.mock('@/common/apis/services/biko/getDoctorInsurance', () => ({ getDoctorInsuranceFromBiko: jest.fn(async () => R.bikoInsurance) }));
jest.mock('@/modules/profile/functions/fetchDoctorCenterFacilities', () => ({ fetchDoctorCenterFacilitiesMap: jest.fn(async () => R.centerFacilities) }));
jest.mock('./getProfileData', () => ({ getProfile: jest.fn(async () => ({ fullProfileData: null })) }));
jest.mock('@/common/apis/client', () => ({
  drProfileClient: { get: jest.fn(async (url: string) => ({ data: url.endsWith('/page-view') ? R.pageView : { user_id: 777 } })) },
  hamdastClient: { get: jest.fn(async () => ({ data: R.widgets })) },
  apiGatewayClient: { get: jest.fn(async () => ({ data: {} })) },
}));
jest.mock('axios', () => ({ get: jest.fn(async () => ({ data: R.risman })) }));

import { getAggregatedProfileData } from './getAggregatedProfileData';

const CLIENT_OPTIONS = {
  useNewDoctorFullNameAPI: true,
  useNewDoctorExpertiseAPI: true,
  useNewDoctorImageAPI: true,
  useNewDoctorBiographyAPI: true,
  useNewDoctorCentersAPI: true,
  useNewDoctorGalleryAPI: true,
  fetchExpertiseKeywordTags: false,
  useProfileMicroservice: false,
};

describe('getAggregatedProfileData (legacy) — characterization', () => {
  it('client call output is stable', async () => {
    const out = await getAggregatedProfileData(FIXTURE_SLUG, undefined, false, CLIENT_OPTIONS);
    expect(out).toMatchSnapshot();
  });

  it('server call output is stable (dehydratedState excluded: contains timestamps)', async () => {
    const out: any = await getAggregatedProfileData(FIXTURE_SLUG, undefined, true, CLIENT_OPTIONS);
    const { dehydratedState, ...props } = out.props;
    expect(props).toMatchSnapshot();
    expect(dehydratedState.queries.map((q: any) => q.queryKey)).toMatchSnapshot();
  });

  it('university (partner) call skips drprofile page-view/user/widgets', async () => {
    const out = await getAggregatedProfileData(FIXTURE_SLUG, 'uni', false, CLIENT_OPTIONS);
    expect(out).toMatchSnapshot();
  });

  it('assembleProfile(all pieces) equals the aggregator output', async () => {
    const { assembleProfile } = await import('./assembleProfile');
    const out = await getAggregatedProfileData(FIXTURE_SLUG, undefined, false, CLIENT_OPTIONS);
    expect(assembleProfile(lastPieces!, { isServer: false, options: CLIENT_OPTIONS })).toEqual(out);
  });
});
