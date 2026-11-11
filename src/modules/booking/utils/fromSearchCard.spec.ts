import { backToSearchAfterSheet, cameFromSearchCard, clearFromSearchCard, leaveFullDoctor, markFromSearchCard } from './fromSearchCard';

afterEach(() => {
  clearFromSearchCard();
  window.history.replaceState(null, '', '/');
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('booking reached from the search card (owner 2026-11-11: full doctor → back to search, not the profile)', () => {
  it('only the doctor the card sent there, encoded or not, for half an hour', () => {
    const t = 1_800_000_000_000;
    expect(cameFromSearchCard('دکتر-الف', t)).toBe(false);
    markFromSearchCard('دکتر-الف', t);
    expect(cameFromSearchCard('دکتر-الف', t + 1000)).toBe(true);
    expect(cameFromSearchCard(encodeURIComponent('دکتر-الف'), t + 1000)).toBe(true);
    expect(cameFromSearchCard('دکتر-ب', t + 1000)).toBe(false);
    expect(cameFromSearchCard('دکتر-الف', t + 31 * 60 * 1000)).toBe(false);
    expect(cameFromSearchCard(undefined, t)).toBe(false);
  });

  it('nothing survives a full page load (memory only): a booking link opened anew keeps the profile', () => {
    markFromSearchCard('دکتر-الف');
    jest.isolateModules(() => {
      const fresh = require('./fromSearchCard');
      expect(fresh.cameFromSearchCard('دکتر-الف')).toBe(false);
    });
    expect(window.sessionStorage.length).toBe(0);
    expect(window.localStorage.length).toBe(0);
  });

  it('goes back only once the closing sheet left the top entry (phone), at once without one (desktop)', () => {
    jest.useFakeTimers();
    const back = jest.spyOn(window.history, 'back').mockImplementation(() => undefined);
    backToSearchAfterSheet(jest.fn());
    expect(back).toHaveBeenCalledTimes(1);
    back.mockClear();
    window.history.pushState({ __p24sheets: 1 }, '', '/booking/x/?centerId=1&sheets=booking-5');
    backToSearchAfterSheet(jest.fn());
    jest.advanceTimersByTime(200);
    expect(back).not.toHaveBeenCalled();
    window.history.replaceState({ __N: true }, '', '/booking/x/?centerId=1');
    jest.advanceTimersByTime(60);
    expect(back).toHaveBeenCalledTimes(1);
  });

  it('a stale «sheets=» left in the address (reload) does not hold it: only the live sheet entry does', () => {
    jest.useFakeTimers();
    const back = jest.spyOn(window.history, 'back').mockImplementation(() => undefined);
    window.history.replaceState({ __N: true }, '', '/booking/x/?sheets=booking-5');
    backToSearchAfterSheet(jest.fn());
    expect(back).toHaveBeenCalledTimes(1);
  });

  it('Back that does not leave the page (no earlier entry): the profile, never a stranded visitor', () => {
    jest.useFakeTimers();
    jest.spyOn(window.history, 'back').mockImplementation(() => undefined); // nothing to go back to
    const toProfile = jest.fn();
    backToSearchAfterSheet(toProfile);
    jest.advanceTimersByTime(700);
    expect(toProfile).toHaveBeenCalledTimes(1);
  });

  it('never stuck on the sheet entry: goes back after ~1s anyway', () => {
    jest.useFakeTimers();
    const back = jest.spyOn(window.history, 'back').mockImplementation(() => undefined);
    window.history.pushState({ __p24sheets: 1 }, '', '/booking/x/?sheets=booking-5');
    backToSearchAfterSheet(jest.fn());
    jest.advanceTimersByTime(1100);
    expect(back).toHaveBeenCalledTimes(1);
  });
});

describe('closing «نوبت پزشک پر شده است» (the booking page sheet)', () => {
  it('from the search card: back to the results, never the profile (once)', () => {
    const back = jest.spyOn(window.history, 'back').mockImplementation(() => undefined);
    const toProfile = jest.fn();
    markFromSearchCard('دکتر-الف');
    leaveFullDoctor('دکتر-الف', toProfile);
    expect(back).toHaveBeenCalledTimes(1);
    expect(toProfile).not.toHaveBeenCalled();
    expect(cameFromSearchCard('دکتر-الف')).toBe(false);
  });

  it('from the profile (no mark) or for another doctor: the profile, as before', () => {
    const back = jest.spyOn(window.history, 'back').mockImplementation(() => undefined);
    const toProfile = jest.fn();
    leaveFullDoctor('دکتر-الف', toProfile);
    markFromSearchCard('دکتر-ب');
    leaveFullDoctor('دکتر-الف', toProfile);
    expect(toProfile).toHaveBeenCalledTimes(2);
    expect(back).not.toHaveBeenCalled();
  });
});
