import { raviApiClient, raviApisClient } from '@/common/apis/client';
import { getReviews, reviewFilterForRaviApis, usesRaviApisDoctorFeedbacks } from './getReviews';

jest.mock('@/common/apis/client', () => ({
  raviApiClient: { get: jest.fn() },
  raviApisClient: { get: jest.fn() },
}));

const mockedApisGet = raviApisClient.get as jest.Mock;
const mockedNocoGet = raviApiClient.get as jest.Mock;

describe('getReviews', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('maps default_order to ravi-apis doctors filter=default', () => {
    expect(reviewFilterForRaviApis('default_order')).toBe('default');
    expect(usesRaviApisDoctorFeedbacks({ slug: 'دکتر-تست', sort: 'default_order' })).toBe(true);
  });

  it('keeps NocoDB when createdAt range is set', () => {
    expect(
      usesRaviApisDoctorFeedbacks({
        slug: 'دکتر-تست',
        sort: 'created_at',
        createdAtFrom: 'a',
        createdAtTo: 'b',
      }),
    ).toBe(false);
  });

  it('profile SSR calls GET /ravi/v1/feedbacks/doctors/{slug}', async () => {
    mockedApisGet.mockResolvedValueOnce({ data: { list: [{ Id: 1 }] } });

    const data = await getReviews({ slug: 'دکتر-جواد-ابطحیان-3', sort: 'default_order' });

    expect(mockedNocoGet).not.toHaveBeenCalled();
    expect(mockedApisGet).toHaveBeenCalledWith('/ravi/v1/feedbacks/doctors/%D8%AF%DA%A9%D8%AA%D8%B1-%D8%AC%D9%88%D8%A7%D8%AF-%D8%A7%D8%A8%D8%B7%D8%AD%DB%8C%D8%A7%D9%86-3', {
      params: {
        filter: 'default',
        limit: 10,
        offset: 0,
        center_id: undefined,
      },
      withCredentials: false,
    });
    expect(data.list[0].Id).toBe(1);
  });

  it('date-filtered doctor-home feed still uses NocoDB ravi-api', async () => {
    mockedNocoGet.mockResolvedValueOnce({ data: { list: [] } });

    await getReviews({
      slug: 'دکتر-تست',
      sort: 'created_at',
      createdAtFrom: '2026-09-21T00:00:00.000Z',
      createdAtTo: '2026-09-21T23:59:59.999Z',
    });

    expect(mockedApisGet).not.toHaveBeenCalled();
    expect(mockedNocoGet).toHaveBeenCalledWith(
      '/ravi/v1/feedbacks',
      expect.objectContaining({
        params: expect.objectContaining({
          where: expect.stringContaining('(doctor_slug,eq,دکتر-تست)'),
        }),
      }),
    );
  });
});
