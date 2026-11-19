import { parseSummaryOutput } from './summary';
import { formatWaitingMinutes, roundWaitingToFiveMinutes, toFaDigits } from './format';
import { computeCardRate, computeOverallRate, isLowRating, normalizeRateResponse } from './rating';

describe('parseSummaryOutput', () => {
  it('splits positive and negative sections', () => {
    const out = 'نکات مثبت:\n- برخورد خوب\n- توضیح کامل\n\nنکات منفی:\n- انتظار طولانی';
    expect(parseSummaryOutput(out)).toEqual({
      positive: ['برخورد خوب', 'توضیح کامل'],
      negative: ['انتظار طولانی'],
    });
  });

  it('handles numbered lists and markdown bold', () => {
    const out = '**نکات مثبت**\n1. اول\n2. دوم\n**نکات منفی**\n۱. سوم';
    expect(parseSummaryOutput(out)).toEqual({ positive: ['اول', 'دوم'], negative: ['سوم'] });
  });

  it('returns only positives when there is no negative header', () => {
    expect(parseSummaryOutput('- فقط مثبت')).toEqual({ positive: ['فقط مثبت'], negative: [] });
  });
});

describe('format helpers', () => {
  it('converts digits', () => expect(toFaDigits('12:30')).toBe('۱۲:۳۰'));
  it('rounds waiting time up to 5 minutes', () => {
    expect(roundWaitingToFiveMinutes(21)).toBe(25);
    expect(roundWaitingToFiveMinutes('x')).toBeNull();
  });
  it('formats minutes and hours', () => {
    expect(formatWaitingMinutes(45)).toBe('۴۵ دقیقه');
    expect(formatWaitingMinutes(120)).toBe('۲ ساعت');
    expect(formatWaitingMinutes(135)).toBe('۲ ساعت و ۱۵ دقیقه');
    expect(formatWaitingMinutes(null)).toBe('—');
  });
});

describe('rating helpers', () => {
  const review = { quality_of_treatment: 3, doctor_encounter: 3, explanation_of_issue: 3 };
  it('averages the three submetrics', () => {
    expect(computeCardRate(review)).toBe(3);
    expect(computeOverallRate({ quality_of_treatment: 4, doctor_encounter: 5, explanation_of_issue: 3 })).toBe(4);
  });
  it('flags low ratings (< 3.5) only', () => {
    expect(isLowRating(review)).toBe(true);
    expect(isLowRating({ quality_of_treatment: 5, doctor_encounter: 4, explanation_of_issue: 4 })).toBe(false);
    expect(isLowRating({})).toBe(false);
  });
  it('normalizes the rate response shapes', () => {
    expect(normalizeRateResponse({ list: [{ doctor_encounter: 4 }] })).toEqual({ doctor_encounter: 4 });
    expect(normalizeRateResponse({ data: { doctor_encounter: 4 } })).toEqual({ doctor_encounter: 4 });
    expect(normalizeRateResponse(null)).toBeNull();
  });
});
