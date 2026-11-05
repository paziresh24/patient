import { fetchMyFeedbacks } from '@/modules/rate-and-review/api';
import { fetchReviewedTurns } from './useReviewedTurns';

jest.mock('@/modules/rate-and-review/api', () => ({
  fetchMyFeedbacks: jest.fn(),
}));

const mockedFetchMyFeedbacks = fetchMyFeedbacks as jest.MockedFunction<typeof fetchMyFeedbacks>;

describe('fetchReviewedTurns', () => {
  it('collects reviewed appointment ids and doctor slugs from every feedback page', async () => {
    mockedFetchMyFeedbacks
      .mockResolvedValueOnce({
        data: [{ id: 1, book_id: 'book-1', doctor_slug: 'dr-a' }, { id: 2, book_id: null, doctor_slug: 'dr-b' }],
        meta: { userId: 10, count: 2, limit: 50, offset: 0, total: 3, hasNext: true, nextOffset: 50 },
      })
      .mockResolvedValueOnce({
        data: [{ id: 3, book_id: 200, doctor_slug: 'dr-a' }],
        meta: { userId: 10, count: 1, limit: 50, offset: 50, total: 3, hasNext: false, nextOffset: null },
      });

    await expect(fetchReviewedTurns()).resolves.toEqual({ bookIds: ['book-1', '200'], doctorSlugs: ['dr-a', 'dr-b'] });
    expect(mockedFetchMyFeedbacks).toHaveBeenNthCalledWith(1, { limit: 50, offset: 0 });
    expect(mockedFetchMyFeedbacks).toHaveBeenNthCalledWith(2, { limit: 50, offset: 50 });
  });
});
