jest.mock('./constants', () => ({ ...jest.requireActual('./constants'), DABBEH_API_URL: 'https://queue.test' }));

import { QUEUE_CALL_TIMEOUT_MS, QueueApiError, queueApi, releaseAtFrom, toMembership, type ServerSeat } from './api';
import { resetServerClock, serverNow } from './functions/serverClock';

type FetchInit = Parameters<typeof fetch>[1];

describe('queue service calls', () => {
  afterEach(() => {
    jest.useRealTimers();
    resetServerClock();
  });

  it('give up after the timeout instead of hanging', async () => {
    jest.useFakeTimers();
    global.fetch = jest.fn(
      (_url: string, init?: FetchInit) =>
        new Promise((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('aborted')))),
    ) as unknown as typeof fetch;
    const seats = queueApi.mySeats();
    jest.advanceTimersByTime(QUEUE_CALL_TIMEOUT_MS);
    await expect(seats).rejects.toMatchObject({ status: 0, code: 'timeout' });
    await expect(seats).rejects.toBeInstanceOf(QueueApiError);
  });

  it('send `booked` with keepalive (the page is already moving on) and read the service clock', async () => {
    const ahead = 4 * 60_000;
    const fetchMock = jest.fn(async () => ({
      ok: true,
      status: 200,
      headers: { get: (name: string) => (name === 'date' ? new Date(Date.now() + ahead).toUTCString() : null) },
      json: async () => ({ booked: true }),
    }));
    global.fetch = fetchMock as unknown as typeof fetch;
    await queueApi.booked(5, 'b1');
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, FetchInit];
    expect(url).toBe('https://queue.test/v1/offers/5/booked/');
    expect(init).toMatchObject({ method: 'POST', keepalive: true, credentials: 'include' });
    expect(Math.abs(serverNow() - Date.now() - ahead)).toBeLessThan(1_600);
  });

  it('a slot without a time keeps none (the screens show the clinic’s wording, not the deadline)', () => {
    const seat: ServerSeat = {
      seat_id: 1,
      slug: 's',
      queue_id: 1,
      position: 1,
      status: 'offered',
      tracking_code: '1',
      joined_at: '',
      offer: {
        id: 5,
        request_code: 'rc',
        visit_at: null,
        visit_label: 'فردا ساعت ۱۰:۲۰',
        hold_expires_at: '2026-10-20T06:50:00.000Z',
        center_id: 'c1',
        service_id: 's1',
        server_id: '1',
        user_center_id: 'uc1',
      },
    };
    expect(toMembership(seat, { slug: 's', name: 'x' }).offer).toMatchObject({ visitAt: undefined, visitLabel: 'فردا ساعت ۱۰:۲۰' });
  });
});

describe('seat doctor details from the service', () => {
  const base: ServerSeat = {
    seat_id: 1,
    slug: 'دکتر-محمد-محمدی-125',
    queue_id: 1,
    position: 2,
    status: 'waiting',
    tracking_code: '12345678',
    joined_at: '2026-10-22T08:00:00Z',
    offer: null,
  };

  it('take the name, office and release clock from the service, keeping what the device knew', () => {
    const seat = { ...base, doctor: { name: 'محمد محمدی', center_name: 'توسعه دهندگان پذیرش24 - همدست' }, center_id: 'c1', release_time: '07:45' };
    const { doctor } = toMembership(seat, { slug: base.slug, name: 'محمد محمدی 125', avatar: 'a.png', expertise: 'قلب' });
    expect(doctor).toMatchObject({ name: 'محمد محمدی', centerName: 'توسعه دهندگان پذیرش24 - همدست', centerId: 'c1', avatar: 'a.png', expertise: 'قلب' });
    expect(new Date(doctor.releaseAt!).toISOString().slice(11, 16)).toBe('04:15'); // 07:45 Tehran = 04:15 UTC
  });

  it('fall back to what the device knew when the service has nothing', () => {
    const known = { slug: base.slug, name: 'محمد محمدی', centerName: 'مطب', releaseAt: '2026-10-23T04:15:00.000Z' };
    expect(toMembership({ ...base, doctor: { name: null, center_name: null } }, known).doctor).toMatchObject(known);
    expect(toMembership(base, known).doctor).toMatchObject(known);
  });

  it('read only real clocks, as today in Tehran', () => {
    const noon = Date.parse('2026-10-22T09:00:00Z'); // 12:30 in Tehran
    expect(releaseAtFrom('07:45', noon)).toBe('2026-10-22T04:15:00.000Z');
    expect(releaseAtFrom('7:05', noon)).toBe('2026-10-22T03:35:00.000Z');
    expect(releaseAtFrom('23:30', Date.parse('2026-10-22T21:00:00Z'))).toBe('2026-10-23T20:00:00.000Z'); // already the 23rd in Tehran
    expect(releaseAtFrom('25:00', noon)).toBeNull();
    expect(releaseAtFrom(null, noon)).toBeNull();
  });
});
