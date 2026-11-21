import { act, fireEvent, render, screen } from '@testing-library/react';
import { useEffect } from 'react';
import OpeningQueueProfile from './openingQueueProfile';

const push = jest.fn();
const handleOpenLoginModal = jest.fn();
const toastError = jest.fn();
let isLogin = true;
let queues: Record<string, any> = {};

jest.mock('next/router', () => ({ useRouter: () => ({ push }) }));
jest.mock('react-hot-toast', () => ({ toast: Object.assign(jest.fn(), { error: (...args: unknown[]) => toastError(...args) }) }));
jest.mock('@/common/hooks/useWebView', () => ({ __esModule: true, default: () => false }));
jest.mock('@/common/hooks/useApplication', () => ({ __esModule: true, default: () => false }));
jest.mock('@/modules/login/context/loginModal', () => ({ useLoginModalContext: () => ({ handleOpenLoginModal }) }));
jest.mock('@/modules/login/store/userInfo', () => ({
  useUserInfoStore: (pick: (state: any) => unknown) => pick({ isLogin, pending: false, info: {} }),
}));
jest.mock('@/common/apis/services/doctor/getDoctorCenterServices', () => ({
  // drprofile does not answer here: the box falls back to the services the profile already holds
  useDoctorCenterServices: () => ({ isSuccess: false, isError: true, data: undefined }),
}));
jest.mock('@/common/components/atom/modal', () => ({
  __esModule: true,
  default: ({ isOpen, title, children }: any) =>
    isOpen ? (
      <div data-testid="sheet" aria-label={title}>
        {children}
      </div>
    ) : null,
}));
jest.mock('../../views/selectUser/selectUser', () => ({
  __esModule: true,
  default: function SelectUserStub({ onSelect }: { onSelect: (user: any) => void }) {
    useEffect(() => onSelect({ id: 'u2', name: 'علی', family: 'رضایی', national_code: '0023456789' }), []);
    return <div data-testid="select-user" />;
  },
}));
jest.mock('./queueMarch', () => ({ __esModule: true, default: () => <div data-testid="march" /> }));
jest.mock('./resultMark', () => ({ __esModule: true, default: () => <div data-testid="mark" /> }));
jest.mock('../../hooks/useOpeningQueue', () => ({
  __esModule: true,
  QUEUE_ANY_SERVICE: 'any',
  default: ({ centerId }: { centerId: string }) => queues[centerId],
}));

const WINDOW = {
  active: true,
  opens_at: '2026-11-14T04:30:00Z', // 08:00 Tehran
  closes_at: '2026-11-14T04:31:00Z',
  result_at: '2026-11-14T04:32:00Z',
  next_opening: '2026-11-21T04:30:00Z',
};
const at = (seconds: number) => Date.parse(WINDOW.opens_at) + seconds * 1000;
const queue = (over: Record<string, unknown> = {}) => ({
  holdsTimeStep: true,
  release: jest.fn(),
  active: true,
  failed: false,
  retry: jest.fn(),
  window: WINDOW,
  ticket: null,
  phase: 'before',
  now: at(-60),
  entering: false,
  enter: jest.fn().mockResolvedValue({ ticket_id: 't', state: 'waiting' }),
  ...over,
});
const ticket = (id: string, over: Record<string, unknown> = {}) => ({
  ticket_id: id,
  state: 'waiting',
  patient: { id: 'u2', name: 'علی رضایی' },
  result_at: WINDOW.result_at,
  ...over,
});
const CENTER = {
  id: '200',
  user_center_id: 'uc-1',
  server_id: 1,
  name: 'مطب',
  services: [{ id: 's1', alias_title: 'ویزیت', can_booking: 1 }],
};
const usual = jest.fn((held: string[]) => (held.length ? null : <div data-testid="usual-card" />));
const draw = (centers: any[] = [CENTER], onRelease?: () => unknown) => (
  <OpeningQueueProfile slug="dr-a" centers={centers} onRelease={onRelease}>
    {usual}
  </OpeningQueueProfile>
);
const box = () => screen.queryByTestId('opening-queue-profile');

beforeAll(() => {
  // the sheet asks whether this is a phone (useModal → isMobileViewport); jsdom has no matchMedia
  window.matchMedia = ((query: string) => ({
    matches: true,
    media: query,
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
  })) as any;
});

beforeEach(() => {
  jest.clearAllMocks();
  isLogin = true;
  queues = {};
});

