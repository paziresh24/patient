import { renderHook } from '@testing-library/react';
import usePwa, { APP_DOWNLOAD_SOURCE_KEY } from '@/common/hooks/usePwa';
import { shouldOpenRateAppModal } from './rateAppModal';

const DESCRIPTION = 'با ثبت نظر خود در {appDownloadSource} از پذیرش ۲۴ حمایت کنید!';

// What the receipt page passes: the stored value read at decision time.
const conditions = () => ({
  isPwa: true,
  isActiveTurn: true,
  isFeatureOn: true,
  showPromoteApp: true,
  isBookRequest: false,
  downloadSource: localStorage.getItem(APP_DOWNLOAD_SOURCE_KEY),
});

// What the receipt page does: open the modal only if the decision allows it, then fill the store name.
const renderedRateAppText = () => {
  if (!shouldOpenRateAppModal(conditions())) return null;
  const { result } = renderHook(() => usePwa());
  return DESCRIPTION.replace('{appDownloadSource}', String(result.current.appDownloadSource));
};

describe('receipt rate-app modal', () => {
  afterEach(() => localStorage.clear());

  it('does not show "undefined" for a browser-installed PWA with no store recorded', () => {
    const text = renderedRateAppText();
    expect(text ?? '').not.toContain('undefined');
    expect(text).toBeNull();
  });

  it('does not show "undefined" for an unknown store value such as twa', () => {
    localStorage.setItem(APP_DOWNLOAD_SOURCE_KEY, 'twa');
    const text = renderedRateAppText();
    expect(text ?? '').not.toContain('undefined');
    expect(text).toBeNull();
  });

  it('still opens with the store name when a known store is recorded', () => {
    localStorage.setItem(APP_DOWNLOAD_SOURCE_KEY, 'bazaar');
    expect(renderedRateAppText()).toBe('با ثبت نظر خود در کافه بازار از پذیرش ۲۴ حمایت کنید!');
  });

  it('opens for a known store without waiting for usePwa (cached receipt is already loaded on mount)', () => {
    localStorage.setItem(APP_DOWNLOAD_SOURCE_KEY, 'bazaar');
    // No hook has rendered yet: the decision must not depend on usePwa's first-render value.
    expect(shouldOpenRateAppModal(conditions())).toBe(true);
  });

  it('stays closed outside the PWA even with a known store', () => {
    localStorage.setItem(APP_DOWNLOAD_SOURCE_KEY, 'bazaar');
    expect(shouldOpenRateAppModal({ ...conditions(), isPwa: false })).toBe(false);
  });
});
