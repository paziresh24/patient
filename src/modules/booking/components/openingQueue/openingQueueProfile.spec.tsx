import { act, fireEvent, render, screen } from '@testing-library/react';
import { useEffect } from 'react';
import OpeningQueueProfile from './openingQueueProfile';

const push = jest.fn();
const handleOpenLoginModal = jest.fn();
const toastError = jest.fn();
let isLogin = true;
let accountId: string | undefined;
let queues: Record<string, any> = {};

jest.mock('next/router', () => ({ useRouter: () => ({ push }) }));
const sendFeedback = jest.fn(async (_ticketId: string, score: number) => score);
jest.mock('@/common/apis/services/booking/openingQueue', () => ({
  sendOpeningQueueFeedback: (ticketId: string, score: number) => sendFeedback(ticketId, score),
}));
jest.mock('react-hot-toast', () => ({ toast: Object.assign(jest.fn(), { error: (...args: unknown[]) => toastError(...args) }) }));
jest.mock('@/common/hooks/useWebView', () => ({ __esModule: true, default: () => false }));
jest.mock('@/common/hooks/useApplication', () => ({ __esModule: true, default: () => false }));
jest.mock('@/modules/login/context/loginModal', () => ({ useLoginModalContext: () => ({ handleOpenLoginModal }) }));
jest.mock('@/modules/login/store/userInfo', () => ({
  useUserInfoStore: (pick: (state: any) => unknown) => pick({ isLogin, pending: false, info: { id: accountId } }),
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
  <OpeningQueueProfile slug="dr-a" centers={centers} onRelease={onRelease} substitute={<div data-testid="substitute" />}>
    {usual}
  </OpeningQueueProfile>
);
const box = () => screen.queryByTestId('opening-queue-profile');
const getTurn = () => screen.getByRole('button', { name: 'دریافت نوبت' }) as HTMLButtonElement;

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
  accountId = undefined;
  queues = {};
});

