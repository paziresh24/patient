jest.mock('@/modules/login/store/userInfo', () => ({ useUserInfoStore: jest.fn() }));
jest.mock('@/common/apis/services/booking/book', () => ({ book: jest.fn() }));
jest.mock('./constants', () => ({ ...jest.requireActual('./constants'), DABBEH_API_URL: 'https://queue.test' }));

import { book } from '@/common/apis/services/booking/book';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import type { ServerSeat } from './api';
import { readPendingBookings, savePendingBooking } from './pendingBooking';
import {
  canBookDirectly,
  confirmQueueOffer,
  doctorFromSlug,
  forgetOtherAccount,
  holdEnded,
  joinQueue,
  leaveQueue,
  passQueueOffer,
  reconcileBookings,
  syncQueueSeats,
} from './queue';
import { useDabbehStore } from './store/dabbehStore';
import type { DabbehDoctor } from './types';

const SLUG = 'دکتر-محمد-محمدی-125';
const doctor: DabbehDoctor = { slug: SLUG, name: 'محمد محمدی', expertise: 'پزشک عمومی', avatar: '/a.png' };
const user = { id: 'u1', name: 'سارا', family: 'احمدی', cell: '9120000000', national_code: '0012345678' };
const formUrl = () => '/booking/form/';

const serverSeat = (over: Partial<ServerSeat> = {}): ServerSeat => ({
  seat_id: 11,
  slug: SLUG,
  queue_id: 1,
  position: 3,
  status: 'waiting',
  tracking_code: 'BQ-1',
  joined_at: '2026-10-19T08:00:00.000Z',
  offer: null,
  ...over,
});

const offered = (requestCode = 'rc-1', visitAt = '2026-10-20T06:50:00.000Z') =>
  serverSeat({
    status: 'offered',
    position: 1,
    offer: {
      id: 5,
      request_code: requestCode,
      visit_at: visitAt,
      visit_label: null,
      hold_expires_at: '2026-10-19T08:20:00.000Z',
      center_id: 'c1',
      service_id: 's1',
      server_id: '1',
      user_center_id: 'uc1',
    },
  });

/** Answers fetch calls in order; each is [status, body]. */
const fetchMock = jest.fn();
const answer = (...replies: Array<[number, unknown]>) => {
  for (const [status, body] of replies)
    fetchMock.mockResolvedValueOnce({ ok: status < 400, status, json: async () => body } as Response);
};
const calls = () => fetchMock.mock.calls.map(([url, init]) => `${init?.method ?? 'GET'} ${String(url).replace('https://queue.test', '').replace(/\/$/, '')}`);
const bookMock = book as jest.Mock;

/**
 * What the service answers to the fresh seat reads of «تأیید و دریافت نوبت» (GET /v1/me/seats), in order,
 * apart from the queue of `answer`; empty = those reads go to `answer` like any other call.
 */
let seatReads: ServerSeat[][] = [];
const readsSeatsNow = (...reads: ServerSeat[][]) => {
  seatReads = reads;
};

beforeEach(() => {
  fetchMock.mockReset();
  bookMock.mockReset();
  seatReads = [];
  global.fetch = jest.fn((url: string, init?: { method?: string }) => {
    if ((init?.method ?? 'GET') === 'GET' && String(url).includes('/v1/me/seats') && seatReads.length) {
      const seats = seatReads.shift();
      return Promise.resolve({ ok: true, status: 200, json: async () => ({ seats }) } as Response);
    }
    return fetchMock(url, init);
  }) as unknown as typeof fetch;
  window.localStorage.clear();
  useDabbehStore.getState().reset();
  useDabbehStore.getState().setDraft(doctor);
});

const seatInStore = () => useDabbehStore.getState().memberships[SLUG];

