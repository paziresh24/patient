import { act, renderHook } from '@testing-library/react';
import { FREE_TURN_FULL, FREE_TURN_NOT_OPEN_YET, MAX_RECHECKS } from '../functions/bookingOpening';
import { useBookingOpeningFlow } from './useBookingOpeningFlow';

const OPENS = '2026-11-13T08:00:00.000+03:30';
const samanFor = (open: boolean, next: string | null = OPENS) =>
  ({
    centers: [{ id: 'c1', availability_status: { booking_available: open, nearest_time_slot: null, nearest_available_time: next } }],
  } as any);

const TOO_MANY = 'متأسفانه در دقایق گذشته، درخواست های زیادی ارسال کرده‌اید';

type Props = Parameters<typeof useBookingOpeningFlow>[0];

const setup = (overrides: Partial<Props> = {}) => {
  const refetchSaman = jest.fn(async () => ({ data: samanFor(false) }));
  const onAdvance = jest.fn();
  const onBackToCountdown = jest.fn();
  const props: Props = {
    slug: 'dr-x',
    enabled: true,
    step: 'SELECT_TIME',
    fallbackCenterId: 'c1',
    refetchSaman,
    onAdvance,
    onBackToCountdown,
    random: () => 0,
    now: () => Date.now(),
    isVisible: () => true,
    ...overrides,
  };
  const hook = renderHook((p: Props) => useBookingOpeningFlow(p), { initialProps: props });
  return { ...hook, props, refetchSaman, onAdvance, onBackToCountdown };
};

const flush = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};

describe('useBookingOpeningFlow — after the one getFreeTurn', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    sessionStorage.clear();
  });
  afterEach(() => jest.useRealTimers());

  it('5100: «ظرفیت پر شد» with the next opening Saman announces — and no automatic retry', async () => {
    const { result, refetchSaman } = setup();
    let handled = false;
    act(() => {
      handled = result.current.handleFreeTurnError('ظرفیت تکمیل است', FREE_TURN_FULL, { centerId: 'c1', serviceId: 's1' });
    });
    expect(handled).toBe(true);
    expect(result.current.notice).toMatchObject({ kind: 'full', message: 'ظرفیت تکمیل است' });
    await act(flush);
    expect(refetchSaman).toHaveBeenCalledTimes(1);
    expect((result.current.notice as any).nextOpening).toBeTruthy();
    act(() => {
      jest.advanceTimersByTime(5 * 60_000);
    });
    // the notice stays, nothing asks getFreeTurn again
    expect(result.current.notice?.kind).toBe('full');
    expect(refetchSaman).toHaveBeenCalledTimes(1);
  });

  it('429 / no network: one retry after 10–30 s, then the page handles it as before', () => {
    const { result } = setup({ random: () => 0.5 });
    let handled = false;
    act(() => {
      handled = result.current.handleFreeTurnError(TOO_MANY, undefined);
    });
    expect(handled).toBe(true);
    const notice = result.current.notice as { kind: 'retry'; retryAt: number };
    expect(notice.kind).toBe('retry');
    expect(notice.retryAt - Date.now()).toBeGreaterThanOrEqual(10_000);
    expect(notice.retryAt - Date.now()).toBeLessThanOrEqual(30_000);
    act(() => {
      jest.advanceTimersByTime(notice.retryAt - Date.now() - 1);
    });
    expect(result.current.notice).not.toBeNull();
    act(() => {
      jest.advanceTimersByTime(1);
    });
    // the notice goes → SelectTimeUi mounts again → exactly one more getFreeTurn
    expect(result.current.notice).toBeNull();
    act(() => {
      handled = result.current.handleFreeTurnError(TOO_MANY, undefined);
    });
    expect(handled).toBe(false);
    expect(result.current.notice).toBeNull();
  });

  it('the retry delay covers the whole 10–30 s range', () => {
    for (const [random, delay] of [
      [0, 10_000],
      [0.9999999, 30_000],
    ] as const) {
      const { result } = setup({ random: () => random });
      act(() => void result.current.handleFreeTurnError(TOO_MANY, undefined));
      expect((result.current.notice as any).retryAt - Date.now()).toBe(delay);
    }
  });

  it('4600 «not open yet»: back to the countdown, looked at again after 10–20 s', async () => {
    const { result, onBackToCountdown, rerender, props, refetchSaman, onAdvance } = setup();
    act(
      () =>
        void result.current.handleFreeTurnError('نوبت‌دهی ساعت ۸ باز می‌شود', FREE_TURN_NOT_OPEN_YET, { centerId: 'c1', serviceId: 's1' }),
    );
    expect(onBackToCountdown).toHaveBeenCalledTimes(1);
    rerender({ ...props, step: 'SELECT_CENTER' });
    refetchSaman.mockResolvedValueOnce({ data: samanFor(true) });
    await act(async () => {
      jest.advanceTimersByTime(10_000);
      await flush();
    });
    expect(onAdvance).toHaveBeenCalledWith({ centerId: 'c1', serviceId: 's1' });
  });

  it('any other status is left to the page', () => {
    const { result } = setup();
    expect(result.current.handleFreeTurnError('خطا', 29)).toBe(false);
  });

  it('flag off: never handles anything', () => {
    const { result } = setup({ enabled: false });
    expect(result.current.handleFreeTurnError('x', FREE_TURN_FULL)).toBe(false);
    expect(result.current.handleFreeTurnError('x', undefined)).toBe(false);
    expect(result.current.target).toBeNull();
  });
});

describe('useBookingOpeningFlow — at fireAt', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    sessionStorage.clear();
  });
  afterEach(() => jest.useRealTimers());

  it('open and visible: straight to the time step of the kept center/service', async () => {
    const { result, refetchSaman, onAdvance } = setup({ step: 'SELECT_CENTER' });
    act(() => result.current.keepTarget({ centerId: 'c1', serviceId: 's9' }));
    expect(JSON.parse(sessionStorage.getItem('p24:open-target:dr-x')!)).toEqual({ centerId: 'c1', serviceId: 's9' });
    refetchSaman.mockResolvedValueOnce({ data: samanFor(true) });
    await act(async () => {
      result.current.onFire({ isLeader: true });
      await flush();
    });
    expect(onAdvance).toHaveBeenCalledWith({ centerId: 'c1', serviceId: 's9' });
  });

  it('a tab that does not act only refreshes: no automatic request, a button', async () => {
    const { result, refetchSaman, onAdvance } = setup({ step: 'SELECT_CENTER' });
    refetchSaman.mockResolvedValueOnce({ data: samanFor(true) });
    await act(async () => {
      result.current.onFire({ isLeader: false });
      await flush();
    });
    expect(onAdvance).not.toHaveBeenCalled();
    expect(result.current.phase).toBe('ready');
  });

  it(`still closed: ${MAX_RECHECKS} more looks 10–20 s apart, then a button`, async () => {
    const { result, refetchSaman, onAdvance } = setup({ step: 'SELECT_CENTER' });
    await act(async () => {
      result.current.onFire({ isLeader: true });
      await flush();
    });
    for (let i = 0; i < MAX_RECHECKS; i++) {
      await act(async () => {
        jest.advanceTimersByTime(20_000);
        await flush();
      });
    }
    expect(refetchSaman).toHaveBeenCalledTimes(1 + MAX_RECHECKS);
    expect(result.current.phase).toBe('manual');
    act(() => {
      jest.advanceTimersByTime(60_000);
    });
    expect(refetchSaman).toHaveBeenCalledTimes(1 + MAX_RECHECKS);
    expect(onAdvance).not.toHaveBeenCalled();
  });
});
