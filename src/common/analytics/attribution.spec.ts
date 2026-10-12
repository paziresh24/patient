import { captureFirstTouchAttribution, FIRST_TOUCH_COOKIE } from './attribution';
import { SESSION_ENTRY_KEY } from './sessionContext';

jest.mock('@/common/apis/services/auth/setTerminal', () => ({ setTerminal: jest.fn().mockResolvedValue('t-1') }));

describe('captureFirstTouchAttribution', () => {
  it('captures the tab entry even when the 90-day first touch already exists', async () => {
    document.cookie = `${FIRST_TOUCH_COOKIE}=${encodeURIComponent('{"referrer":"old"}')}; path=/`;
    Object.defineProperty(document, 'referrer', { value: 'https://www.google.com/', configurable: true });
    window.history.replaceState(null, '', '/dr/x/');

    await captureFirstTouchAttribution();

    expect(JSON.parse(window.sessionStorage.getItem(SESSION_ENTRY_KEY)!)).toMatchObject({
      entry_referrer: 'https://www.google.com/',
      landing_path: '/dr/x/',
    });
  });
});
