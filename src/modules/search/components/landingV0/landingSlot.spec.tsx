import { render } from '@testing-library/react';
import { landingReserveScript, LANDING_HTML_ATTR } from './landingSlot';
import { landingVariant } from './landingVariant';

let query: Record<string, unknown> = { params: ['tehran'] };
let landing = { isLanding: true };
jest.mock('next/config', () => () => ({ publicRuntimeConfig: { SEARCH_LANDING_V0_PERCENT: '5' } }));
jest.mock('@/modules/search/hooks/useSearch', () => ({ useSearch: () => landing }));
jest.mock('@/modules/search/hooks/useSearchRouter', () => ({ useSearchRouter: () => ({ query }) }));

const clearCookies = () =>
  document.cookie.split(';').forEach(c => (document.cookie = `${c.split('=')[0].trim()}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`));

/** Runs the pre-paint script the way the browser does and reports whether it opened the slot. */
const runScript = (percent: number, { standalone = false, ua }: { standalone?: boolean; ua?: string } = {}) => {
  document.documentElement.removeAttribute(LANDING_HTML_ATTR);
  window.matchMedia = jest.fn().mockReturnValue({ matches: standalone }) as any;
  const uaSpy = jest.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue(ua ?? 'Mozilla/5.0 (X11; Linux x86_64) Chrome/120 Safari/537.36');
  // eslint-disable-next-line no-new-func
  new Function(landingReserveScript(percent))();
  uaSpy.mockRestore();
  return document.documentElement.hasAttribute(LANDING_HTML_ATTR);
};

beforeEach(() => {
  clearCookies();
  query = { params: ['tehran'] };
  landing = { isLanding: true };
});

describe('DR-56 room for the blocks before the first paint', () => {
  it('opens the slot for exactly the visitors the arm split puts in v0', () => {
    for (const percent of [0, 5, 37, 100]) {
      for (let i = 0; i < 300; i++) {
        const terminalId = `clinic-${i}.${i * 7919}`;
        document.cookie = `terminal_id=${terminalId}; path=/`;
        expect([terminalId, percent, runScript(percent)]).toEqual([terminalId, percent, landingVariant({ terminalId, percent, isApp: false }) === 'v0']);
      }
    }
  });

  it('opens it for the preview cookie at 0%, and not for a visitor without a terminal', () => {
    expect(runScript(100)).toBe(false);
    document.cookie = 'dr56_preview=1; path=/';
    expect(runScript(0)).toBe(true);
  });

  it('keeps it closed in the app (installed PWA or the native web view), like the arm itself', () => {
    document.cookie = 'terminal_id=abc; path=/';
    expect(runScript(100)).toBe(true);
    expect(runScript(100, { standalone: true })).toBe(false);
    expect(runScript(100, { ua: 'Mozilla/5.0 (Linux; Android 13; wv) AppleWebKit/537.36 Chrome/120' })).toBe(false);
    expect(runScript(100, { ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148' })).toBe(false);
  });

  it('renders a hidden slot named after the landing, with the share from the env', () => {
    const { LandingV0Slot } = require('./landingSlot');
    const { container } = render(<LandingV0Slot><i /></LandingV0Slot>);
    const slot = container.querySelector('[data-dr56-slot]')!;
    expect(slot.getAttribute('data-dr56-slot')).toBe('presence_city');
    expect(slot.hasAttribute('hidden')).toBe(true);
    expect(slot.querySelector('script')!.innerHTML).toContain('%100<5;');
    query = { params: ['tehran'], turn_type: 'consult' };
    const consult = render(<LandingV0Slot><i /></LandingV0Slot>);
    expect(consult.container.querySelector('[data-dr56-slot]')!.getAttribute('data-dr56-slot')).toBe('consult_city');
  });

  it('adds nothing outside a city landing (all-Iran, results pages)', () => {
    const { LandingV0Slot } = require('./landingSlot');
    query = { params: ['ir'], turn_type: 'consult' };
    expect(render(<LandingV0Slot><i /></LandingV0Slot>).container.querySelector('[data-dr56-slot]')).toBeNull();
    query = { params: ['tehran'] };
    landing = { isLanding: false };
    expect(render(<LandingV0Slot><i /></LandingV0Slot>).container.querySelector('[data-dr56-slot]')).toBeNull();
  });
});
