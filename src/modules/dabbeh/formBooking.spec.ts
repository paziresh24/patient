jest.mock('./constants', () => ({ ...jest.requireActual('./constants'), DABBEH_API_URL: 'https://queue.test' }));

import { currentQueueRequestCode, isQueueSlot, reportFormBooking } from './formBooking';
import { readPendingBookings, savePendingBooking } from './pendingBooking';

const fetchMock = jest.fn();

beforeEach(() => {
  window.localStorage.clear();
  fetchMock.mockReset();
  global.fetch = fetchMock as unknown as typeof fetch;
  savePendingBooking({ offerId: 5, slug: 'دکتر-محمد-محمدی-125', centerId: 'c1', requestCode: 'rc-1', savedAt: new Date().toISOString() });
});

const reply = (body: unknown, status = 200) =>
  fetchMock.mockResolvedValueOnce({ ok: status < 400, status, json: async () => body, headers: { get: () => null } } as unknown as Response);

describe('the booking form on a slot the queue holds', () => {
  it('books with the code the queue holds now and remembers it', async () => {
    expect(isQueueSlot('rc-1')).toBe(true);
    expect(isQueueSlot('someone-else')).toBe(false);
    reply({ seats: [{ offer: { id: 5, request_code: 'rc-9' } }] });
    await expect(currentQueueRequestCode('rc-1')).resolves.toBe('rc-9');
    expect(readPendingBookings()[0].requestCode).toBe('rc-9');
  });

  it('keeps the code it has when the queue cannot be asked, or for a slot that is not the queue’s', async () => {
    fetchMock.mockRejectedValueOnce(new Error('down'));
    await expect(currentQueueRequestCode('rc-1')).resolves.toBe('rc-1');
    await expect(currentQueueRequestCode('other')).resolves.toBe('other');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('tells the service `booked` at once, with the book id kept if that call fails', async () => {
    reply({}, 503);
    await reportFormBooking('rc-1', 77);
    expect(String(fetchMock.mock.calls[0][0])).toContain('/v1/offers/5/booked');
    expect(readPendingBookings()[0].bookId).toBe('77');
  });
});