describe('queue service mode', () => {
  it('joins on the service with the login cookie and keeps the doctor the patient joined from', async () => {
    answer([200, { seat: serverSeat() }]);
    const membership = await joinQueue({ viaSubscription: false });
    expect(calls()).toEqual([`POST /v1/queues/${encodeURIComponent(SLUG)}/seats`]);
    expect(fetchMock.mock.calls[0][1].credentials).toBe('include');
    expect(membership).toMatchObject({ doctor, position: 3, trackingCode: 'BQ-1', seatId: 11, status: 'waiting' });
    expect(seatInStore().doctor.avatar).toBe('/a.png');
    // paying created the subscription the screens show
    expect(useDabbehStore.getState().subscription).not.toBeNull();
  });

  it('joins for the person picked in the sheet («نوبت به نام») — only when this same account picked them', async () => {
    const userStore = useUserInfoStore as unknown as { getState?: () => unknown };
    userStore.getState = () => ({ info: { id: 'u1' } });
    try {
      useDabbehStore.getState().setDraft(doctor, { id: 'p9', name: 'زهرا محمدی' }, 'u1');
      answer([200, { seat: serverSeat({ patient: { id: 'p9', name: 'زهرا محمدی' } }) }]);
      const membership = await joinQueue({ viaSubscription: true });
      expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ patient: { id: 'p9', name: 'زهرا محمدی' } });
      expect(membership?.patient).toEqual({ id: 'p9', name: 'زهرا محمدی' });

      // picked while another account was signed in on this phone: not sent (the service books for the owner)
      useDabbehStore.getState().reset();
      useDabbehStore.getState().setDraft(doctor, { id: 'p9', name: 'زهرا محمدی' }, 'someone-else');
      answer([200, { seat: serverSeat() }]);
      await joinQueue({ viaSubscription: true });
      expect(fetchMock.mock.calls[1][1].body).toBeUndefined();
      expect(seatInStore().patient).toBeUndefined();
    } finally {
      delete userStore.getState;
    }
  });

  it('does not seat the patient when the service refuses (no subscription)', async () => {
    answer([402, { code: 'subscription_required', message: 'اشتراک فعال ندارید.' }]);
    await expect(joinQueue({ viaSubscription: true })).rejects.toMatchObject({ status: 402, message: 'اشتراک فعال ندارید.' });
    expect(seatInStore()).toBeUndefined();
  });

  it('takes the service seats as they are: other devices, gone seats, non-rollout doctors', async () => {
    useDabbehStore.setState({ memberships: { gone: { ...(await joinedSeat()), doctor: { slug: 'gone', name: 'x' } } } });
    answer([200, { seats: [offered(), serverSeat({ slug: 'دکتر-دیگر-9', seat_id: 12 })] }]);
    await syncQueueSeats();
    const memberships = useDabbehStore.getState().memberships;
    expect(Object.keys(memberships)).toEqual([SLUG]);
    expect(memberships[SLUG]).toMatchObject({ status: 'offered', position: 1, offer: { id: 5, requestCode: 'rc-1', serverId: '1', userCenterId: 'uc1' } });
  });

  it('a sync that started before a change on this device does not undo it', async () => {
    let release: (value: unknown) => void = () => undefined;
    fetchMock.mockReturnValueOnce(new Promise(resolve => (release = resolve)));
    const sync = syncQueueSeats();
    answer([200, { seat: serverSeat() }]);
    await joinQueue({ viaSubscription: false });
    release({ ok: true, status: 200, json: async () => ({ seats: [] }) });
    await sync;
    expect(seatInStore()).toBeDefined();
  });

  it('names a doctor joined on another device from the profile address', () => {
    expect(doctorFromSlug(encodeURIComponent(SLUG)).name).toBe('محمد محمدی');
  });

  it('passes the offer on the service and shows the new place', async () => {
    await syncSeatsWith();
    answer([200, { seat: serverSeat({ position: 7 }) }]);
    await passQueueOffer(seatInStore());
    expect(calls().pop()).toBe('POST /v1/offers/5/pass');
    expect(seatInStore()).toMatchObject({ status: 'waiting', position: 7, offer: undefined });
  });

  it('keeps the seat when leaving fails, removes it when the service agrees', async () => {
    answer([200, { seat: serverSeat() }]);
    await joinQueue({ viaSubscription: false });
    answer([503, { message: 'down' }]);
    await expect(leaveQueue(SLUG)).rejects.toThrow('down');
    expect(seatInStore()).toBeDefined();
    answer([200, { left: true }]);
    await leaveQueue(SLUG);
    expect(seatInStore()).toBeUndefined();
  });
});

