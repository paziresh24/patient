import { act, renderHook } from '@testing-library/react';
import { FIRE_JITTER_MS, fireAtStorageKey, formatOpeningCountdown, getOrCreateFireAt } from '../functions/bookingOpening';
import { resetServerClock } from '@/modules/dabbeh/functions/serverClock';
import { useBookingOpening } from './useBookingOpening';

const mockServerDate = jest.fn();
jest.mock('@/common/apis/services/booking/samanDoctorAvailabilityStatus', () => ({
  readSamanServerDate: () => mockServerDate(),
}));

const SLUG = 'دکتر-تست';
const T0 = Date.parse('2026-11-12T07:50:00+03:30');
const OPENS = '2026-11-12T08:00:00.000+03:30';
const OPENS_MS = Date.parse(OPENS);

const saman = (centers: Array<{ id: string; open: boolean; at?: string | null }>) =>
  ({
    in_person_availability: { booking_available: false, nearest_time_slot: null, nearest_available_time: null },
    online_visit_availability: { booking_available: false, nearest_time_slot: null, nearest_available_time: null },
    centers: centers.map(c => ({
      id: c.id,
      availability_status: {
        booking_available: c.open,
        nearest_time_slot: null,
        nearest_available_time: c.at === undefined ? OPENS : c.at,
      },
    })),
  } as any);

describe('getOrCreateFireAt', () => {
  beforeEach(() => localStorage.clear());

  it('fireAt = opensAt + 0..20 s, both ends included', () => {
    expect(getOrCreateFireAt('a', OPENS_MS, { random: () => 0 })).toBe(OPENS_MS);
    localStorage.clear();
    expect(getOrCreateFireAt('a', OPENS_MS, { random: () => 0.9999999 })).toBe(OPENS_MS + FIRE_JITTER_MS);
    for (let i = 0; i < 200; i++) {
      localStorage.clear();
      const fireAt = getOrCreateFireAt('a', OPENS_MS);
      expect(fireAt).toBeGreaterThanOrEqual(OPENS_MS);
      expect(fireAt).toBeLessThanOrEqual(OPENS_MS + FIRE_JITTER_MS);
    }
  });

  it('is kept under p24:open:<slug>:<opensAt>: a reload gets the same moment, not a new draw', () => {
    const first = getOrCreateFireAt(SLUG, OPENS_MS, { random: () => 0.75 });
    expect(localStorage.getItem(`p24:open:${SLUG}:${OPENS_MS}`)).toBe(String(first));
    expect(getOrCreateFireAt(SLUG, OPENS_MS, { random: () => 0 })).toBe(first);
  });

  it('a stored value outside the window is drawn again; past openings of the doctor are dropped', () => {
    localStorage.setItem(fireAtStorageKey(SLUG, OPENS_MS), String(OPENS_MS - 1));
    const old = fireAtStorageKey(SLUG, OPENS_MS - 24 * 3600_000);
    localStorage.setItem(old, '1');
    expect(getOrCreateFireAt(SLUG, OPENS_MS, { random: () => 0.5, now: OPENS_MS })).toBe(OPENS_MS + 10_000);
    expect(localStorage.getItem(old)).toBeNull();
  });

  it('formats the time left', () => {
    expect(formatOpeningCountdown(5 * 60_000 + 23_000)).toBe('۰۵:۲۳');
    expect(formatOpeningCountdown(-1)).toBe('۰۰:۰۰');
  });
});

