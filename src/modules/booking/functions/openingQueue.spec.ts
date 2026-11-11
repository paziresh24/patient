import { CENTERS } from '@/common/types/centers';
import {
  QUEUE_EARLY_CHOICE_MS,
  RESULT_SPREAD_MS,
  formatUntil,
  letOpeningCentersInEarly,
  openingQueuePhase,
  resultAskAt,
  tehranClock,
} from './openingQueue';

const window = {
  active: true,
  opens_at: '2026-11-14T04:30:00Z',
  closes_at: '2026-11-14T04:31:00Z',
  result_at: '2026-11-14T04:32:00Z',
};
const at = (iso: string) => Date.parse(iso);

describe('openingQueuePhase', () => {
  it('follows the window until this account has a ticket', () => {
    expect(openingQueuePhase({ window: null, now: at('2026-11-14T04:29:00Z') })).toBe('loading');
    expect(openingQueuePhase({ window, now: at('2026-11-14T04:29:59Z') })).toBe('before');
    expect(openingQueuePhase({ window, now: at('2026-11-14T04:30:00Z') })).toBe('open');
    expect(openingQueuePhase({ window, now: at('2026-11-14T04:30:59Z') })).toBe('open');
    expect(openingQueuePhase({ window, now: at('2026-11-14T04:31:00Z') })).toBe('closed');
  });

  it('the service saying closed wins over this device clock', () => {
    expect(openingQueuePhase({ window, closedByService: true, now: at('2026-11-14T04:30:10Z') })).toBe('closed');
  });

  it('a ticket decides, whatever the clock says', () => {
    const ticket = { ticket_id: 't1', patient: { id: '1', name: 'x' }, result_at: window.result_at };
    expect(openingQueuePhase({ window, ticket: { ...ticket, state: 'waiting' }, now: at('2026-11-14T04:31:30Z') })).toBe('waiting');
    expect(openingQueuePhase({ window, ticket: { ...ticket, state: 'booked' }, now: 0 })).toBe('booked');
    expect(openingQueuePhase({ window, ticket: { ...ticket, state: 'not_booked' }, now: 0 })).toBe('not_booked');
  });
});

describe('resultAskAt', () => {
  it('is after result_at, inside the spread, and the same on every call', () => {
    const resultAt = at(window.result_at);
    for (const id of ['a', 'ticket-1', 'ticket-2', '9f3c']) {
      const first = resultAskAt({ ticket_id: id, result_at: window.result_at });
      expect(first).toBeGreaterThanOrEqual(resultAt);
      expect(first).toBeLessThan(resultAt + RESULT_SPREAD_MS);
      expect(resultAskAt({ ticket_id: id, result_at: window.result_at })).toBe(first);
    }
  });
});

describe('formatting', () => {
  it('Tehran clock and the time left in Persian digits', () => {
    expect(tehranClock(window.opens_at)).toBe('۸:۰۰');
    expect(formatUntil(83_400)).toBe('۰۱:۲۴');
    expect(formatUntil(-5)).toBe('۰۰:۰۰');
  });
});

describe('letOpeningCentersInEarly', () => {
  const now = at('2026-11-14T04:00:00Z');
  const opening = (inMs: number) => [{ available_time: Math.floor((now + inMs) / 1000) }];

  it('opens an in-person center that opens within the hour, and nothing else', () => {
    const centers = [
      { id: '271', isAvailable: false, isDisable: false, freeturns_info: opening(30 * 60_000) },
      { id: '272', isAvailable: false, isDisable: false, freeturns_info: opening(QUEUE_EARLY_CHOICE_MS + 60_000) },
      { id: '273', isAvailable: false, isDisable: true, freeturns_info: opening(10 * 60_000) },
      { id: CENTERS.CONSULT, isAvailable: false, isDisable: false, freeturns_info: opening(10 * 60_000) },
      { id: '274', isAvailable: true, isDisable: false, freeturns_info: opening(-60_000) },
    ];
    const result = letOpeningCentersInEarly(centers, now);
    expect(result.map(center => center.isAvailable)).toEqual([true, false, false, false, true]);
    expect(letOpeningCentersInEarly([{ ...centers[0], freeturn: 'سه‌شنبه ساعت ۱۸:۰۰' }], now)[0].freeturn).toBeUndefined();
  });
});