describe('«تأیید و دریافت نوبت» in «نوبت‌های من»', () => {
  const confirm = () => confirmQueueOffer(seatInStore(), user, { formUrl, isWebView: false });
  // by default the service still holds the same slot under the same code
  beforeEach(() => readsSeatsNow([offered()], [offered()]));

  it('books with the code the service holds now, renewed since the page loaded', async () => {
    await syncSeatsWith(offered());
    readsSeatsNow([offered('rc-7')]);
    bookMock.mockResolvedValueOnce({ data: { status: 1, book_info: { id: 'b70' }, payment: {} } });
    answer([200, { booked: true }]);
    await expect(confirm()).resolves.toEqual({ kind: 'done', url: '/receipt/c1/b70' });
    expect(bookMock.mock.calls[0][0].request_code).toBe('rc-7');
  });

  it('booked in the second the service took the slot again: same time with the new code, no refresh', async () => {
    await syncSeatsWith(offered());
    readsSeatsNow([offered()], [offered('rc-8')]);
    bookMock
      .mockResolvedValueOnce({ data: { status: 300, message: 'expired' } })
      .mockResolvedValueOnce({ data: { status: 1, book_info: { id: 'b71' }, payment: {} } });
    answer([200, { booked: true }]);
    await expect(confirm()).resolves.toEqual({ kind: 'done', url: '/receipt/c1/b71' });
    expect(bookMock.mock.calls[1][0].request_code).toBe('rc-8');
    expect(calls()).not.toContain('POST /v1/offers/5/refresh');
  });

  it('the held time changed before confirming: shown again, never booked unseen', async () => {
    await syncSeatsWith(offered());
    readsSeatsNow([offered('rc-3', '2026-10-21T05:00:00.000Z')]);
    await expect(confirm()).resolves.toMatchObject({ kind: 'changed' });
    expect(bookMock).not.toHaveBeenCalled();
  });

  it('no slot held any more: says so, books nothing', async () => {
    await syncSeatsWith(offered());
    readsSeatsNow([serverSeat({ position: 1 })]);
    await expect(confirm()).resolves.toMatchObject({ kind: 'gone' });
    expect(bookMock).not.toHaveBeenCalled();
  });

  it('books the held slot in the patient’s own name and tells the service', async () => {
    await syncSeatsWith(offered());
    bookMock.mockResolvedValueOnce({ data: { status: 1, book_info: { id: 'b77' }, payment: { reqiure_payment: '0' } } });
    answer([200, { booked: true }]);
    await expect(confirm()).resolves.toEqual({ kind: 'done', url: '/receipt/c1/b77' });
    expect(bookMock).toHaveBeenCalledWith(
      expect.objectContaining({
        request_code: 'rc-1',
        center_id: 'c1',
        server_id: '1',
        user_center_id: 'uc1',
        first_name: 'سارا',
        last_name: 'احمدی',
        cell: '09120000000',
        national_code: '0012345678',
        selected_user_id: 'u1',
      }),
    );
    expect(calls().pop()).toBe('POST /v1/offers/5/booked');
    expect(JSON.parse(fetchMock.mock.calls.at(-1)[1].body)).toEqual({ book_id: 'b77' });
    expect(seatInStore()).toBeUndefined();
    // the page moved on at once; once the service answered, nothing is left to retry
    await flush();
    expect(readPendingBookings()).toEqual([]);
  });

  it('`booked` does not hold the page: kept as pending, retried later until the service answers', async () => {
    await syncSeatsWith(offered());
    bookMock.mockResolvedValueOnce({ data: { status: 1, book_info: { id: 'b81' }, payment: {} } });
    let answerBooked: (value: unknown) => void = () => undefined;
    // (the sync above was answered by the seat reads: drop its unused reply)
    fetchMock.mockReset();
    fetchMock.mockReturnValueOnce(new Promise(resolve => (answerBooked = resolve)));
    await expect(confirm()).resolves.toEqual({ kind: 'done', url: '/receipt/c1/b81' });
    expect(readPendingBookings()).toMatchObject([{ offerId: 5, bookId: 'b81', centerId: 'c1', visitAt: '2026-10-20T06:50:00.000Z' }]);
    answerBooked({ ok: false, status: 503, json: async () => ({}) });
    await flush();
    expect(readPendingBookings()).toHaveLength(1);
    // the next sync (or visit of «نوبت‌های من») tries again
    answer([200, { booked: true }]);
    await reconcileBookings();
    expect(calls().pop()).toBe('POST /v1/offers/5/booked');
    expect(readPendingBookings()).toEqual([]);
  });

  it('a visit that needs payment without a gateway address goes to the receipt, never to /undefined', async () => {
    const elsewhere = offered();
    elsewhere.offer!.server_id = '2';
    await syncSeatsWith(elsewhere);
    readsSeatsNow([elsewhere]);
    bookMock.mockResolvedValueOnce({ data: { status: 1, book_info: { id: 'b82' }, payment: { reqiure_payment: '1' } } });
    answer([200, { booked: true }]);
    await expect(confirm()).resolves.toEqual({ kind: 'done', url: '/receipt/c1/b82' });
  });

  it('a visit that needs payment continues in the site’s own factor', async () => {
    await syncSeatsWith(offered());
    bookMock.mockResolvedValueOnce({ data: { status: 1, book_info: { id: 'b78' }, payment: { reqiure_payment: '1', redirect_url: 'https://pay' } } });
    answer([200, { booked: true }]);
    await expect(confirm()).resolves.toEqual({ kind: 'done', url: '/factor/c1/b78' });
  });

  it('the booking stands even if the service cannot be told', async () => {
    await syncSeatsWith(offered());
    bookMock.mockResolvedValueOnce({ data: { status: 1, book_info: { id: 'b79' }, payment: {} } });
    answer([503, {}]);
    await expect(confirm()).resolves.toEqual({ kind: 'done', url: '/receipt/c1/b79' });
  });

  it('clinic hold lapsed, the same time held again: booked at once', async () => {
    await syncSeatsWith(offered());
    bookMock
      .mockResolvedValueOnce({ data: { status: 300, message: 'expired' } })
      .mockResolvedValueOnce({ data: { status: 1, book_info: { id: 'b80' }, payment: {} } });
    answer([200, { seat: offered('rc-2') }], [200, { booked: true }]);
    await expect(confirm()).resolves.toEqual({ kind: 'done', url: '/receipt/c1/b80' });
    expect(bookMock.mock.calls[1][0].request_code).toBe('rc-2');
    expect(calls().slice(1)).toEqual(['POST /v1/offers/5/refresh', 'POST /v1/offers/5/booked']);
  });

  it('clinic hold lapsed and only another time is free: never booked unseen', async () => {
    await syncSeatsWith(offered());
    bookMock.mockResolvedValueOnce({ data: { status: 300 } });
    answer([200, { seat: offered('rc-3', '2026-10-21T05:00:00.000Z') }]);
    await expect(confirm()).resolves.toMatchObject({ kind: 'changed' });
    expect(bookMock).toHaveBeenCalledTimes(1);
    expect(seatInStore().offer).toMatchObject({ requestCode: 'rc-3', visitAt: '2026-10-21T05:00:00.000Z' });
  });

  it('clinic hold lapsed and nothing is free: says so, keeps the seat', async () => {
    await syncSeatsWith(offered());
    bookMock.mockResolvedValueOnce({ data: { status: 300 } });
    answer([409, { code: 'no_free_slot', message: 'این نوبت دیگر خالی نیست.' }], [200, { seats: [serverSeat({ position: 1 })] }]);
    await expect(confirm()).resolves.toEqual({ kind: 'gone', message: 'این نوبت دیگر خالی نیست.' });
  });

  it('the service has no seat any more (left or ended elsewhere): nothing is booked with the old code', async () => {
    await syncSeatsWith(offered());
    readsSeatsNow([]);
    await expect(confirm()).resolves.toMatchObject({ kind: 'gone' });
    expect(bookMock).not.toHaveBeenCalled();
  });

  it('whatever else the clinic asks goes to the regular form on the same slot', async () => {
    await syncSeatsWith(offered());
    bookMock.mockResolvedValueOnce({ data: { status: 12, message: 'بیمه را انتخاب کنید.' } });
    await expect(confirm()).resolves.toEqual({ kind: 'form', url: '/booking/form/', message: 'بیمه را انتخاب کنید.' });
    expect(seatInStore()).toBeDefined();
  });

  it('missing details of the patient: the regular form, nothing booked', async () => {
    await syncSeatsWith(offered());
    await expect(confirmQueueOffer(seatInStore(), { ...user, national_code: '' }, { formUrl, isWebView: false })).resolves.toEqual({
      kind: 'form',
      url: '/booking/form/',
      message: undefined,
    });
    expect(bookMock).not.toHaveBeenCalled();
    expect(canBookDirectly({ ...user, is_foreigner: true })).toBe(false);
    expect(canBookDirectly(user)).toBe(true);
    // a saved person's list answers '0' / '1': '0' is not foreign
    expect(canBookDirectly({ ...user, is_foreigner: '0' } as never)).toBe(true);
    expect(canBookDirectly({ ...user, is_foreigner: '1' } as never)).toBe(false);
    // the form books it without the queue knowing: remembered for «نوبت‌های من»
    expect(readPendingBookings()).toMatchObject([{ offerId: 5, slug: SLUG, centerId: 'c1', visitAt: '2026-10-20T06:50:00.000Z', requestCode: 'rc-1' }]);
  });
});