describe('the opening of an in-person center on the doctor profile', () => {
  it('no opening for the center: the usual in-person card, untouched', () => {
    queues = { '200': queue({ holdsTimeStep: false, active: false, window: { active: false }, phase: 'loading' }) };
    render(draw());
    expect(box()).toBeNull();
    expect(screen.getByTestId('usual-card')).toBeTruthy();
    expect(usual).toHaveBeenLastCalledWith([]);
  });

  it('before the opening: when the turns are announced, how it goes, and a grey button, in the profile card', () => {
    queues = { '200': queue() };
    render(draw());
    expect(box()?.getAttribute('data-phase')).toBe('before');
    expect(screen.getByText('نوبت اینترنتی و مراجعه حضوری')).toBeTruthy();
    expect(box()?.textContent).toContain('زمان اعلام نوبت‌های جدید: امروز ساعت ۸:۰۰');
    expect(screen.getByText('ثبت درخواست از ۸:۰۰ تا ۸:۰۱ انجام می‌شود و نتیجه ساعت ۸:۰۲ اعلام خواهد شد.')).toBeTruthy();
    expect(screen.getByText('تا شروع نوبت‌دهی')).toBeTruthy();
    expect(getTurn().disabled).toBe(true);
    expect(screen.queryByTestId('usual-card')).toBeNull();
    expect(usual).toHaveBeenLastCalledWith(['200']);
    expect(screen.queryByTestId('opening-queue-login')).toBeNull();
  });

  it('nowhere does the card call this a queue', () => {
    const book = { book_id: 'b0', center_id: '200', ref_id: '4821', from: at(86_400) / 1000 };
    const phases = [
      queue(),
      queue({ phase: 'open', now: at(3) }),
      queue({
        phase: 'waiting',
        now: at(70),
        ticket: ticket('t-words', { result_at: WINDOW.result_at }),
        window: { ...WINDOW, result_sms: true },
      }),
      queue({ phase: 'closed', now: at(75) }),
      queue({ phase: 'not_booked', now: at(125), ticket: ticket('t-words-2', { state: 'not_booked' }) }),
      queue({ active: false, phase: 'booked', now: at(600), ticket: ticket('t-words-3', { state: 'booked', book }) }),
    ];
    for (const q of phases) {
      queues = { '200': q };
      const view = render(draw());
      // «صفحه» is a page, not a queue
      expect(view.container.textContent).not.toMatch(/صف(?!حه)/);
      view.unmount();
    }
  });

  it('before the opening, not signed in: asked to sign in now, so the open minute is not spent on it', () => {
    isLogin = false;
    queues = { '200': queue() };
    render(draw());
    expect(screen.getByTestId('opening-queue-login').textContent).toBe('ورود به حساب کاربری');
    fireEvent.click(screen.getByTestId('opening-queue-login'));
    expect(handleOpenLoginModal).toHaveBeenCalledWith({ state: true });
  });

  it('open: the button asks who the turn is for, and «ثبت درخواست نوبت» there registers the request', async () => {
    const q = queue({ phase: 'open', now: at(3) });
    queues = { '200': q };
    render(draw());
    expect(screen.getByText('نوبت‌دهی پزشک شروع شد')).toBeTruthy();
    expect(screen.getByText('امکان ثبت درخواست تا ساعت ۸:۰۱ فعال است.')).toBeTruthy();
    expect(screen.queryByTestId('sheet')).toBeNull();
    fireEvent.click(getTurn());
    expect(screen.getByTestId('sheet').getAttribute('aria-label')).toBe('انتخاب مراجعه‌کننده');
    expect(screen.getByTestId('opening-queue-enter').textContent).toBe('ثبت درخواست نوبت');
    await act(async () => {
      fireEvent.click(screen.getByTestId('opening-queue-enter'));
    });
    expect(q.enter).toHaveBeenCalledTimes(1);
    expect(q.enter).toHaveBeenCalledWith(expect.objectContaining({ id: 'u2' }), { isWebView: false, serviceId: 's1' });
    expect(push).not.toHaveBeenCalled();
  });

  it('a long list of sub-users scrolls in its own box, and «ثبت درخواست نوبت» stays outside it, on screen', () => {
    queues = { '200': queue({ phase: 'open', now: at(3) }) };
    render(draw());
    fireEvent.click(getTurn());
    const list = screen.getByTestId('opening-queue-who-list');
    expect(list.contains(screen.getByTestId('select-user'))).toBe(true);
    expect(list.className).toMatch(/max-h-\[45dvh\]/);
    expect(list.className).toMatch(/overflow-y-auto/);
    expect(list.contains(screen.getByTestId('opening-queue-enter'))).toBe(false);
  });

  it('open, not signed in: the press signs in first, and the sheet comes right after', () => {
    isLogin = false;
    queues = { '200': queue({ phase: 'open', now: at(3) }) };
    const view = render(draw());
    fireEvent.click(getTurn());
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
    fireEvent.click(getTurn());
    expect(screen.getByTestId('opening-queue-services')).toBeTruthy();
    await act(async () => {
      fireEvent.click(screen.getByTestId('opening-queue-enter'));
    });
    expect(q.enter).not.toHaveBeenCalled();
    expect(toastError).toHaveBeenCalledWith('لطفاً خدمت مورد نظر خود را انتخاب کنید');
    fireEvent.click(screen.getByRole('button', { name: 'آندوسکوپی' }));
    await act(async () => {
      fireEvent.click(screen.getByTestId('opening-queue-enter'));
    });
    expect(q.enter).toHaveBeenCalledWith(expect.objectContaining({ id: 'u2' }), { isWebView: false, serviceId: 's2' });
  });

  it('a «ارجاع» (referral) service is not offered: with one service left, it is entered with that one', async () => {
    const q = queue({ phase: 'open', now: at(3) });
    queues = { '200': q };
    const services = [
      { id: 's1', alias_title: 'جراح ارتوپد', can_booking: 1 },
      { id: 's2', alias_title: 'ارتوپدی ارجاع', can_booking: 1 },
    ];
    render(draw([{ ...CENTER, services }]));
    fireEvent.click(getTurn());
    expect(screen.queryByTestId('opening-queue-services')).toBeNull();
    expect(screen.queryByText('ارتوپدی ارجاع')).toBeNull();
    await act(async () => {
      fireEvent.click(screen.getByTestId('opening-queue-enter'));
    });
    expect(q.enter).toHaveBeenCalledWith(expect.objectContaining({ id: 'u2' }), { isWebView: false, serviceId: 's1' });
  });

  it('a request the service does not take is explained in the page’s own words, not the service’s', async () => {
    const q = queue({
      phase: 'open',
      now: at(3),
      enter: jest.fn().mockRejectedValue({ response: { status: 409, data: { code: 'duplicate', message: 'متن سرویس' } } }),
    });
    queues = { '200': q };
    render(draw());
    fireEvent.click(getTurn());
    await act(async () => {
      fireEvent.click(screen.getByTestId('opening-queue-enter'));
    });
    expect(toastError).toHaveBeenCalledWith('برای این مراجعه‌کننده قبلاً درخواست نوبت ثبت شده است.');
  });

  it('the request is registered: said so, with whose it is and when and how the result comes', () => {
    queues = { '200': queue({ phase: 'waiting', now: at(70), ticket: ticket('t-wait'), window: { ...WINDOW, result_sms: true } }) };
    const view = render(draw());
    expect(screen.getByText('درخواست نوبت شما ثبت شد')).toBeTruthy();
    expect(screen.getByText('برای علی رضایی')).toBeTruthy();
    expect(screen.getByText('تا اعلام نتیجه')).toBeTruthy();
    expect(screen.getByText('نتیجهٔ درخواست شما ساعت ۸:۰۲ در همین صفحه اعلام و از طریق پیامک نیز ارسال می‌شود.')).toBeTruthy();
    // the SMS is promised only when the service says it sends one
    queues = { '200': queue({ phase: 'waiting', now: at(70), ticket: ticket('t-wait') }) };
    view.rerender(draw());
    expect(screen.getByText('نتیجهٔ درخواست شما ساعت ۸:۰۲ در همین صفحه اعلام می‌شود.')).toBeTruthy();
    // past the result time, waiting only because the doctor's turns have not come: said so, not a bare spinner
    queues = { '200': queue({ phase: 'waiting', now: at(200), ticket: { ...ticket('t-wait'), awaiting_release: true }, window: { ...WINDOW, result_sms: true } }) };
    view.rerender(draw());
    expect(screen.getByText('نوبت‌های پزشک هنوز در سامانهٔ مرکز باز نشده است. تا ۱۰ دقیقه منتظر می‌مانیم و نتیجه را همین‌جا اعلام و پیامک می‌کنیم.')).toBeTruthy();
  });

  it('a turn that comes while the patient waits goes straight to its receipt', () => {
    queues = { '200': queue({ phase: 'waiting', now: at(70), ticket: ticket('t-watch') }) };
    const view = render(draw());
    queues = {
      '200': queue({
        phase: 'booked',
        now: at(122),
        ticket: ticket('t-watch', { state: 'booked', book: { book_id: 'b1', center_id: '200', ref_id: '4821', from: at(86_400) / 1000 } }),
      }),
    };
    view.rerender(draw());
    // the receipt carries the ticket: it asks the one-line question there
    expect(push).toHaveBeenCalledWith('/receipt/200/b1?oq=t-watch');
    expect(screen.getByText('نوبت شما با موفقیت ثبت شد')).toBeTruthy();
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
    expect(box()?.textContent).toContain('کد پیگیری: ۴۸۲۱');
    fireEvent.click(screen.getByRole('button', { name: 'مشاهده قبض نوبت' }));
    expect(push).toHaveBeenCalledWith('/receipt/200/b3?oq=t-late');
  });

  it('registering is over and this account is not in: said so, and no button to get a turn', () => {
    queues = { '200': queue({ phase: 'closed', now: at(75) }) };
    render(draw());
    expect(box()?.getAttribute('data-phase')).toBe('closed');
    expect(screen.getByText('زمان ثبت درخواست نوبت به پایان رسیده است.')).toBeTruthy();
    expect(screen.getByText('در صورت باقی ماندن نوبت خالی، ساعت ۸:۰۲ در همین صفحه نمایش داده می‌شود.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'دریافت نوبت' })).toBeNull();
    expect(screen.queryByTestId('usual-card')).toBeNull();
  });

  it('no turn: why, when new turns are announced, what helps next time, and a substitute doctor', () => {
    const none = ticket('t-no', { state: 'not_booked', next_opening: WINDOW.next_opening });
    queues = { '200': queue({ phase: 'not_booked', now: at(125), ticket: none }) };
    const view = render(draw());
    expect(screen.getByText('این بار موفق به دریافت نوبت نشدید')).toBeTruthy();
    // the turn was asked for someone else of the account: named
    expect(screen.getByText('برای علی رضایی')).toBeTruthy();
    expect(screen.getByText('تعداد درخواست‌ها بیشتر از نوبت‌های پزشک بود.')).toBeTruthy();
    expect(screen.getByText('در نوبت‌دهی بعدی این پزشک، درخواست شما با اولویت بررسی می‌شود.')).toBeTruthy();
    expect(box()?.textContent).toContain('زمان اعلام نوبت‌های جدید: شنبه ۳۰ آبان، ساعت ۸:۰۰');
    expect(screen.getByText('هرچه درخواست زودتر ثبت شود، احتمال دریافت نوبت بیشتر است.')).toBeTruthy();
    expect(screen.getByTestId('substitute')).toBeTruthy();
    // asked for the account's own owner: no name needed
    accountId = 'u2';
    view.rerender(draw());
    expect(screen.queryByText('برای علی رضایی')).toBeNull();
  });

  it('under the result, once: «how was it?» with three answers; the first answer is kept, then thanks', async () => {
    const none = ticket('t-no', { state: 'not_booked', next_opening: WINDOW.next_opening });
    queues = { '200': queue({ phase: 'not_booked', now: at(125), ticket: none }) };
    const view = render(draw());
    expect(screen.getByText('این روش نوبت‌دهی چطور بود؟')).toBeTruthy();
    // «بد» first asks what was wrong (optional), then sends
    fireEvent.click(screen.getByRole('button', { name: 'بد' }));
    expect(sendFeedback).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'ثبت نظر' }));
    });
    expect(sendFeedback).toHaveBeenCalledWith('t-no', 1);
    expect(screen.getByText('نظر شما ثبت شد.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'خوب' })).toBeNull();
    // already answered (another device, a reload): not asked again
    view.unmount();
    queues = { '200': queue({ phase: 'not_booked', now: at(125), ticket: { ...none, feedback: 3 } }) };
    render(draw());
    expect(screen.queryByText('این روش نوبت‌دهی چطور بود؟')).toBeNull();
  });

  it('no turn because of our side: said plainly, first in line next time, no «register earlier»', () => {
    const none = ticket('t-no', { state: 'not_booked', reason_kind: 'ours', next_opening: WINDOW.next_opening });
    queues = { '200': queue({ phase: 'not_booked', now: at(125), ticket: none }) };
    render(draw());
    expect(screen.getByText('به‌دلیل مشکلی از سمت ما، نوبت برای شما ثبت نشد.')).toBeTruthy();
    expect(screen.getByText('در نوبت‌دهی بعدی این پزشک، درخواست شما پیش از بقیه بررسی می‌شود.')).toBeTruthy();
    expect(screen.queryByText('تعداد درخواست‌ها بیشتر از نوبت‌های پزشک بود.')).toBeNull();
    expect(screen.queryByText('هرچه درخواست زودتر ثبت شود، احتمال دریافت نوبت بیشتر است.')).toBeNull();
  });

  it('no turn for the patient’s own reason: no priority promised', () => {
    const none = ticket('t-no', { state: 'not_booked', reason_kind: 'patient' });
    queues = { '200': queue({ phase: 'not_booked', now: at(125), ticket: none }) };
    render(draw());
    expect(box()?.textContent).toContain('سامانهٔ پزشک نوبت را برای این مراجعه‌کننده ثبت نکرد');
    expect(box()?.textContent).not.toContain('اولویت');
  });

  it('a second center without an opening keeps its usual card while the first is in its own', () => {
    queues = {
      '200': queue({ phase: 'open', now: at(3) }),
      '300': queue({ holdsTimeStep: false, active: false, window: { active: false }, phase: 'loading' }),
    };
    render(draw([CENTER, { ...CENTER, id: '300', name: 'درمانگاه' }]));
    expect(screen.getAllByTestId('opening-queue-profile')).toHaveLength(1);
    // with a second center the card says whose opening it is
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