describe('useBookingOpening', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(T0);
    localStorage.clear();
    resetServerClock();
    mockServerDate.mockReturnValue(null);
    jest.spyOn(Math, 'random').mockReturnValue(0.5); // fireAt = opensAt + 10 s
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  const render = (props: Partial<Parameters<typeof useBookingOpening>[0]> = {}) =>
    renderHook((p: Parameters<typeof useBookingOpening>[0]) => useBookingOpening(p), {
      initialProps: {
        slug: SLUG,
        samanData: saman([{ id: 'c1', open: false }]),
        centerId: 'c1',
        enabled: true,
        scope: 'booking',
        ...props,
      },
    });

  it('{opensAt, isOpen, msLeft, fireAt} from the center Saman reports closed', () => {
    const { result } = render();
    expect(result.current).toMatchObject({
      opensAt: OPENS_MS,
      isOpen: false,
      msLeft: 10 * 60_000,
      fireAt: OPENS_MS + 10_000,
      inWindow: true,
    });
  });

  it('counts by the server clock (Saman Date header), not the device clock', () => {
    // the server is 30 s ahead of this device
    mockServerDate.mockReturnValue({ date: new Date(T0 + 30_000).toUTCString(), sentAt: T0 - 100, receivedAt: T0 + 100 });
    const { result } = render();
    act(() => {
      jest.advanceTimersByTime(1000);
    });
    expect(result.current.msLeft).toBeGreaterThanOrEqual(10 * 60_000 - 31_500);
    expect(result.current.msLeft).toBeLessThanOrEqual(10 * 60_000 - 30_000);
  });

  it('no Date header exposed: the device clock', () => {
    const { result } = render();
    expect(result.current.msLeft).toBe(OPENS_MS - T0);
  });

  it('fires once at fireAt in the acting tab, and a reload keeps the same fireAt', () => {
    const onFire = jest.fn();
    const { result, unmount } = render({ onFire });
    const { fireAt } = result.current;
    act(() => {
      jest.advanceTimersByTime(OPENS_MS + 9_000 - T0);
    });
    expect(onFire).not.toHaveBeenCalled();
    act(() => {
      jest.advanceTimersByTime(1_000);
    });
    expect(onFire).toHaveBeenCalledTimes(1);
    expect(onFire).toHaveBeenCalledWith({ isLeader: true });
    act(() => {
      jest.advanceTimersByTime(30_000);
    });
    expect(onFire).toHaveBeenCalledTimes(1);
    unmount();
    (Math.random as jest.Mock).mockReturnValue(0);
    expect(render().result.current.fireAt).toBe(fireAt);
  });

  it('flag off: nothing — no fireAt, no storage', () => {
    const { result } = render({ enabled: false });
    expect(result.current).toMatchObject({ opensAt: null, fireAt: null, msLeft: null, inWindow: false });
    expect(localStorage.length).toBe(0);
  });

  it('more than an hour away: not in the window yet', () => {
    jest.setSystemTime(OPENS_MS - 2 * 3600_000);
    expect(render().result.current.inWindow).toBe(false);
  });

  it('only one tab acts (lock fallback without navigator.locks): the other only refreshes, later', () => {
    const first = jest.fn();
    const second = jest.fn();
    render({ onFire: first });
    render({ onFire: second });
    act(() => {
      jest.advanceTimersByTime(OPENS_MS + 10_000 - T0);
    });
    expect(first).toHaveBeenCalledWith({ isLeader: true });
    expect(second).not.toHaveBeenCalled();
    act(() => {
      jest.advanceTimersByTime(5_000);
    });
    expect(second).toHaveBeenCalledWith({ isLeader: false });
  });

  it('Saman turning open before fireAt keeps the announced opening (the request still waits for fireAt)', () => {
    const onFire = jest.fn();
    const { result, rerender } = render({ onFire });
    act(() => {
      jest.advanceTimersByTime(OPENS_MS + 1_000 - T0);
    });
    rerender({
      slug: SLUG,
      samanData: saman([{ id: 'c1', open: true, at: null }]),
      centerId: 'c1',
      enabled: true,
      scope: 'booking',
      onFire,
    });
    expect(result.current).toMatchObject({ isOpen: true, opensAt: OPENS_MS, fireAt: OPENS_MS + 10_000 });
    expect(onFire).not.toHaveBeenCalled();
    act(() => {
      jest.advanceTimersByTime(9_000);
    });
    expect(onFire).toHaveBeenCalledTimes(1);
  });
});
