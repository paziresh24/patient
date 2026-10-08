import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { checkFactorOnlineAvailability } from '../../functions/checkFactorOnlineAvailability';
import { useFactorOnlineAvailability } from './useFactorOnlineAvailability';

jest.mock('../../functions/checkFactorOnlineAvailability', () => ({ checkFactorOnlineAvailability: jest.fn() }));
const check = checkFactorOnlineAvailability as jest.Mock;
const valid = { status: 'available', userCenterId: 'c1', serviceId: 's1' };
beforeEach(() => check.mockReset());
function setup(client: QueryClient) {
  return ({ children }: any) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
it('withholds cached affirmative data until fresh validation, and blocks after a failed refetch', async () => {
  const client = new QueryClient();
  client.setQueryData(['factorOnlineAvailability', 'a', 's1'], valid);
  let reject!: (error: Error) => void;
  check.mockImplementation(() => new Promise((_, fail) => { reject = fail; }));
  const { result } = renderHook(() => useFactorOnlineAvailability('a', 's1'), { wrapper: setup(client) });
  expect(result.current.state).toBe('checking');
  act(() => reject(new Error('offline')));
  await waitFor(() => expect(check).toHaveBeenCalledTimes(2), { timeout: 3000 });
  act(() => reject(new Error('offline')));
  await waitFor(() => expect(result.current.state).toBe('error'));
});
it('never exposes previous doctor data or a late previous response for a new doctor', async () => {
  const client = new QueryClient();
  let finishA!: (value: any) => void;
  let finishB!: (value: any) => void;
  check.mockImplementation((slug: string) => new Promise(resolve => { if (slug === 'a') finishA = resolve; else finishB = resolve; }));
  const { result, rerender } = renderHook(({ slug }) => useFactorOnlineAvailability(slug, 's1'), { initialProps: { slug: 'a' }, wrapper: setup(client) });
  rerender({ slug: 'b' });
  act(() => finishA(valid));
  expect(result.current.state).toBe('checking');
  expect(result.current.data).toBeUndefined();
  act(() => finishB({ status: 'unavailable', reason: 'doctor' }));
  await waitFor(() => expect(result.current.state).toBe('unavailable'));
  expect(result.current.data).toEqual({ status: 'unavailable', reason: 'doctor' });
});
