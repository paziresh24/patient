import { captureFirstTouchAttribution, FIRST_TOUCH_COOKIE } from './attribution';
import { SESSION_ENTRY_KEY } from './sessionContext';
import { setTerminal } from '@/common/apis/services/auth/setTerminal';

const setTerminalMock = setTerminal as jest.Mock;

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

  // Live 2026-11-25: POST /api/setTerminal fails with status 0 (bot crawl / offline) and the
  // unhandled rejection crashed the whole capture — the snapshot must still save without the id.
  it('still writes the snapshot when the terminal call rejects', async () => {
    setTerminalMock.mockRejectedValueOnce(new Error('Network Error'));
    document.cookie = `${FIRST_TOUCH_COOKIE}=; path=/; max-age=0`;
    Object.defineProperty(document, 'referrer', { value: 'https://www.google.com/', configurable: true });
    window.history.replaceState(null, '', '/dr/y/');

    await expect(captureFirstTouchAttribution()).resolves.toBeUndefined();

    const raw = document.cookie.split('; ').find(c => c.startsWith(`${FIRST_TOUCH_COOKIE}=`));
    expect(raw).toBeTruthy();
    const snapshot = JSON.parse(decodeURIComponent(raw!.slice(FIRST_TOUCH_COOKIE.length + 1)));
    expect(snapshot).toMatchObject({ landing_page: '/dr/y/', referrer: 'https://www.google.com/' });
    expect(snapshot.terminal_id).toBeUndefined();
  });
});
