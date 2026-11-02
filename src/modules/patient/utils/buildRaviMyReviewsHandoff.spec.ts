import {
  buildRaviMyReviewsHandoffSrc,
  readRequestSessionToken,
  RAVI_MY_REVIEWS_HANDOFF_PATH,
} from './buildRaviMyReviewsHandoff';

describe('ravi my-reviews handoff', () => {
  it('keeps the iframe on the same origin so the httpOnly token cookie is sent', () => {
    expect(buildRaviMyReviewsHandoffSrc()).toBe(RAVI_MY_REVIEWS_HANDOFF_PATH);
    expect(buildRaviMyReviewsHandoffSrc().startsWith('http')).toBe(false);
  });

  it('carries the feedback id through the same-origin handoff', () => {
    expect(buildRaviMyReviewsHandoffSrc('5420955')).toBe(`${RAVI_MY_REVIEWS_HANDOFF_PATH}?feedback=5420955`);
    expect(buildRaviMyReviewsHandoffSrc('abc')).toBe(RAVI_MY_REVIEWS_HANDOFF_PATH);
  });

  it('reads the session token from the request cookie, not from client JS', () => {
    expect(readRequestSessionToken({ token: ' abc.def ' })).toBe('abc.def');
    expect(readRequestSessionToken({})).toBeUndefined();
    expect(readRequestSessionToken({ token: '' })).toBeUndefined();
  });
});
