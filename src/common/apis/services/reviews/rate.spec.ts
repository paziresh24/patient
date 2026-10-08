import { fetchDoctorRate } from './rateDoctor';
import { rate } from './rate';

jest.mock('./rateDoctor', () => ({
  fetchDoctorRate: jest.fn(),
}));

const mockedFetchDoctorRate = fetchDoctorRate as jest.Mock;

describe('rate', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('wraps /ravi/v1/rate/doctor row as list[0]', async () => {
    mockedFetchDoctorRate.mockResolvedValueOnce({
      count_rates: 123,
      quality_of_treatment: 4.8,
    });

    await expect(rate({ slug: 'دکتر-تست' })).resolves.toEqual({
      list: [{ count_rates: 123, quality_of_treatment: 4.8 }],
    });
    expect(mockedFetchDoctorRate).toHaveBeenCalledWith('دکتر-تست');
  });
});