describe('a held slot booked through the regular form', () => {
  // 2026-10-20T06:50:00Z, as «نوبت‌های من» lists it (unix seconds)
  const FROM = Date.parse('2026-10-20T06:50:00.000Z') / 1000;

  it('found in «نوبت‌های من» (same center, same time): the service hears `booked`, the seat ends', async () => {
    await syncSeatsWith(offered());
    answer([200, { booked: true }]);
    await reconcileBookings([
      { book_id: 'other', center: { id: 'c1' }, from: FROM + 3600 },
      { book_id: 'b90', center: { id: 'c1' }, from: FROM },
    ]);
    expect(calls().pop()).toBe('POST /v1/offers/5/booked');
    expect(JSON.parse(fetchMock.mock.calls.at(-1)[1].body)).toEqual({ book_id: 'b90' });
    expect(seatInStore()).toBeUndefined();
  });

  it('a pending record is matched even after the seat left the screen', async () => {
    savePendingBooking({ offerId: 9, slug: SLUG, centerId: 'c1', visitAt: '2026-10-20T06:50:00.000Z', savedAt: new Date().toISOString() });
    answer([200, { booked: true }]);
    await reconcileBookings([{ book_id: 'b91', center_id: 'c1', from: FROM }]);
    expect(calls()).toEqual(['POST /v1/offers/9/booked']);
    expect(readPendingBookings()).toEqual([]);
  });

  it('nothing in the list for that slot: nothing is told, the record waits', async () => {
    await syncSeatsWith(offered());
    savePendingBooking({ offerId: 9, slug: SLUG, centerId: 'c1', visitAt: '2026-10-20T06:50:00.000Z', savedAt: new Date().toISOString() });
    const before = fetchMock.mock.calls.length;
    await reconcileBookings([{ book_id: 'b92', center_id: 'c2', from: FROM }]);
    expect(fetchMock.mock.calls.length).toBe(before);
    expect(readPendingBookings()).toHaveLength(1);
    expect(seatInStore().status).toBe('offered');
  });
});

