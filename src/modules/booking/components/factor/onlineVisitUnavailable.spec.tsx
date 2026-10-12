import { act, render, screen } from '@testing-library/react';
import OnlineVisitUnavailable, { selectOnlineVisitAlternatives } from './onlineVisitUnavailable';

var mockSearch = jest.fn();
var mockBack = jest.fn();
var mockResults: any = { isLoading: false, isFetching: false, data: { search: { result: [] } }, refetch: jest.fn() };
jest.mock('@/common/apis/services/search/search', () => ({ useSearch: (...args: any[]) => { mockSearch(...args); return mockResults; } }));
jest.mock('next/router', () => ({ useRouter: () => ({ back: mockBack }) }));
jest.mock('@/common/components/atom/modal', () => ({ __esModule: true, default: ({ isOpen, children, onClose }: any) => isOpen ? <div role="dialog"><button onClick={onClose}>بستن</button>{children}</div> : null }));
jest.mock('@/modules/samanBooking/SubstituteDoctorSuggestion', () => ({ SubstituteDoctorSuggestion: ({ doctor }: any) => <a href={doctor.url}>{doctor.title ?? doctor.display_name}</a> }));
const doctor = (slug: string) => ({ id: slug, type: 'doctor', slug, url: `/dr/${slug}/`, display_name: slug, actions: [{ title: 'ویزیت آنلاین' }] });
beforeEach(() => { mockSearch.mockClear(); mockResults = { isLoading: false, isFetching: false, data: { search: { result: [] } }, refetch: jest.fn() }; });
it('excludes the original doctor before limiting and preserves online search order', () => {
  const input = [doctor('پزشک'), doctor('a'), doctor('b'), doctor('c'), doctor('d')];
  expect(selectOnlineVisitAlternatives(input, encodeURIComponent('پزشک')).map(d => d.id)).toEqual(['a', 'b', 'c']);
});
it('excludes non-doctors and entries without an available online action', () => {
  expect(selectOnlineVisitAlternatives([{ ...doctor('a'), type: 'center' }, { ...doctor('b'), actions: [] }, { ...doctor('c'), actions: [{ title: 'ویزیت آنلاین', disabled: true }] }], 'original')).toEqual([]);
});
it('does not start an unrestricted search without specialty', () => {
  render(<OnlineVisitUnavailable reason="doctor" doctorSlug="original" category="" categoryLoading={false} onRetryCategory={jest.fn()} />);
  expect(mockSearch.mock.calls[0][1].enabled).toBe(false);
  expect(screen.getByRole('dialog').textContent).toContain('نوبت‌دهی ویزیت آنلاین این پزشک غیرفعال است');
  expect(screen.getByRole('button', { name: 'تلاش دوباره' })).toBeTruthy();
});
it('shows fresh related doctors, without trusting cached results while fetching', () => {
  mockResults = { ...mockResults, isFetching: true, data: { search: { result: [doctor('related')] } } };
  const props = { reason: 'doctor' as const, doctorSlug: 'original', category: 'پوست', categoryLoading: false, onRetryCategory: jest.fn() };
  const view = render(<OnlineVisitUnavailable {...props} />);
  expect(screen.queryByRole('link', { name: 'related' })).toBeNull();
  expect(mockSearch.mock.calls[0][1]).toMatchObject({ enabled: true, keepPreviousData: false, refetchOnMount: 'always', staleTime: 0 });
  mockResults.isFetching = false;
  view.rerender(<OnlineVisitUnavailable {...props} />);
  expect(screen.getByRole('link', { name: 'related' })).toBeTruthy();
});
it('reopens after dismissal while leaving browser Back to the page', () => {
  jest.useFakeTimers();
  render(<OnlineVisitUnavailable reason="doctor" doctorSlug="original" category="پوست" categoryLoading={false} onRetryCategory={jest.fn()} />);
  act(() => screen.getByRole('button', { name: 'بستن' }).click());
  expect(screen.queryByRole('dialog')).toBeNull();
  act(() => jest.advanceTimersByTime(300));
  expect(screen.getByRole('dialog')).toBeTruthy();
  jest.useRealTimers();

});



