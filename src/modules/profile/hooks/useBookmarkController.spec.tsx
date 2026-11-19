import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ServerStateKeysEnum } from '@/common/apis/serverStateKeysEnum';

var mockPost = jest.fn(); // eslint-disable-line no-var
jest.mock('@/common/apis/client', () => ({ clinicClient: { post: (...a: any[]) => mockPost(...a) } }));
jest.mock('@/modules/login/store/userInfo', () => ({
  useUserInfoStore: (selector: any) => selector({ isLogin: true, info: { id: 1 } }),
}));

import { useBookmarkController } from './useBookmarkController';

const EXISTS = 121;
const NOT_EXISTS = 122;
const wrap = (qc: QueryClient) => ({ children }: any) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
const callsTo = (path: string) => mockPost.mock.calls.filter(c => c[0] === path).length;

beforeEach(() => mockPost.mockReset());

it('two consumers of the same slug (toolbar + head) send one isBookmark request', async () => {
  mockPost.mockResolvedValue({ data: { status: NOT_EXISTS } });
  const qc = new QueryClient();
  const a = renderHook(() => useBookmarkController({ slug: 'dr-a' }), { wrapper: wrap(qc) });
  await waitFor(() => expect(callsTo('/api/isBookmark')).toBe(1));
  const b = renderHook(() => useBookmarkController({ slug: 'dr-a' }), { wrapper: wrap(qc) });
  await act(async () => {});
  expect(callsTo('/api/isBookmark')).toBe(1);
  a.unmount();
  b.unmount();
});

it('coming back to the profile inside the stale window does not ask again', async () => {
  mockPost.mockResolvedValue({ data: { status: EXISTS } });
  const qc = new QueryClient();
  const first = renderHook(() => useBookmarkController({ slug: 'dr-b' }), { wrapper: wrap(qc) });
  await waitFor(() => expect(first.result.current.isBookmark).toBe(true));
  first.unmount();
  const again = renderHook(() => useBookmarkController({ slug: 'dr-b' }), { wrapper: wrap(qc) });
  expect(again.result.current.isBookmark).toBe(true);
  await act(async () => {});
  expect(callsTo('/api/isBookmark')).toBe(1);
});

it('a tap updates the cache, so a revisit shows the new star without a request', async () => {
  mockPost.mockResolvedValue({ data: { status: NOT_EXISTS } });
  const qc = new QueryClient();
  const first = renderHook(() => useBookmarkController({ slug: 'dr-c' }), { wrapper: wrap(qc) });
  await waitFor(() => expect(callsTo('/api/isBookmark')).toBe(1));
  mockPost.mockResolvedValue({ data: { status: 1 } });
  act(() => first.result.current.toggleBookMark());
  await waitFor(() => expect(callsTo('/api/bookmark')).toBe(1));
  await waitFor(() =>
    expect((qc.getQueryData([ServerStateKeysEnum.IsBookmark, { slug: 'dr-c' }]) as any).data.status).toBe(EXISTS),
  );
  first.unmount();
  const again = renderHook(() => useBookmarkController({ slug: 'dr-c' }), { wrapper: wrap(qc) });
  expect(again.result.current.isBookmark).toBe(true);
  await act(async () => {});
  expect(callsTo('/api/isBookmark')).toBe(1);
});

it('removing a bookmark writes the not-exists status into the cache', async () => {
  mockPost.mockResolvedValue({ data: { status: EXISTS } });
  const qc = new QueryClient();
  const hook = renderHook(() => useBookmarkController({ slug: 'dr-d' }), { wrapper: wrap(qc) });
  await waitFor(() => expect(hook.result.current.isBookmark).toBe(true));
  mockPost.mockResolvedValue({ data: { status: 1 } });
  act(() => hook.result.current.toggleBookMark());
  await waitFor(() => expect(callsTo('/api/deleteBookmark')).toBe(1));
  await waitFor(() =>
    expect((qc.getQueryData([ServerStateKeysEnum.IsBookmark, { slug: 'dr-d' }]) as any).data.status).toBe(NOT_EXISTS),
  );
});
