import { isNativeReviewsUser } from './audience';

jest.mock('next/config', () => () => ({ serverRuntimeConfig: {}, publicRuntimeConfig: { NATIVE_REVIEWS_USER_IDS: ' 42 ,77' } }));

describe('isNativeReviewsUser', () => {
  it('only the listed users (code list or env) get the native page', () => {
    expect(isNativeReviewsUser('3313319')).toBe(true);
    expect(isNativeReviewsUser(3313319)).toBe(true);
    expect(isNativeReviewsUser('42')).toBe(true);
    expect(isNativeReviewsUser('77')).toBe(true);
    expect(isNativeReviewsUser('1234')).toBe(false);
    expect(isNativeReviewsUser(undefined)).toBe(false);
    expect(isNativeReviewsUser('')).toBe(false);
  });
});
