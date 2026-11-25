import { mapReview, mapReviewRows, mergeReviewPages, scoreTags, waitFlag, waitLabel } from './reviews';

const raw = (over: Record<string, unknown> = {}) => ({
  Id: 11,
  description: 'ممنون',
  created_at: '2026-11-20 08:20:00+00:00',
  quality_of_treatment: 5,
  doctor_encounter: 5,
  explanation_of_issue: 4,
  center_id: '5532',
  review_visibility: 'public',
  user_id: 7,
  waiting_time: 0,
  ...over,
});

describe('mapReview', () => {
  it('maps the ravi row', () => {
    const review = mapReview(raw());
    expect(review).toMatchObject({ id: '11', userId: '7', description: 'ممنون', isOnline: true, isPrivate: false, isLowRating: false, waitingTime: 0 });
    expect(review.rating).toBeCloseTo(4.67, 1);
    expect(review.scores).toEqual({ quality: 5, encounter: 5, explanation: 4 });
  });

  it('marks in-person centers', () => {
    expect(mapReview(raw({ center_id: '17' })).isOnline).toBe(false);
  });

  it('a score without text is private (therapist only)', () => {
    const review = mapReview(raw({ description: '   ' }));
    expect(review.description).toBe('');
    expect(review.isPrivate).toBe(true);
    expect(review.isLowRating).toBe(false);
  });

  it('before Aban a low rating is private even with text', () => {
    const legacy = { created_at: '2026-10-20 08:20:00+00:00', quality_of_treatment: 2, doctor_encounter: 3, explanation_of_issue: 3 };
    expect(mapReview(raw(legacy)).isLowRating).toBe(true);
    expect(mapReview(raw(legacy)).isPrivate).toBe(true);
    expect(mapReview(raw({ ...legacy, avg_rate_value: 4 })).isPrivate).toBe(false);
  });

  it('after Aban only the public tag decides, not the rating', () => {
    const lowScores = { quality_of_treatment: 2, doctor_encounter: 3, explanation_of_issue: 3 };
    expect(mapReview(raw({ review_visibility: 'public', ...lowScores })).isPrivate).toBe(false);
    expect(mapReview(raw({ review_visibility: 'doctor_only' })).isPrivate).toBe(true);
    expect(mapReview(raw({ review_visibility: 'rejected' })).isPrivate).toBe(true);
    expect(mapReview(raw({ review_visibility: null })).isPrivate).toBe(true);
  });

  it('falls back to avg_rate_value when sub-scores are missing', () => {
    const review = mapReview({ Id: 1, description: 'x', avg_rate_value: 4, quality_of_treatment: null });
    expect(review.rating).toBe(4);
  });
});

describe('mapReviewRows / mergeReviewPages', () => {
  it('drops replies and deleted rows and duplicates', () => {
    const rows = [raw({ Id: 1 }), raw({ Id: 2, reply_to_feedback_id: 1, description: 'پاسخ' }), raw({ Id: 3, delete: 1 }), raw({ Id: 1 })];
    expect(mapReviewRows(rows).map(r => r.id)).toEqual(['1']);
  });

  it('keeps order and removes repeats between pages', () => {
    const a = mapReviewRows([raw({ Id: 1 }), raw({ Id: 2 })]);
    const b = mapReviewRows([raw({ Id: 2 }), raw({ Id: 3 })]);
    expect(mergeReviewPages([a, b]).map(r => r.id)).toEqual(['1', '2', '3']);
  });
});

describe('waiting tag', () => {
  it('flag only when the wait is over 30 minutes', () => {
    expect(waitFlag(0)).toBeNull();
    expect(waitFlag(undefined)).toBeNull();
    expect(waitFlag(1)).toBe('انتظار ۳۰ تا ۶۰ دقیقه');
    expect(waitFlag(3)).toBe('انتظار بیش از ۲ ساعت');
  });

  it('details list always says how long the wait was', () => {
    expect(waitLabel(0)).toBe('انتظار کمتر از نیم‌ساعت');
    const tags = scoreTags(mapReview(raw({ waiting_time: 1 })), v => `#${v}`);
    expect(tags).toEqual(['برخورد پزشک #5/#5', 'رسیدگی و مسیر درمان #5/#5', 'توضیح درمان و بیماری #4/#5', 'انتظار ۳۰ تا ۶۰ دقیقه']);
  });
});
