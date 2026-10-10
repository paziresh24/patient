import { renderHook } from '@testing-library/react';
import usePwa from '@/common/hooks/usePwa';
import { shouldOpenRateAppModal } from './rateAppModal';

const DESCRIPTION = 'با ثبت نظر خود در {appDownloadSource} از پذیرش ۲۴ حمایت کنید!';

const conditions = (hasRateableStore: boolean) => ({
  isPwa: true,
  isActiveTurn: true,
  isFeatureOn: true,
  showPromoteApp: true,
  isBookRequest: false,
  hasRateableStore,
});

// What the receipt page does: open the modal only if the decision allows it, then fill the store name.
const renderedRateAppText = () => {
  const { result } = renderHook(() => usePwa());
  const { appDownloadSource, hasRateableStore } = result.current as any;
  if (!shouldOpenRateAppModal(conditions(Boolean(hasRateableStore)))) return null;
  return DESCRIPTION.replace('{appDownloadSource}', appDownloadSource);
};

describe('receipt rate-app modal', () => {
  afterEach(() => localStorage.clear());

  it('does not show "undefined" for a browser-installed PWA with no store recorded', () => {
    const text = renderedRateAppText();
    expect(text ?? '').not.toContain('undefined');
    expect(text).toBeNull();
  });

  it('does not show "undefined" for an unknown store value such as twa', () => {
    localStorage.setItem('app:download_source', 'twa');
    const text = renderedRateAppText();
    expect(text ?? '').not.toContain('undefined');
    expect(text).toBeNull();
  });

  it('still opens with the store name when a known store is recorded', () => {
    localStorage.setItem('app:download_source', 'bazaar');
    expect(renderedRateAppText()).toBe('با ثبت نظر خود در کافه بازار از پذیرش ۲۴ حمایت کنید!');
  });

  it('stays closed outside the PWA even with a known store', () => {
    expect(shouldOpenRateAppModal({ ...conditions(true), isPwa: false })).toBe(false);
  });
});
