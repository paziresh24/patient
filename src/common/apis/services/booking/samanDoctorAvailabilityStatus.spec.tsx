import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ServerStateKeysEnum } from '@/common/apis/serverStateKeysEnum';

var mockGet = jest.fn(); // eslint-disable-line no-var
jest.mock('@/common/apis/client', () => ({ samanClient: { get: (...a: any[]) => mockGet(...a) } }));

import { samanDoctorAvailabilityStatus, useSamanDoctorAvailabilityStatus } from './samanDoctorAvailabilityStatus';

const RESPONSE = { in_person_availability: null, online_visit_availability: null, centers: [] };
const wrap = (qc: QueryClient) => ({ children }: any) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
// Distinct slug per test: the hook's deferred-refetch registry is module-level.
let n = 0;
let slug: string;
beforeEach(() => {
  mockGet.mockReset();
  slug = `دکتر-${++n}`;
});
afterEach(() => jest.useRealTimers());

// What prefetchBookingPieces does on a pause/tap on the search card.
const prefetch = (qc: QueryClient) =>
  qc.prefetchQuery([ServerStateKeysEnum.SamanDoctorAvailabilityStatus, slug], () => samanDoctorAvailabilityStatus(slug), { staleTime: 60_000 });

it('profile opens while the prefetch is in flight: it waits for that request, no second one', async () => {
  let resolve!: (v: any) => void;
  mockGet.mockReturnValueOnce(new Promise(r => (resolve = r)));
  const qc = new QueryClient();
  void prefetch(qc);
  const { result } = renderHook(() => useSamanDoctorAvailabilityStatus(slug), { wrapper: wrap(qc) });
  expect(result.current.isLoading).toBe(true);
  expect(mockGet).toHaveBeenCalledTimes(1);
  await act(async () => resolve({ data: RESPONSE }));
  await waitFor(() => expect(result.current.data).toEqual(RESPONSE));
  expect(mockGet).toHaveBeenCalledTimes(1);
});

it('prefetch already answered: no request on open; the usual 2s refresh still runs (unchanged)', async () => {
  jest.useFakeTimers();
  mockGet.mockResolvedValue({ data: RESPONSE });
  const qc = new QueryClient();
  await prefetch(qc);
  expect(mockGet).toHaveBeenCalledTimes(1);
  const { result } = renderHook(() => useSamanDoctorAvailabilityStatus(slug), { wrapper: wrap(qc) });
  expect(result.current.data).toEqual(RESPONSE);
  expect(mockGet).toHaveBeenCalledTimes(1);
  await act(async () => {
    jest.advanceTimersByTime(2000);
  });
  expect(mockGet).toHaveBeenCalledTimes(2);
});
