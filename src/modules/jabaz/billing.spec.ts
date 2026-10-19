jest.mock('@/modules/login/store/userInfo', () => ({ useUserInfoStore: jest.fn() }));

import { fetchHamdastSubscription, isRealBilling, toJabazSubscription } from './billing';
import { bookingLink } from './components/myTurnsCard/jabazTurnCard';
import type { JabazMembership } from './types';

describe('jabaz billing (Hamdast)', () => {
  it('is off until the app and plan keys are set, and then asks nothing', async () => {
    expect(isRealBilling()).toBe(false);
    await expect(fetchHamdastSubscription()).resolves.toBeNull();
  });

  it('reads an active Hamdast subscription whatever the date field is called', () => {
    expect(toJabazSubscription({ id: 7, started_at: '2026-10-19T08:00:00Z', expires_at: '2026-11-18T08:00:00Z' }, 49000)).toEqual({
      startedAt: '2026-10-19T08:00:00.000Z',
      endsAt: '2026-11-18T08:00:00.000Z',
      trackingCode: '7',
      pricePaid: 49000,
    });
    // no end date: one month from the start; epoch seconds work too
    const sub = toJabazSubscription({ receipt_id: 'r1', created_at: 1792396800 });
    expect(sub?.trackingCode).toBe('r1');
    expect(new Date(sub!.endsAt).getTime() - new Date(sub!.startedAt).getTime()).toBe(30 * 24 * 3600_000);
    expect(toJabazSubscription(null)).toBeNull();
  });
});

describe('«تأیید و دریافت نوبت» link', () => {
  const seat = (offer?: JabazMembership['offer'], centerId?: string): JabazMembership => ({
    doctor: { slug: 'دکتر-محمد-محمدی-125', name: 'محمد محمدی', centerId },
    joinedAt: '2026-10-19T08:00:00Z',
    position: 1,
    trackingCode: '1',
    status: 'offered',
    viaSubscription: false,
    offer,
  });

  it('opens the regular booking factor on «انتخاب بیمار» for a slot the service holds', () => {
    const link = bookingLink(seat({ visitAt: 'x', holdExpiresAt: 'y', centerId: 'c1', serviceId: 's1', requestCode: 'rc9' }, 'c0'));
    expect(link).toBe('/booking/دکتر-محمد-محمدی-125/?centerId=c1&serviceId=s1&timeId=rc9');
  });

  it('falls back to the doctor’s center, or to the plain booking page', () => {
    expect(bookingLink(seat({ visitAt: 'x', holdExpiresAt: 'y' }, 'c0'))).toBe('/booking/دکتر-محمد-محمدی-125/?centerId=c0');
    expect(bookingLink(seat(undefined))).toBe('/booking/دکتر-محمد-محمدی-125/');
  });
});
