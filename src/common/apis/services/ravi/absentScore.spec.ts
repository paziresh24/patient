import { raviApisClient } from '@/common/apis/client';
import { getAbsentScore, officeAbsentScorePath, onlineVisitAbsentScorePath } from './absentScore';

jest.mock('@/common/apis/client', () => ({
  raviApisClient: { get: jest.fn() },
}));

jest.mock('next/config', () => () => ({
  publicRuntimeConfig: { RAVI_APIS_BASE_URL: 'https://ravi-apis.paziresh24.com' },
}));

const mockedGet = raviApisClient.get as jest.Mock;

describe('absentScore', () => {
  beforeEach(() => {
    mockedGet.mockReset();
  });

  it('loads office absent score from ravi-apis REST', async () => {
    mockedGet.mockResolvedValueOnce({
      data: { list: [{ penalty_score: 1.1, slug: 'دکتر-پروفسور-نور-بالا' }], pageInfo: { totalRows: 1 } },
    });

    await expect(getAbsentScore('دکتر-پروفسور-نور-بالا')).resolves.toEqual({
      list: [{ penalty_score: 1.1, slug: 'دکتر-پروفسور-نور-بالا' }],
      pageInfo: { totalRows: 1 },
    });

    expect(mockedGet).toHaveBeenCalledWith(officeAbsentScorePath('دکتر-پروفسور-نور-بالا'));
    expect(officeAbsentScorePath('دکتر-پروفسور-نور-بالا')).toBe(
      `/ravi/v1/office-absent-score/doctors/${encodeURIComponent('دکتر-پروفسور-نور-بالا')}`,
    );
  });

  it('builds the online visit score path used by the profile box', () => {
    expect(onlineVisitAbsentScorePath('دکتر-احسان-ثنائی-1')).toBe(
      `/ravi/v1/online-visit-absent-score/doctors/${encodeURIComponent('دکتر-احسان-ثنائی-1')}`,
    );
  });
});
