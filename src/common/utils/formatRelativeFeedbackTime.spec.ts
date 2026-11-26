import { formatRelativeFeedbackTime } from './formatRelativeFeedbackTime';

describe('formatRelativeFeedbackTime', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-11-26T09:45:00.000Z')); // 13:15 Tehran
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('returns «امروز» for a reply posted just now or earlier today (Tehran)', () => {
    expect(formatRelativeFeedbackTime('2026-11-26T09:44:55.000Z')).toBe('امروز');
    expect(formatRelativeFeedbackTime('2026-11-25T20:35:00.000Z')).toBe('امروز'); // 00:05 Tehran
    expect(formatRelativeFeedbackTime('2026-11-26T09:45:10.000Z')).toBe('امروز'); // slight clock skew
  });

  it('returns «دیروز» for yesterday in Tehran calendar', () => {
    expect(formatRelativeFeedbackTime('2026-11-25T20:20:00.000Z')).toBe('دیروز'); // 23:50 Tehran yesterday
  });

  it('formats multi-day, week, month, and year differences', () => {
    expect(formatRelativeFeedbackTime('2026-11-23T09:45:00.000Z')).toBe('سه روز پیش');
    expect(formatRelativeFeedbackTime('2026-11-16T09:45:00.000Z')).toBe('یک هفته پیش');
    expect(formatRelativeFeedbackTime('2026-10-12T09:45:00.000Z')).toBe('یک ماه پیش');
    expect(formatRelativeFeedbackTime('2025-10-20T09:45:00.000Z')).toBe('یک سال پیش');
  });
});
