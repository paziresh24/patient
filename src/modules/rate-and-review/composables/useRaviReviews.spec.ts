import { act, renderHook, waitFor } from '@testing-library/react';
import { useRaviReviews } from './useRaviReviews';
import { fetchReviewPage } from '../api';

jest.mock('../analytics/trackRaviReviewEvent', () => ({
  trackRaviReviewEvent: jest.fn(),
}));

jest.mock('../api', () => ({
  fetchReviewPage: jest.fn(),
  PAGE_SIZE: 10,
}));

const mockedFetchReviewPage = fetchReviewPage as jest.MockedFunction<typeof fetchReviewPage>;

describe('useRaviReviews slug changes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedFetchReviewPage.mockImplementation(async (slug, query) => ({
      list: [{ id: slug, description: `review for ${slug}`, offset: query.offset }],
      hasMore: false,
      pageInfo: { isLastPage: true },
    }));
  });

  it('resets search when doctor slug changes', async () => {
    const { result, rerender } = renderHook(
      ({ slug }) => useRaviReviews(slug),
      { initialProps: { slug: 'dr-a' } },
    );

    await waitFor(() => expect(result.current.list).toHaveLength(1));

    act(() => {
      result.current.onSearch('keep-me');
    });
    expect(result.current.search).toBe('keep-me');

    rerender({ slug: 'dr-b' });

    await waitFor(() => {
      expect(result.current.search).toBe('');
      expect(result.current.debouncedSearch).toBe('');
    });
    expect(mockedFetchReviewPage).toHaveBeenLastCalledWith(
      'dr-b',
      expect.objectContaining({ filter: 'default', offset: 0 }),
    );
  });
});

describe('useRaviReviews server-side search', () => {
  const page = (ids: string[], hasMore: boolean) => ({
    list: ids.map(id => ({ id, description: `review ${id}` })),
    hasMore,
    pageInfo: { isLastPage: !hasMore },
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('sends the debounced term to the server and replaces the list', async () => {
    mockedFetchReviewPage.mockImplementation(async (_slug, query) =>
      query.search ? page(['s1'], false) : page(['a1', 'a2'], true),
    );
    const { result } = renderHook(() => useRaviReviews('dr-a'));
    await waitFor(() => expect(result.current.list).toHaveLength(2));

    act(() => {
      result.current.onSearch('ویزین');
    });

    await waitFor(() => expect(result.current.list.map(i => i.id)).toEqual(['s1']));
    expect(mockedFetchReviewPage).toHaveBeenLastCalledWith(
      'dr-a',
      expect.objectContaining({ search: 'ویزین', offset: 0 }),
    );
  });

  it('load more while searching appends to the search results, not to the unfiltered cache', async () => {
    mockedFetchReviewPage.mockImplementation(async (_slug, query) => {
      if (query.search) return query.offset === 0 ? page(['s1', 's2'], true) : page(['s3'], false);
      return page(['a1', 'a2'], true);
    });
    const { result } = renderHook(() => useRaviReviews('dr-a'));
    await waitFor(() => expect(result.current.list.map(i => i.id)).toEqual(['a1', 'a2']));

    act(() => {
      result.current.onSearch('ویزین');
    });
    await waitFor(() => expect(result.current.list.map(i => i.id)).toEqual(['s1', 's2']));

    act(() => {
      result.current.loadMore();
    });
    await waitFor(() => expect(result.current.list.map(i => i.id)).toEqual(['s1', 's2', 's3']));
    expect(mockedFetchReviewPage).toHaveBeenLastCalledWith(
      'dr-a',
      expect.objectContaining({ search: 'ویزین', offset: 10 }),
    );
  });

  it('clearing the search restores the unfiltered list from the server', async () => {
    mockedFetchReviewPage.mockImplementation(async (_slug, query) =>
      query.search ? page(['s1'], false) : page(['a1', 'a2'], false),
    );
    const { result } = renderHook(() => useRaviReviews('dr-a'));
    await waitFor(() => expect(result.current.list).toHaveLength(2));

    act(() => {
      result.current.onSearch('x');
    });
    await waitFor(() => expect(result.current.list.map(i => i.id)).toEqual(['s1']));

    act(() => {
      result.current.onSearch('');
    });
    await waitFor(() => expect(result.current.list.map(i => i.id)).toEqual(['a1', 'a2']));
    expect(mockedFetchReviewPage).toHaveBeenLastCalledWith(
      'dr-a',
      expect.not.objectContaining({ search: expect.anything() }),
    );
  });

  it('ignores a stale response when the term changes while a request is in flight', async () => {
    let resolveFirst: (v: ReturnType<typeof page>) => void = () => {};
    mockedFetchReviewPage.mockImplementation((_slug, query) => {
      if (query.search === 'old') {
        return new Promise(resolve => {
          resolveFirst = resolve as typeof resolveFirst;
        });
      }
      return Promise.resolve(query.search === 'new' ? page(['new1'], false) : page(['a1'], false));
    });
    const { result } = renderHook(() => useRaviReviews('dr-a'));
    await waitFor(() => expect(result.current.list.map(i => i.id)).toEqual(['a1']));

    act(() => {
      result.current.onSearch('old');
    });
    await waitFor(() =>
      expect(mockedFetchReviewPage).toHaveBeenLastCalledWith('dr-a', expect.objectContaining({ search: 'old' })),
    );
    act(() => {
      result.current.onSearch('new');
    });
    await waitFor(() => expect(result.current.list.map(i => i.id)).toEqual(['new1']));

    await act(async () => {
      resolveFirst(page(['old1'], false));
    });
    expect(result.current.list.map(i => i.id)).toEqual(['new1']);
  });
});