describe('the opening queue on the doctor profile', () => {
  it('no queue for the center: the usual in-person card, untouched', () => {
    queues = { '200': queue({ holdsTimeStep: false, active: false, window: { active: false }, phase: 'loading' }) };
    render(draw());
    expect(box()).toBeNull();
    expect(screen.getByTestId('usual-card')).toBeTruthy();
    expect(usual).toHaveBeenLastCalledWith([]);
  });

  it('before the opening: the countdown and a grey button stand in for the card', () => {
    queues = { '200': queue() };
    render(draw());
    expect(box()?.getAttribute('data-phase')).toBe('before');
    expect(screen.getByText(/ساعت ۸ شروع می‌شود/)).toBeTruthy();
    expect((screen.getByRole('button', { name: 'دریافت نوبت، ساعت ۸' }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByTestId('usual-card')).toBeNull();
    expect(usual).toHaveBeenLastCalledWith(['200']);
    expect(screen.queryByTestId('opening-queue-login')).toBeNull();
  });

  it('before the opening, not signed in: asked to sign in now, so the open minute is not spent on it', () => {
    isLogin = false;
    queues = { '200': queue() };
    render(draw());
    fireEvent.click(screen.getByTestId('opening-queue-login'));
    expect(handleOpenLoginModal).toHaveBeenCalledWith({ state: true });
  });

  it('open: the button asks who the turn is for, and that one press enters the queue', async () => {
    const q = queue({ phase: 'open', now: at(3) });
    queues = { '200': q };
    render(draw());
    expect(screen.queryByTestId('sheet')).toBeNull();
    fireEvent.click(screen.getByTestId('opening-queue-get'));
    expect(screen.getByTestId('sheet').getAttribute('aria-label')).toBe('نوبت برای چه کسی است؟');
    expect(screen.getByTestId('opening-queue-enter').textContent).toBe('ثبت در صف برای علی رضایی');
    await act(async () => {
      fireEvent.click(screen.getByTestId('opening-queue-enter'));
    });
    expect(q.enter).toHaveBeenCalledTimes(1);
    expect(q.enter).toHaveBeenCalledWith(expect.objectContaining({ id: 'u2' }), { isWebView: false, serviceId: 's1' });
    expect(push).not.toHaveBeenCalled();
  });

  it('open, not signed in: the press signs in first, and the sheet comes right after', () => {
    isLogin = false;
    queues = { '200': queue({ phase: 'open', now: at(3) }) };
    const view = render(draw());
    fireEvent.click(screen.getByTestId('opening-queue-get'));
    expect(screen.queryByTestId('sheet')).toBeNull();
    expect(handleOpenLoginModal).toHaveBeenCalledWith(expect.objectContaining({ state: true, postLogin: expect.any(Function) }));
    isLogin = true;
    act(() => handleOpenLoginModal.mock.calls[0][0].postLogin());
    view.rerender(draw());
    expect(screen.getByTestId('sheet')).toBeTruthy();
    expect(screen.getByTestId('select-user')).toBeTruthy();
  });

  it('a center with two services: the service is asked in the same sheet, and none is guessed', async () => {
    const q = queue({ phase: 'open', now: at(3) });
    queues = { '200': q };
    const services = [
      { id: 's1', alias_title: 'ویزیت', can_booking: 1 },
      { id: 's2', alias_title: 'آندوسکوپی', can_booking: 1 },
    ];
    render(draw([{ ...CENTER, services }]));
    fireEvent.click(screen.getByTestId('opening-queue-get'));
    expect(screen.getByTestId('opening-queue-services')).toBeTruthy();
    await act(async () => {
      fireEvent.click(screen.getByTestId('opening-queue-enter'));
    });
    expect(q.enter).not.toHaveBeenCalled();
    expect(toastError).toHaveBeenCalledWith('خدمت را انتخاب کنید.');
    fireEvent.click(screen.getByRole('button', { name: 'آندوسکوپی' }));
    await act(async () => {
      fireEvent.click(screen.getByTestId('opening-queue-enter'));
    });
    expect(q.enter).toHaveBeenCalledWith(expect.objectContaining({ id: 'u2' }), { isWebView: false, serviceId: 's2' });
  });

  it('a turn that comes while the patient waits goes straight to its receipt', () => {
    queues = { '200': queue({ phase: 'waiting', now: at(70), ticket: ticket('t-watch') }) };
    const view = render(draw());
    expect(screen.getByText('در صف هستید')).toBeTruthy();
    expect(screen.getByText('نوبت هنوز ثبت نشده')).toBeTruthy();
    queues = {
      '200': queue({
        phase: 'booked',
        now: at(122),
        ticket: ticket('t-watch', { state: 'booked', book: { book_id: 'b1', center_id: '200', ref_id: '4821', from: at(86_400) / 1000 } }),
      }),
    };
    view.rerender(draw());
    expect(push).toHaveBeenCalledWith('/receipt/200/b1');
    expect(screen.getByText('در حال رفتن به قبض نوبت…')).toBeTruthy();
  });

  it('a center that takes a payment first: the factor, not the receipt', () => {
    queues = { '200': queue({ phase: 'waiting', now: at(70), ticket: ticket('t-pay') }) };
    const view = render(draw());
    const book = { book_id: 'b2', center_id: '200', ref_id: null, from: at(86_400) / 1000, requires_payment: true };
    queues = { '200': queue({ phase: 'booked', now: at(122), ticket: ticket('t-pay', { state: 'booked', book }) }) };
    view.rerender(draw());
    expect(push).toHaveBeenCalledWith('/factor/200/b2');
  });

  it('coming back to a result that is already there: shown with a button, the page is not carried away', () => {
    const book = { book_id: 'b3', center_id: '200', ref_id: '4821', from: at(86_400) / 1000 };
    queues = { '200': queue({ active: false, phase: 'booked', now: at(600), ticket: ticket('t-late', { state: 'booked', book }) }) };
    render(draw());
    expect(push).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'مشاهدهٔ قبض نوبت' }));
    expect(push).toHaveBeenCalledWith('/receipt/200/b3');
  });

  it('entry is over and this account is not in: the queue at work, and no way in', () => {
    queues = { '200': queue({ phase: 'closed', now: at(75) }) };
    render(draw());
    expect(box()?.getAttribute('data-phase')).toBe('closed');
    expect(screen.getByText('صف بسته شد')).toBeTruthy();
    expect(screen.getByText(/دیگر نمی‌شود وارد صف شد/)).toBeTruthy();
    expect(screen.getByTestId('march')).toBeTruthy();
    expect(screen.queryByTestId('opening-queue-get')).toBeNull();
    expect(screen.queryByTestId('usual-card')).toBeNull();
  });

  it('no turn this time: said plainly, and the turns left are one press away', () => {
    const q = queue({
      phase: 'not_booked',
      now: at(125),
      ticket: ticket('t-no', { state: 'not_booked', next_opening: WINDOW.next_opening }),
    });
    queues = { '200': q };
    render(draw());
    expect(screen.getByText('این بار نوبتی برای علی رضایی ثبت نشد')).toBeTruthy();
    expect(screen.getByText(/نوبت‌دهی بعدی/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'دیدن نوبت‌های خالی مانده' }));
    expect(q.release).toHaveBeenCalledTimes(1);
  });

  it('a second center without a queue keeps its usual card while the first is in its queue', () => {
    queues = {
      '200': queue({ phase: 'open', now: at(3) }),
      '300': queue({ holdsTimeStep: false, active: false, window: { active: false }, phase: 'loading' }),
    };
    render(draw([CENTER, { ...CENTER, id: '300', name: 'درمانگاه' }]));
    expect(screen.getAllByTestId('opening-queue-profile')).toHaveLength(1);
    // with a second center the box says whose queue it is
    expect(screen.getByText('مطب')).toBeTruthy();
    expect(usual).toHaveBeenLastCalledWith(['200']);
  });

  it('the opening is over: Saman is asked again once, and the card comes back only with its answer', async () => {
    let answer: () => void = () => undefined;
    const onRelease = jest.fn(() => new Promise<void>(resolve => (answer = resolve)));
    queues = { '200': queue({ phase: 'closed', now: at(75) }) };
    const view = render(draw([CENTER], onRelease));
    expect(onRelease).not.toHaveBeenCalled();
    queues = { '200': queue({ holdsTimeStep: false, active: false, phase: 'closed', now: at(125) }) };
    view.rerender(draw([CENTER], onRelease));
    expect(onRelease).toHaveBeenCalledTimes(1);
    // what Saman said before the opening is stale: a skeleton until it has answered again
    expect(box()?.getAttribute('data-phase')).toBe('settling');
    expect(screen.queryByTestId('usual-card')).toBeNull();
    await act(async () => answer());
    expect(screen.getByTestId('usual-card')).toBeTruthy();
    view.rerender(draw([CENTER], onRelease));
    expect(onRelease).toHaveBeenCalledTimes(1);
  });
});
