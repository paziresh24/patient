import { buildRaviMyReviewsUrl, parseFeedbackId, RAVI_MY_REVIEWS_PATH } from './buildRaviMyReviewsUrl';

describe('buildRaviMyReviewsUrl', () => {
  it('points at the live ravi-front my-reviews page', () => {
    expect(buildRaviMyReviewsUrl()).toBe(`https://ravi-front-ravi.p24cloud.ir${RAVI_MY_REVIEWS_PATH}`);
  });

  it('forwards a numeric feedback id so ravi-front can scroll to that review', () => {
    expect(buildRaviMyReviewsUrl('abc.def', '5420955')).toBe(
      `https://ravi-front-ravi.p24cloud.ir${RAVI_MY_REVIEWS_PATH}?token=abc.def&feedback=5420955`,
    );
  });

  it('drops non-numeric feedback ids', () => {
    expect(buildRaviMyReviewsUrl('t', '1"><x')).toBe(`https://ravi-front-ravi.p24cloud.ir${RAVI_MY_REVIEWS_PATH}?token=t`);
    expect(parseFeedbackId(['12', '99'])).toBe('12');
    expect(parseFeedbackId(undefined)).toBeUndefined();
    expect(parseFeedbackId('')).toBeUndefined();
  });

  it('passes the session token so p24cloud can identify the logged-in patient', () => {
    expect(buildRaviMyReviewsUrl('abc.def')).toBe(
      `https://ravi-front-ravi.p24cloud.ir${RAVI_MY_REVIEWS_PATH}?token=abc.def`,
    );
  });
});
