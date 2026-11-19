jest.mock('@/common/apis/services/doctor/getDoctorCenterServices', () => ({ getDoctorCenterServices: jest.fn() }));
jest.mock('@/common/apis/services/booking/getFreeDays', () => ({ getFreeDays: jest.fn() }));
jest.mock('@/common/apis/services/booking/getFreeTurns', () => ({ getFreeTurns: jest.fn() }));
jest.mock('@/common/apis/services/booking/getFreeTurn', () => ({ getFreeTurn: jest.fn() }));

import { getFreeDays } from '@/common/apis/services/booking/getFreeDays';
import { getFreeTurn } from '@/common/apis/services/booking/getFreeTurn';
import { getFreeTurns } from '@/common/apis/services/booking/getFreeTurns';
import { getDoctorCenterServices } from '@/common/apis/services/doctor/getDoctorCenterServices';
import { firstRealTurn, realTurnApi } from './realTurn';

// Dr. Attaran, center «مرکز شهید مطهری شیراز», as read on nobat.sums.ac.ir on 2026-11-19 (Tehran 10:30):
// 30 آبان and 7 آذر are working days but full («تکمیل ظرفیت», status 32); the first free time is 14 آذر 08:40.
const NOW = 1_795_548_000;
const PAST_DAY = NOW - 30 * 86_400;
const D1 = NOW + 2 * 86_400;
const D2 = D1 + 7 * 86_400;
const D3 = D2 + 7 * 86_400;
const D4 = D3 + 7 * 86_400;
const FIRST_FREE = D3 + 8 * 3600 + 40 * 60;
const request = { slug: 'دکتر-میترا-عطاران-2', centerId: '4a94a926-94e2-11ea-be91-005056b09c11', userCenterId: '1eb20345-a15c-11f1-8fb9-005056af6285' };
const service = { can_booking: true, service: { id: '7bea44f4-74f6-11eb-a7cd-005056a794de', server_id: 61 } };

const mocked = <T extends (...args: any[]) => any>(fn: T) => fn as unknown as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  mocked(getDoctorCenterServices).mockResolvedValue([service]);
  mocked(getFreeDays).mockResolvedValue({ data: { status: 1, calendar: { turns: [PAST_DAY, D1, D2, D3, D4] } } });
  mocked(getFreeTurns).mockImplementation(async ({ date }: { date: string }) =>
    Number(date) === D3
      ? { data: { status: 1, result: [{ from: FIRST_FREE + 300 }, { from: FIRST_FREE }] } }
      : { data: { status: 32, result: null, message: 'عدم وجود نوبت خالی (تکمیل ظرفیت)' } },
  );
});

it('skips full working days and returns the first free time — read as the booking page reads it', async () => {
  expect(await firstRealTurn(request, NOW)).toEqual({ from: FIRST_FREE, serviceId: service.service.id });
  // days before today are not read; full days are read and passed over
  expect(mocked(getFreeTurns).mock.calls.map(([params]) => Number(params.date))).toEqual([D1, D2, D3]);
  expect(mocked(getFreeDays).mock.calls[0][0]).toEqual(
    expect.objectContaining({
      center_id: request.centerId,
      user_center_id: request.userCenterId,
      service_id: service.service.id,
      server_id: '61',
      return_type: 'calendar',
    }),
  );
});

it('never calls getFreeTurn (it holds a turn for the visitor)', async () => {
  await firstRealTurn(request, NOW);
  expect(getFreeTurn).not.toHaveBeenCalled();
});

it('Saman says bookable but the booking page has no free time (Dr. Jamshidian, center 362) → null', async () => {
  mocked(getFreeDays).mockResolvedValue({ data: { status: 1, calendar: { turns: null } } });
  expect(await firstRealTurn(request, NOW)).toBeNull();
  expect(getFreeTurns).not.toHaveBeenCalled();
});

it('only the first few working days are read (bounded load on the hospital system)', async () => {
  mocked(getFreeTurns).mockResolvedValue({ data: { status: 32, result: null } });
  expect(await firstRealTurn(request, NOW)).toBeNull();
  expect(getFreeTurns).toHaveBeenCalledTimes(3);
});

it('a free time already past today is not a turn', async () => {
  mocked(getFreeDays).mockResolvedValue({ data: { status: 1, calendar: { turns: [NOW - 3600] } } });
  mocked(getFreeTurns).mockResolvedValue({ data: { status: 1, result: [{ from: NOW - 60 }] } });
  expect(await firstRealTurn(request, NOW)).toBeNull();
});

it('a service that cannot be booked is not read; no user_center_id → not checked at all', async () => {
  mocked(getDoctorCenterServices).mockResolvedValue([{ ...service, can_booking: false }]);
  expect(await firstRealTurn(request, NOW)).toBeNull();
  expect(getFreeDays).not.toHaveBeenCalled();
  expect(await firstRealTurn({ ...request, userCenterId: undefined }, NOW)).toBeNull();
  expect(getDoctorCenterServices).toHaveBeenCalledTimes(1);
});

it('a failed free-days read is an error (the view reports turn_check_error), not «no turn»', async () => {
  mocked(getFreeDays).mockResolvedValue({ data: { status: 0, message: 'خطای اعتبارسنجی فرم' } });
  await expect(realTurnApi.days({ center_id: 'c', user_center_id: 'u', service_id: 's', server_id: '1' })).rejects.toThrow();
});
