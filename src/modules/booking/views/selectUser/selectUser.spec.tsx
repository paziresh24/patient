import { act, render, screen, within } from '@testing-library/react';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { SelectUser } from './selectUser';
import { SelectUserWrapper } from './wrapper';

/**
 * The «who is the visit for» step on a rolled-out office (or the visit-price preview): each person is one short
 * card — the radio, the name, the number and one pencil — and nothing about insurance (owner 2026-11-18). The
 * insurance of the chosen person lives by the amount and «ادامه», not on the cards.
 */

const mockSubusers = [
  { id: 'sub-1', name: 'سارا', family: 'رضایی', cell: '09120000001', national_code: '0011223344', gender: 'female', is_foreigner: '0' },
  { id: 'sub-2', name: 'علی', family: 'رضایی', cell: '09120000002', national_code: '0055667788', gender: 'male', is_foreigner: '0' },
];

jest.mock('@/common/apis/services/auth/subuser/getSubuser', () => ({
  useGetSubuser: () => ({
    data: { data: { result: mockSubusers } },
    mutate: jest.fn(),
    isSuccess: true,
    isLoading: false,
    isIdle: false,
  }),
}));
jest.mock('@/common/apis/services/auth/subuser/addSubuser', () => ({
  useAddSubuser: () => ({ mutateAsync: jest.fn(), reset: jest.fn(), isLoading: false, data: undefined }),
}));
jest.mock('@/common/apis/services/auth/subuser/editSubuser', () => ({
  useEditSubuser: () => ({ mutateAsync: jest.fn(), reset: jest.fn(), isLoading: false, data: undefined }),
}));
jest.mock('@/common/apis/services/auth/user/patchUser', () => ({
  usePatchUser: () => ({ mutateAsync: jest.fn(), reset: jest.fn(), isLoading: false, data: undefined }),
}));
jest.mock('@/modules/login/context/loginModal', () => ({ useLoginModalContext: () => ({ handleOpenLoginModal: jest.fn() }) }));
jest.mock('next/router', () => ({ useRouter: () => ({ query: { slug: 'dr-test' }, back: jest.fn() }) }));
jest.mock('@/common/components/atom/modal', () => ({
  __esModule: true,
  default: ({ isOpen, children }: { isOpen: boolean; children: React.ReactNode }) => (isOpen ? <div>{children}</div> : null),
}));
jest.mock('next/config', () => () => ({ publicRuntimeConfig: {}, serverRuntimeConfig: {} }));
jest.mock('@growthbook/growthbook-react', () => ({
  ...jest.requireActual('@growthbook/growthbook-react'),
  useFeatureValue: (_: string, fallback: unknown) => fallback,
}));
jest.mock('@/common/growthbook/client', () => ({
  growthbook: { setAttributes: jest.fn(), getAttributes: () => ({}), refreshFeatures: jest.fn() },
}));
jest.mock('next-translate/useTranslation', () => () => ({ t: (key: string) => key }));
jest.mock('@/modules/visitPricePreview/visitPricePreview', () => ({
  ...jest.requireActual('@/modules/visitPricePreview/visitPricePreview'),
  useVisitPriceOn: () => true,
}));

beforeAll(() => {
  window.matchMedia = jest.fn().mockReturnValue({ matches: false, addEventListener: jest.fn(), removeEventListener: jest.fn() });
});

beforeEach(() => {
  window.localStorage.clear();
  // the preview flag on in this browser, so the insurance line would render if a card still carried it
  window.localStorage.setItem('visit_price_preview', 'on');
  useUserInfoStore.setState({
    isLogin: true,
    pending: false,
    info: { id: 'holder', name: 'ابراهیم', family: 'قانع', cell: '9130000000', national_code: '4423590999', gender: 'male' } as any,
  });
});

const cards = () => screen.getAllByText(/^(ابراهیم قانع|سارا رضایی|علی رضایی)$/).map(t => t.closest('.rounded-lg') as HTMLElement);

describe('select-patient step on a visit-fee office', () => {
  it('no insurance on any card — the chosen one included', async () => {
    render(<SelectUser onSelect={jest.fn()} shouldShowMessengers={false} />);
    await act(async () => {});
    expect(cards()).toHaveLength(3);
    expect(screen.queryAllByTestId('patient-insurance')).toHaveLength(0);
    cards().forEach(card => expect(card.textContent).not.toMatch(/بیمه/));
  });

  it('one edit control per card, the same pencil in the same place', async () => {
    render(<SelectUser onSelect={jest.fn()} shouldShowMessengers={false} />);
    await act(async () => {});
    cards().forEach(card => {
      const buttons = within(card).getAllByRole('button');
      expect(buttons).toHaveLength(1);
      expect(buttons[0].getAttribute('aria-label')).toBe('ویرایش');
    });
  });

  it('the gap between cards is wider than the padding inside a card (proximity)', async () => {
    const { container } = render(<SelectUser onSelect={jest.fn()} shouldShowMessengers={false} />);
    await act(async () => {});
    const list = container.querySelector('[data-testid="select-user-list"]');
    expect(list).not.toBeNull();
    // cards pad p-4 (16px); the list spaces them 20px apart
    expect(list!.className).toMatch(/\bspace-y-5\b/);
  });
});

describe('select-patient step: the bottom block reads in one order (owner 2026-11-18: «texts poured at the bottom»)', () => {
  it('amount, its insurance right under it, the button, then the terms — the terms nowhere above', async () => {
    window.history.replaceState({}, '', '/booking/dr-test/');
    const { container } = render(<SelectUserWrapper onSubmit={jest.fn()} submitButtonText="ادامه" shouldShowMessengers={false} />);
    await act(async () => {});
    await act(async () => {});
    const footer = screen.getByTestId('select-step-footer');
    const order = [
      screen.getByTestId('select-step-payable'),
      screen.getByTestId('patient-insurance'),
      within(footer).getByRole('button', { name: 'ادامه' }),
      within(footer).getByText(/شرایط کلی استفاده/),
    ];
    order.forEach(el => expect(footer.contains(el)).toBe(true));
    for (let i = 1; i < order.length; i++) {
      // DOCUMENT_POSITION_FOLLOWING: each part comes after the one before it
      expect(order[i - 1].compareDocumentPosition(order[i]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    // the amount and its insurance share one group, apart from the button
    expect(order[0].parentElement).toBe(order[1].parentElement);
    expect(container.querySelectorAll('a[href="/home/rules/"]')).toHaveLength(1);
  });
});
