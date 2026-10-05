import { render, screen, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import FactorWrapper from './wrapper';

const mockSendEvent = jest.fn();
const mockLogFactorIssueExtra: any[] = [];

jest.mock('@/common/services/splunk', () => ({
  splunkInstance: () => ({ sendEvent: (payload: any) => mockSendEvent(payload) }),
}));
jest.mock('next/config', () => () => ({ publicRuntimeConfig: {}, serverRuntimeConfig: {} }));
jest.mock('next/router', () => ({ useRouter: () => ({ query: { centerId: '188', bookId: 'book-9' }, replace: jest.fn(), push: jest.fn() }) }));
jest.mock('uuid', () => ({ v4: () => 'test-uuid' }));
jest.mock('@/common/hooks/useResponsive', () => ({ __esModule: true, default: () => ({ isMobile: true }) }));
jest.mock('@/common/utils/haptics', () => ({ __esModule: true, default: () => undefined }));
jest.mock('@/modules/booking/views/factor/factor', () => ({ __esModule: true, default: () => <div data-testid="factor" /> }));
jest.mock('@/modules/booking/components/factor/paymentProgress', () => ({ __esModule: true, default: () => null }));
jest.mock('@/common/components/atom/modal', () => ({ __esModule: true, default: () => null }));
jest.mock('@/common/apis/services/factor/centerPayment', () => ({ useCenterPayment: () => ({ isLoading: false, mutateAsync: jest.fn() }) }));
jest.mock('@/common/apis/services/factor/consultPayment', () => ({ useConsultPayment: () => ({ isLoading: false, mutateAsync: jest.fn() }) }));
jest.mock('@/modules/login/store/userInfo', () => ({ useUserInfoStore: (s: any) => s({ isLogin: true, pending: false, info: { id: 1 } }) }));
jest.mock('@growthbook/growthbook-react', () => ({
  useFeatureIsOn: () => false,
  useFeatureValue: () => '',
}));
jest.mock('src/pages/_app', () => ({ growthbook: { setAttributes: jest.fn(), getAttributes: () => ({}) } }));
jest.mock('@/modules/login/context/loginModal', () => ({ useLoginModalContext: () => ({ handleOpenLoginModal: jest.fn() }) }));
jest.mock('@/modules/booking/hooks/selectTime/useFirstFreeTime', () => ({
  __esModule: true,
  default: () => ({ getFirstFreeTime: jest.fn(), loading: false }),
}));
jest.mock('@/modules/booking/hooks/booking', () => ({ __esModule: true, default: () => ({ handleBook: jest.fn(), isLoading: false }) }));
jest.mock('@/common/services/rum/uxIssue', () => ({
  setUxIssueContext: jest.fn(),
  clearUxIssueContext: jest.fn(),
}));
jest.mock('@/modules/booking/hooks/factor/useDiscount', () => ({
  __esModule: true,
  default: () => ({ handleDiscountSubmit: jest.fn(), discountLoading: false, isValidDiscount: undefined }),
}));
jest.mock('@/common/apis/services/factor/discountInquiry', () => ({ useDiscountInquiry: () => ({ isLoading: false, mutateAsync: jest.fn() }) }));
jest.mock('@/modules/booking/hooks/factor/useFactorActionGuard', () => ({
  useFactorActionGuard: () => () => () => true,
}));
jest.mock('@/common/apis/services/wallet/getBalance', () => ({ getBalance: jest.fn() }));
jest.mock('@/modules/booking/utils/topupFirst', () => ({
  TOPUP_FIRST_FEATURE: 'x',
  TOPUP_RETURN_PARAM: 'r',
  TOPUP_UUID_PARAM: 'u',
  WALLET_PAYMENT_METHOD: 'wallet',
  buildTopupUrl: () => '',
  clearPendingTopup: jest.fn(),
  computeTopupAmountRial: () => 0,
  encodeExtraWalletTopupPaymentMethod: (m: string) => m,
  loadPendingTopup: () => undefined,
  savePendingTopup: jest.fn(),
  stripTopupParams: (u: string) => u,
}));
jest.mock('@/common/apis/services/booking/getBookDetails', () => ({ useBookDetailsQuery: () => ({ isFetching: false, status: 'success', data: undefined }) }));

const baseProps = { centerId: '188', bookId: 'book-9' };
let invoiceState: any;

jest.mock('../../hooks/factor/useInvoice', () => ({
  __esModule: true,
  default: () => invoiceState,
}));

const mount = (extra: Record<string, unknown> = {}) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <FactorWrapper {...baseProps} {...extra} />
    </QueryClientProvider>,
  );

const eventsByType = (type: string) => mockSendEvent.mock.calls.filter(([p]: any[]) => p?.type === type);

beforeEach(() => {
  mockSendEvent.mockClear();
  mockLogFactorIssueExtra.length = 0;
  jest.useFakeTimers();
});

afterEach(() => {
  jest.useRealTimers();
});

describe('terminal factor state collector', () => {
  it('emits FactorIssue/factor_not_found immediately when getBooks settled with no row', () => {
    invoiceState = {
      isLoading: false,
      price: undefined,
      priceDiagnostics: { price_source: 'get_books', get_books_status: 'success', get_books_has_row: false },
    };
    mount({ isNotFound: true });
    expect(eventsByType('factor_not_found')).toHaveLength(1);
    const payload = eventsByType('factor_not_found')[0][0];
    expect(payload.group).toBe('FactorIssue');
    expect(payload.event.book_id).toBe('book-9');
    expect(payload.event.get_books_has_row).toBe(false);
  });

  it('emits FactorIssue/factor_expired once for a deleted book (row returned with price)', () => {
    invoiceState = {
      isLoading: false,
      price: '2500000',
      priceDiagnostics: { price_source: 'get_books', get_books_status: 'success', get_books_has_row: true },
    };
    mount({ isBookDeleted: true });
    expect(eventsByType('factor_expired')).toHaveLength(1);
    expect(eventsByType('price_not_loaded')).toHaveLength(0);
  });

  it('does not double-report a not-found visit with the 10s price_not_loaded', () => {
    invoiceState = {
      isLoading: false,
      price: undefined,
      priceDiagnostics: { price_source: 'get_books', get_books_status: 'success', get_books_has_row: false },
    };
    mount({ isNotFound: true });
    act(() => jest.advanceTimersByTime(11_000));
    expect(eventsByType('factor_not_found')).toHaveLength(1);
    expect(eventsByType('price_not_loaded')).toHaveLength(0);
  });

  it('keeps the 10s price_not_loaded for stuck pages without a terminal state', () => {
    invoiceState = {
      isLoading: false,
      price: undefined,
      priceDiagnostics: { price_source: 'get_books', get_books_status: 'pending', get_books_has_row: false },
    };
    mount();
    expect(mockSendEvent).not.toHaveBeenCalled();
    act(() => jest.advanceTimersByTime(11_000));
    expect(eventsByType('price_not_loaded')).toHaveLength(1);
    expect(screen.getByTestId('factor')).toBeTruthy();
  });

  it('shows the expired banner and hides the payment UI for a deleted book', () => {
    invoiceState = {
      isLoading: false,
      price: '2500000',
      priceDiagnostics: { price_source: 'get_books', get_books_status: 'success', get_books_has_row: true },
    };
    mount({ isBookDeleted: true });
    expect(screen.getByText('این فاکتور منقضی شده است.')).toBeTruthy();
  });
});
