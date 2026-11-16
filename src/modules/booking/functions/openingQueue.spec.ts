import { CENTERS } from '@/common/types/centers';
import {
  QUEUE_EARLY_CHOICE_MS,
  RESULT_RECALL_MS,
  RESULT_SPREAD_MS,
  formatEntryLength,
  formatLeft,
  formatUntil,
  letOpeningCentersInEarly,
  openingProgress,
  openingQueuePhase,
  progressBetween,
  queueBookingForm,
  queueHandoverAt,
  queueNeedsNationalCode,
  resultAskAt,
  resultStillRecallable,
  tehranClock,
  tehranClockShort,
  tehranDayAndClockShort,
  tehranDaysAway,
  tehranWaitDay,
  tehranWeekday,
  untilNextSecond,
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

describe('resultStillRecallable', () => {
  const over = { ...window, active: false };

  it('asks for the ticket again only after the result of an opening that is over, and only for an hour', () => {
    expect(resultStillRecallable(null, at('2026-11-14T04:33:00Z'))).toBe(false);
    expect(resultStillRecallable(window, at('2026-11-14T04:33:00Z'))).toBe(false);
    expect(resultStillRecallable(over, at('2026-11-14T04:31:59Z'))).toBe(false);
    expect(resultStillRecallable(over, at('2026-11-14T04:32:00Z'))).toBe(true);
    expect(resultStillRecallable(over, at('2026-11-14T04:32:00Z') + RESULT_RECALL_MS)).toBe(true);
    expect(resultStillRecallable(over, at('2026-11-14T04:32:01Z') + RESULT_RECALL_MS)).toBe(false);
    expect(resultStillRecallable({ ...over, result_at: 'x' }, at('2026-11-14T04:33:00Z'))).toBe(false);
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

describe('untilNextSecond', () => {
  it('lands just after the next whole second of the clock, wherever in the second it is read', () => {
    const opens = at(window.opens_at);
    expect(opens - 400 + untilNextSecond(opens - 400)).toBe(opens + 20);
    expect(opens + untilNextSecond(opens)).toBe(opens + 1020);
    expect(opens + 20 + untilNextSecond(opens + 20)).toBe(opens + 1020);
    expect(untilNextSecond(opens + 999)).toBe(21);
  });
});

describe('formatting', () => {
  it('Tehran clock and the time left in Persian digits', () => {
    expect(tehranClock(window.opens_at)).toBe('۸:۰۰');
    expect(formatUntil(83_400)).toBe('۰۱:۲۴');
    expect(formatUntil(-5)).toBe('۰۰:۰۰');
  });

  it('the time left in words', () => {
    expect(formatLeft(46_200)).toBe('۴۷ ثانیه');
    expect(formatLeft(120_000)).toBe('۲ دقیقه');
    expect(formatLeft(125_000)).toBe('۲ دقیقه و ۵ ثانیه');
    expect(formatLeft(-5)).toBe('۰ ثانیه');
  });

  it('a time as it is said in a sentence: a whole hour without its minutes', () => {
    expect(tehranClockShort(window.opens_at)).toBe('۸');
    expect(tehranClockShort(window.closes_at)).toBe('۸:۰۱');
    expect(tehranClockShort('2026-11-14T14:30:00Z')).toBe('۱۸');
    expect(tehranWeekday('2026-11-21T04:30:00Z')).toBe('شنبه');
    expect(tehranDayAndClockShort('2026-11-21T04:30:00Z')).toBe('شنبه ۳۰ آبان، ساعت ۸');
  });

  it('the day a wait ends, as it is said on the day the wait starts', () => {
    const now = at('2026-11-14T04:32:00Z'); // شنبه ۲۳ آبان، ۸:۰۲
    expect(tehranWaitDay(at('2026-11-14T12:30:00Z'), now)).toBeNull(); // later the same day
    expect(tehranWaitDay(at('2026-11-13T04:30:00Z'), now)).toBeNull();
    expect(tehranWaitDay(at('2026-11-15T04:30:00Z'), now)).toBe('فردا');
    expect(tehranWaitDay(at('2026-11-17T04:30:00Z'), now)).toBe('سه‌شنبه');
    expect(tehranWaitDay(at('2026-11-21T04:30:00Z'), now)).toBe('شنبهٔ هفتهٔ بعد');
    expect(tehranWaitDay(at('2026-11-28T04:30:00Z'), now)).toBe('شنبه ۷ آذر');
    expect(tehranWaitDay(NaN, now)).toBeNull();
    // the day turns at Tehran's midnight, not UTC's: 23:50 Tehran, the opening at 00:10 is «فردا»
    expect(tehranWaitDay(at('2026-11-14T20:40:00Z'), at('2026-11-14T20:20:00Z'))).toBe('فردا');
  });

  it('how far a day is, next to its date', () => {
    const now = at('2026-11-14T04:32:00Z'); // شنبه ۲۳ آبان، ۸:۰۲
    expect(tehranDaysAway(at('2026-11-14T14:30:00Z'), now)).toBe('امروز');
    expect(tehranDaysAway(at('2026-11-15T04:30:00Z'), now)).toBe('فردا');
    expect(tehranDaysAway(at('2026-11-17T14:30:00Z'), now)).toBe('۳ روز دیگر');
    expect(tehranDaysAway(at('2026-11-13T04:30:00Z'), now)).toBeNull();
    expect(tehranDaysAway(NaN, now)).toBeNull();
    // Tehran's midnight: 23:50 Tehran, 00:10 is «فردا»
    expect(tehranDaysAway(at('2026-11-14T20:40:00Z'), at('2026-11-14T20:20:00Z'))).toBe('فردا');
  });

  it('how long entry stays open', () => {
    expect(formatEntryLength(60_000)).toBe('یک دقیقه');
    expect(formatEntryLength(120_000)).toBe('۲ دقیقه');
    expect(formatEntryLength(90_000)).toBe('۱ دقیقه و ۳۰ ثانیه');
  });
});

describe('openingProgress', () => {
  it('is empty before entry opens, half when it closes and full at the result', () => {
    expect(openingProgress(window, at('2026-11-14T04:00:00Z'))).toBe(0);
    expect(openingProgress(window, at('2026-11-14T04:30:00Z'))).toBe(0);
    expect(openingProgress(window, at('2026-11-14T04:30:30Z'))).toBe(0.25);
    expect(openingProgress(window, at('2026-11-14T04:31:00Z'))).toBe(0.5);
    expect(openingProgress(window, at('2026-11-14T04:31:30Z'))).toBe(0.75);
    expect(openingProgress(window, at('2026-11-14T04:32:00Z'))).toBe(1);
    expect(openingProgress(window, at('2026-11-14T05:00:00Z'))).toBe(1);
  });

  it('a window with a broken time never gives a number outside 0 to 1', () => {
    expect(progressBetween(5, NaN, 10)).toBe(0);
    expect(progressBetween(15, NaN, 10)).toBe(1);
    expect(progressBetween(5, 10, 10)).toBe(0);
    const broken = openingProgress({ ...window, result_at: 'x' }, at('2026-11-14T04:30:30Z'));
    expect(broken).toBeGreaterThanOrEqual(0);
    expect(broken).toBeLessThanOrEqual(1);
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

describe('queueHandoverAt', () => {
  it('spreads the pages that wait on «closed» over a few seconds after result_at, the same moment for one browser', () => {
    const resultAt = at(window.result_at);
    const browsers = ['t-1', 't-2', 't-3', 't-4', 't-5', 't-6', 't-7', 't-8'].map(key => queueHandoverAt(resultAt, key));
    for (const when of browsers) {
      expect(when).toBeGreaterThanOrEqual(resultAt + 1_000);
      expect(when).toBeLessThan(resultAt + 1_000 + RESULT_SPREAD_MS);
    }
    expect(new Set(browsers).size).toBeGreaterThan(4);
    expect(queueHandoverAt(resultAt, 't-1')).toBe(browsers[0]);
  });
});

describe('queueNeedsNationalCode', () => {
  it('as the queue service: a ten-digit national code, unless foreign', () => {
    expect(queueNeedsNationalCode({ id: 7, name: 'مهدی', national_code: '0555555555' })).toBe(false);
    expect(queueNeedsNationalCode({ id: 7, name: 'مهدی' })).toBe(true);
    expect(queueNeedsNationalCode({ id: 7, name: 'مهدی', national_code: '' })).toBe(true);
    expect(queueNeedsNationalCode({ id: 7, name: 'مهدی', national_code: '12345' })).toBe(true);
    // the account says foreign with a boolean, a family member with «1»; «0» is not foreign
    expect(queueNeedsNationalCode({ id: 7, name: 'محمد', is_foreigner: true })).toBe(false);
    expect(queueNeedsNationalCode({ id: 8, name: 'زهرا', is_foreigner: '1' })).toBe(false);
    expect(queueNeedsNationalCode({ id: 8, name: 'زهرا', is_foreigner: '0' })).toBe(true);
    // nobody chosen yet: nothing to say
    expect(queueNeedsNationalCode({})).toBe(false);
    expect(queueNeedsNationalCode(undefined)).toBe(false);
  });
});

describe('queueBookingForm', () => {
  const person = {
    id: 7,
    name: 'سارا',
    family: 'احمدی',
    national_code: '0012345678',
    cell: '9121234567',
    gender: 'female',
    is_foreigner: false,
    insurance_id: 3,
    username: 'x',
    image: 'https://img',
    is_doctor: false,
  };

  it('is the form «ثبت نوبت» sends: names as first/last, cell with its 0, the person id as selected_user_id', () => {
    expect(queueBookingForm(person, { isWebView: false })).toEqual({
      is_webview: 0,
      first_name: 'سارا',
      last_name: 'احمدی',
      gender: 'female',
      cell: '09121234567',
      selected_user_id: 7,
      national_code: '0012345678',
      insurance_id: 3,
    });
  });

  it('no cell: the country prefix of the page; insurance -1 is none; a foreigner is «true» as the page sends it', () => {
    const form = queueBookingForm({ ...person, cell: '', insurance_id: -1, is_foreigner: true, national_code: '' }, { isWebView: true });
    expect(form.cell_country_prefix).toBe(1);
    expect(form.cell).toBeUndefined();
    expect(form.insurance_id).toBeUndefined();
    expect(form.is_foreigner).toBe('true');
    expect(form.is_webview).toBe(1);
    expect(form.national_code).toBeUndefined();
  });

  it('a patient from the list: its cell keeps one 0 and its «0» stays «0» (not foreign)', () => {
    const relative = {
      id: 9,
      name: 'محمود',
      family: 'نوری',
      cell: '09352223344',
      national_code: '0033445566',
      is_foreigner: '0',
      gender: 'male',
    };
    const form = queueBookingForm(relative, { isWebView: false });
    expect(form.cell).toBe('09352223344');
    expect(form.is_foreigner).toBe('0');
    expect(form.selected_user_id).toBe(9);
    expect(queueBookingForm({ ...relative, is_foreigner: '1' }, { isWebView: false }).is_foreigner).toBe('1');
  });
});
