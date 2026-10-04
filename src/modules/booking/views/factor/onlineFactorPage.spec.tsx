import { act, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import FactorPage from '../../../../pages/factor/v2/[slug]/[service_id]';

var mockAvailability: any = { state: 'checking', refetch: jest.fn() };
var mockIsLogin = false;
var mockOpenLogin = jest.fn();
var mockWrapper = jest.fn();
jest.mock('@/modules/booking/hooks/factor/useFactorOnlineAvailability', () => ({ useFactorOnlineAvailability: () => mockAvailability }), { virtual: true });
jest.mock('next/router', () => ({ useRouter: () => ({ query: { slug: 'doctor', service_id: 's1' } }) }));
jest.mock('@/common/apis/services/doctor/getDoctorCenters', () => ({ getDoctorCenters: () => Promise.resolve([{ id: '5532', user_center_id: 'c1' }]) }));
jest.mock('@/common/apis/services/doctor/getDoctorCenterServices', () => ({ useDoctorCenterServices: () => ({ data: [], isSuccess: false }) }));
jest.mock('@/common/hooks/useDoctorFullName', () => ({ useDoctorFullName: () => ({ data: { name: 'پزشک', family: 'نمونه' } }) }));
jest.mock('@/common/hooks/useDoctorExpertise', () => ({ useDoctorExpertise: () => ({ data: [{ expertise: { name: 'پوست' }, groups: [{ name: 'پزشکی' }] }] }) }));
jest.mock('@/modules/login/store/userInfo', () => ({ useUserInfoStore: (selector: any) => selector({ isLogin: mockIsLogin, pending: false }) }));
jest.mock('@/modules/login/context/loginModal', () => ({ useLoginModalContext: () => ({ handleOpenLoginModal: mockOpenLogin }) }));
jest.mock('@/modules/booking/views/factor/wrapper', () => ({ __esModule: true, default: (props: any) => { mockWrapper(props); return <div data-testid="invoice" />; } }));
jest.mock('@/modules/booking/components/factor/doctorInvoiceNotice', () => ({ __esModule: true, default: () => <div data-testid="notice" /> }));
jest.mock('@/modules/booking/components/factor/onlineVisitUnavailable', () => ({ __esModule: true, default: (props: any) => <div data-testid="unavailable" data-reason={props.reason} /> }), { virtual: true });
jest.mock('@/common/components/layouts/seo', () => ({ __esModule: true, default: () => null }));
jest.mock('@/common/components/layouts/layoutWithHeaderAndFooter', () => ({ LayoutWithHeaderAndFooter: ({ children }: any) => children }));
jest.mock('@/common/hoc/withCsr', () => ({ withCSR: (fn: any) => fn }));
jest.mock('@/common/hoc/withServerUtils', () => ({ withServerUtils: (fn: any) => fn }));
jest.mock('next/config', () => () => ({ publicRuntimeConfig: {}, serverRuntimeConfig: {} }));
const mount = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><FactorPage /></QueryClientProvider>);
beforeEach(() => { mockAvailability = { state: 'checking', refetch: jest.fn() }; mockIsLogin = false; mockOpenLogin.mockClear(); mockWrapper.mockClear(); });
it('keeps the original invoice visible but blocked while availability is unknown', () => {
  mount();
  expect(screen.getByTestId('invoice')).toBeTruthy();
  expect(mockWrapper.mock.calls[0][0]).toMatchObject({ disabled: true, serviceId: undefined, userCenterId: undefined });
  expect(screen.getByTestId('notice')).toBeTruthy();
  expect(mockOpenLogin).not.toHaveBeenCalled();
});
it('shows the unavailable sheet instead of login and payment for confirmed inactive booking', () => {
  mockAvailability = { ...mockAvailability, state: 'unavailable', data: { status: 'unavailable', reason: 'doctor' } };
  mount();
  expect(screen.getByTestId('unavailable').getAttribute('data-reason')).toBe('doctor');
  expect(screen.getByTestId('invoice')).toBeTruthy();
  expect(mockWrapper.mock.calls[0][0]).toMatchObject({ disabled: true, serviceId: undefined, userCenterId: undefined });
  expect(mockOpenLogin).not.toHaveBeenCalled();
});
it('offers retry on validation failure without calling it inactive', () => {
  mockAvailability.state = 'error';
  mount();
  expect(screen.queryByTestId('unavailable')).toBeNull();
  expect(screen.getByTestId('invoice')).toBeTruthy();
  expect(mockWrapper.mock.calls[0][0]).toMatchObject({ disabled: true, serviceId: undefined, userCenterId: undefined });
  act(() => screen.getByRole('button', { name: 'تلاش دوباره' }).click());
  expect(mockAvailability.refetch).toHaveBeenCalledTimes(1);
});
it('keeps the valid payment flow without forcing login (guests preview the invoice)', () => {
  mockAvailability = { ...mockAvailability, state: 'available', data: { status: 'available', serviceId: 's1', userCenterId: 'c1' } };
  const view = mount();
  expect(screen.getByTestId('invoice')).toBeTruthy();
  expect(mockWrapper.mock.calls[0][0]).toMatchObject({ serviceId: 's1', userCenterId: 'c1' });
  expect(mockOpenLogin).not.toHaveBeenCalled();
  view.unmount();
});