describe('hold countdown and shared phones', () => {
  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  it('a hold ends once per offer, keeping the service’s last place until the next sync', async () => {
    await syncSeatsWith(offered());
    jest.useFakeTimers();
    const seat = seatInStore();
    expect(holdEnded(seat)).toBe(true);
    expect(seatInStore()).toMatchObject({ status: 'missed', position: 1, offer: undefined });
    // a sync that still shows the same offer held does not end it again
    expect(holdEnded(seat)).toBe(false);
  });

  it('signed out: the seats leave the device, the slots waiting for `booked` stay (only their account can report them)', async () => {
    await syncSeatsWith(offered());
    savePendingBooking({ offerId: 5, slug: SLUG, centerId: 'c1', savedAt: new Date().toISOString() });
    expect(forgetOtherAccount(null)).toBe(true);
    expect(useDabbehStore.getState().memberships).toEqual({});
    expect(readPendingBookings()).toMatchObject([{ offerId: 5 }]);
  });
});

function flush() {
  return new Promise(resolve => setTimeout(resolve, 0));
}

async function syncSeatsWith(seat: ServerSeat = offered()) {
  answer([200, { seats: [seat] }]);
  await syncQueueSeats();
}

async function joinedSeat() {
  answer([200, { seat: serverSeat() }]);
  const membership = await joinQueue({ viaSubscription: false });
  return membership!;
}
