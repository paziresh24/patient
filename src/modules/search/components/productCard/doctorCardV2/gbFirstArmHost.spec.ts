/**
 * @jest-environment jsdom
 * @jest-environment-options {"url": "https://partner.example.com/"}
 */
/**
 * The server arms only on `CARD_EXP_HOSTS` (`gbCardArm`): on any other host (a partner or university theme domain, a
 * preview deploy) the browser never gives a first arm either, and never even asks the rules (independent review 2026-11-16).
 */
import { CARD_GB_COOKIE, __resetCardArm, __setCardExpStart, readCardView } from './experiment';

describe('a first search inside the app on another host', () => {
  afterEach(() => {
    __resetCardArm();
    window.history.replaceState({}, '', '/');
  });
  it('no arm, no dcard_gb, the rules not asked', () => {
    __setCardExpStart(null);
    window.history.replaceState({}, '', '/s/tehran/');
    const gbArm = jest.fn(() => 'design1' as const);
    const view = readCardView(
      () => ({ terminalId: 'clinic-1', isApp: false, doctorDevice: false, preview: false, phone: true, phoneUa: true, userId: '123456', userDoctor: false, gbCookie: null, gbLive: true, gbArm }),
      true,
    );
    expect(view.arm).toBeNull();
    expect(gbArm).not.toHaveBeenCalled();
    expect(document.cookie).not.toContain(`${CARD_GB_COOKIE}=`);
  });
});
