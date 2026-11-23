import { renderHook } from '@testing-library/react';
import { useFeatureIsOn, useGrowthBook } from '@growthbook/growthbook-react';
import { NATIVE_REVIEWS_FEATURE, useNativeReviews } from './audience';

jest.mock('@growthbook/growthbook-react', () => ({ useFeatureIsOn: jest.fn(), useGrowthBook: jest.fn() }));
jest.mock('@/modules/login/store/userInfo', () => ({
  useUserInfoStore: (pick: (s: unknown) => unknown) => pick({ info: { id: '3313319' }, pending: false }),
}));

const featureOn = useFeatureIsOn as jest.Mock;
const growthbook = useGrowthBook as jest.Mock;

describe('useNativeReviews', () => {
  it('follows the GrowthBook feature', () => {
    growthbook.mockReturnValue({ ready: true });
    featureOn.mockReturnValue(true);
    expect(renderHook(() => useNativeReviews()).result.current).toEqual({ native: true, pending: false });
    expect(featureOn).toHaveBeenCalledWith(NATIVE_REVIEWS_FEATURE);
    featureOn.mockReturnValue(false);
    expect(renderHook(() => useNativeReviews()).result.current).toEqual({ native: false, pending: false });
  });

  it('waits for the flags before falling back to the iframe', () => {
    growthbook.mockReturnValue({ ready: false });
    featureOn.mockReturnValue(false);
    expect(renderHook(() => useNativeReviews()).result.current.pending).toBe(true);
  });
});
