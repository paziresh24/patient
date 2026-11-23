import { render } from '@testing-library/react';
import { landingReserveScript, landingViewTerminal, LANDING_HTML_ATTR, listHiddenByLanding, newLandingView } from './landingSlot';
import { landingVariant } from './landingVariant';
import Router from 'next/router';

let query: Record<string, unknown> = { params: ['tehran'] };
let landing = { isLanding: true, isLoading: false };
jest.mock('next/config', () => () => ({ publicRuntimeConfig: { SEARCH_LANDING_V0_PERCENT: '5' } }));
jest.mock('@/modules/search/hooks/useSearch', () => ({ useSearch: () => landing }));
jest.mock('@/modules/search/hooks/useSearchRouter', () => ({ useSearchRouter: () => ({ query }) }));

const clearCookies = () =>
  document.cookie.split(';').forEach(c => (document.cookie = `${c.split('=')[0].trim()}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`));

/** Runs the pre-paint script the way the browser does and reports whether it opened the slot. */
const runScript = (percent: number, { standalone = false, ua }: { standalone?: boolean; ua?: string } = {}) => {
  document.documentElement.removeAttribute(LANDING_HTML_ATTR);
  (window as any).HTMLScriptElement.prototype.noModule = false;
  window.matchMedia = jest.fn().mockReturnValue({ matches: standalone }) as any;
  const uaSpy = jest
    .spyOn(window.navigator, 'userAgent', 'get')
    .mockReturnValue(ua ?? 'Mozilla/5.0 (X11; Linux x86_64) Chrome/120 Safari/537.36');
  // eslint-disable-next-line no-new-func
  new Function(landingReserveScript(percent))();
  uaSpy.mockRestore();
  return document.documentElement.hasAttribute(LANDING_HTML_ATTR);
};

beforeEach(() => {
  clearCookies();
  newLandingView();
  query = { params: ['tehran'] };
  landing = { isLanding: true, isLoading: false };
});

describe('DR-56 room for the blocks before the first paint', () => {
  it('opens the slot for exactly the visitors the arm split puts in v0', () => {
    for (const percent of [0, 5, 37, 100]) {
      for (let i = 0; i < 300; i++) {
        const terminalId = `clinic-${i}.${i * 7919}`;
        document.cookie = `terminal_id=${terminalId}; path=/`;
        expect([terminalId, percent, runScript(percent)]).toEqual([
          terminalId,
          percent,
          landingVariant({ terminalId, percent, isApp: false }) === 'v0',
        ]);
      }
    }
  });

  it('opens it for the preview cookie at 0%, and not for a visitor without a terminal', () => {
    expect(runScript(100)).toBe(false);
    document.cookie = 'dr56_preview=1; path=/';
    expect(runScript(0)).toBe(true);
  });

  it('a shared link ?dr56=1 opens it (and keeps the preview for later visits); ?dr56=0 turns it off', () => {
    window.history.pushState({}, '', '/s/tehran/?dr56=1');
    expect(runScript(0)).toBe(true);
    expect(document.cookie).toContain('dr56_preview=1');
    window.history.pushState({}, '', '/s/tehran/');
    expect(runScript(0)).toBe(true); // the cookie stays
    window.history.pushState({}, '', '/s/tehran/?dr56=0');
    expect(runScript(0)).toBe(false);
    expect(document.cookie).not.toContain('dr56_preview=1');
    window.history.pushState({}, '', '/');
  });

  it('hides the old pieces this arm replaces, only in the arm (the two buttons, the full specialty list)', () => {
    const { LandingV0Slot } = require('./landingSlot');
    const { container } = render(
      <LandingV0Slot>
        <i />
      </LandingV0Slot>,
    );
    expect(container.querySelector('style')!.innerHTML).toContain(`html[${LANDING_HTML_ATTR}] [data-dr56-hide]{display:none!important}`);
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
    const { container } = render(
      <LandingV0Slot>
        <i />
      </LandingV0Slot>,
    );
    const slot = container.querySelector('[data-dr56-slot]')!;
    expect(slot.getAttribute('data-dr56-slot')).toBe('presence_city');
    expect(slot.hasAttribute('hidden')).toBe(true);
    expect(slot.querySelector('script')!.innerHTML).toContain('%100<5;');
    query = { params: ['tehran'], turn_type: 'consult' };
    const consult = render(
      <LandingV0Slot>
        <i />
      </LandingV0Slot>,
    );
    expect(consult.container.querySelector('[data-dr56-slot]')!.getAttribute('data-dr56-slot')).toBe('consult_city');
  });

  it('adds nothing on a results page (a city list, an all-Iran list)', () => {
    const { LandingV0Slot } = require('./landingSlot');
    query = { params: ['tehran'] };
    landing = { isLanding: false, isLoading: false };
    expect(
      render(
        <LandingV0Slot>
          <i />
        </LandingV0Slot>,
      ).container.querySelector('[data-dr56-slot]'),
    ).toBeNull();
    query = { text: 'دیسک کمر' };
    expect(
      render(
        <LandingV0Slot>
          <i />
        </LandingV0Slot>,
      ).container.querySelector('[data-dr56-slot]'),
    ).toBeNull();
  });
  it('keeps the room on the nationwide landings too: /s/ and /s/ir/ (general_ir), all Iran online (consult_ir)', () => {
    const { LandingV0Slot } = require('./landingSlot');
    const slotOf = () =>
      render(
        <LandingV0Slot>
          <i />
        </LandingV0Slot>,
      )
        .container.querySelector('[data-dr56-slot]')
        ?.getAttribute('data-dr56-slot');
    landing = { isLanding: false, isLoading: false };
    query = {};
    expect(slotOf()).toBe('general_ir');
    query = { params: ['ir'] };
    expect(slotOf()).toBe('general_ir');
    landing = { isLanding: true, isLoading: false };
    query = { params: ['ir'], turn_type: 'consult' };
    expect(slotOf()).toBe('consult_ir');
    query = { turn_type: 'consult' };
    expect(slotOf()).toBe('consult_ir');
  });
  it('the room of each nationwide landing matches its blocks (the general one has the trust line and the city box)', () => {
    const { LandingV0Slot } = require('./landingSlot');
    query = {};
    landing = { isLanding: false, isLoading: false };
    const css = render(
      <LandingV0Slot>
        <i />
      </LandingV0Slot>,
    ).container.querySelector('style')!.innerHTML;
    expect(css).toMatch(/\[data-dr56-slot=general_ir\]\{min-height:calc\(406px \+ 36px \+ \d+px \+ 23\.25rem\)\}/);
  });
  it("every city landing keeps the trust line's room too (v2.0: in person gained the line)", () => {
    const { LandingV0Slot } = require('./landingSlot');
    query = { params: ['tehran'] };
    landing = { isLanding: true, isLoading: false };
    const css = render(
      <LandingV0Slot>
        <i />
      </LandingV0Slot>,
    ).container.querySelector('style')!.innerHTML;
    // the base room (presence_city, consult_city, consult_ir) holds the quick actions, the trust line and the first row
    expect(css).toContain('[data-dr56-slot]{display:block!important;margin-bottom:.75rem;min-height:calc(406px + 36px + 23.25rem)}');
    expect(css).toContain('[data-dr56-slot]{min-height:calc(426px + 36px + 23.25rem)}');
  });
  it('on all Iran never opens the room for a visitor with a saved city (the page sends them to that city)', () => {
    document.cookie = 'terminal_id=abc; path=/';
    document.cookie = 'dr56_preview=1; path=/';
    const run = (national: boolean) => {
      document.documentElement.removeAttribute(LANDING_HTML_ATTR);
      (window as any).HTMLScriptElement.prototype.noModule = false;
      window.matchMedia = jest.fn().mockReturnValue({ matches: false }) as any;
      // eslint-disable-next-line no-new-func
      new Function(landingReserveScript(100, national))();
      return document.documentElement.hasAttribute(LANDING_HTML_ATTR);
    };
    expect(run(true)).toBe(true);
    document.cookie = `new-city=${encodeURIComponent('{"en_slug":"tehran"}')}; path=/`;
    expect(run(true)).toBe(false);
    // a city landing is unchanged
    expect(run(false)).toBe(true);
  });
  it('keeps no room while a client-side search loads (the landing is only guessed then and the blocks are not drawn)', () => {
    const { LandingV0Slot } = require('./landingSlot');
    landing = { isLanding: true, isLoading: true };
    const { container } = render(
      <LandingV0Slot>
        <i />
      </LandingV0Slot>,
    );
    expect(container.querySelector('[data-dr56-slot]')).toBeNull();
    expect(container.querySelector('div[hidden] i')).not.toBeNull();
  });

  it('leaves the page as it is on a browser too old for the site bundles', () => {
    document.cookie = 'dr56_preview=1; path=/';
    const proto = (window as any).HTMLScriptElement.prototype;
    const saved = Object.getOwnPropertyDescriptor(proto, 'noModule');
    delete proto.noModule;
    const opened = (() => {
      document.documentElement.removeAttribute(LANDING_HTML_ATTR);
      new Function(landingReserveScript(100))(); // eslint-disable-line no-new-func
      return document.documentElement.hasAttribute(LANDING_HTML_ATTR);
    })();
    if (saved) Object.defineProperty(proto, 'noModule', saved);
    else proto.noModule = false;
    expect(opened).toBe(false);
  });
});

describe('DR-56 the old list the arm hides sends no card views', () => {
  const row = (tagged: boolean) => {
    const wrap = document.createElement('div');
    if (tagged) wrap.setAttribute('data-dr56-hide', '');
    const card = document.createElement('a');
    wrap.appendChild(card);
    document.body.appendChild(wrap);
    return card;
  };
  beforeEach(() => {
    document.documentElement.removeAttribute(LANDING_HTML_ATTR);
    window.history.pushState({}, '', '/s/tehran/');
    window.matchMedia = jest.fn().mockReturnValue({ matches: false }) as any;
  });

  it('hidden: the page has the arm attribute and the list is tagged', () => {
    document.documentElement.setAttribute(LANDING_HTML_ATTR, '');
    expect(listHiddenByLanding(row(true))).toBe(true);
    // an untagged list (not a landing) is on screen whatever the arm
    expect(listHiddenByLanding(row(false))).toBe(false);
    expect(listHiddenByLanding(null)).toBe(false);
  });

  it('before the landing code has set the attribute (a client-side visit): the same decision as the pre-paint script', () => {
    // control (or no terminal): the list is the page, its cards count
    expect(listHiddenByLanding(row(true))).toBe(false);
    let control = '';
    for (let i = 0; !control; i++) if (landingVariant({ terminalId: `t${i}`, percent: 5, isApp: false }) === 'control') control = `t${i}`;
    document.cookie = `terminal_id=${control}; path=/`;
    newLandingView(); // another visit
    expect(listHiddenByLanding(row(true))).toBe(false);
    // v0 (the share is 5% in this file's config)
    let v0 = '';
    for (let i = 0; !v0; i++) if (landingVariant({ terminalId: `t${i}`, percent: 5, isApp: false }) === 'v0') v0 = `t${i}`;
    document.cookie = `terminal_id=${v0}; path=/`;
    newLandingView(); // another visit
    expect(listHiddenByLanding(row(true))).toBe(true);
    // all Iran with a saved city never shows the landing (the page sends the visitor to the city)
    document.cookie = 'new-city=tehran; path=/';
    expect(listHiddenByLanding(row(true), true)).toBe(false);
    expect(listHiddenByLanding(row(true), false)).toBe(true);
  });

  it('a terminal created during the page view (first visit) does not swap the page the visitor is reading', () => {
    let v0 = '';
    for (let i = 0; !v0; i++) if (landingVariant({ terminalId: `t${i}`, percent: 5, isApp: false }) === 'v0') v0 = `t${i}`;
    // first visit: no terminal when the page loads, the old list is the page
    expect(landingViewTerminal()).toBeUndefined();
    expect(listHiddenByLanding(row(true))).toBe(false);
    // seconds later the search events create one (setTerminal) — same page view: still the old list
    document.cookie = `terminal_id=${v0}; path=/`;
    expect(landingViewTerminal()).toBeUndefined();
    expect(listHiddenByLanding(row(true))).toBe(false);
    // the next page the visitor opens decides with it
    newLandingView();
    expect(landingViewTerminal()).toBe(v0);
    expect(listHiddenByLanding(row(true))).toBe(true);
  });

  it('a shallow change keeps the page view; a real navigation reads again; a failed one keeps the old decision', () => {
    expect(landingViewTerminal()).toBeUndefined();
    document.cookie = 'terminal_id=t-new; path=/';
    Router.events.emit('routeChangeStart', '/s/tehran/', { shallow: true });
    expect(landingViewTerminal()).toBeUndefined();
    Router.events.emit('routeChangeStart', '/s/tabriz/', { shallow: false });
    Router.events.emit('routeChangeError', new Error('cancelled'), '/s/tabriz/', { shallow: false });
    expect(landingViewTerminal()).toBeUndefined();
    Router.events.emit('routeChangeStart', '/s/tabriz/', { shallow: false });
    Router.events.emit('routeChangeComplete', '/s/tabriz/', { shallow: false });
    expect(landingViewTerminal()).toBe('t-new');
  });

  it('a preview link hides it at once, and ?dr56=0 brings the cards back', () => {
    window.history.pushState({}, '', '/s/tehran/?dr56=1');
    expect(listHiddenByLanding(row(true))).toBe(true);
    window.history.pushState({}, '', '/s/tehran/?dr56=0');
    expect(listHiddenByLanding(row(true))).toBe(false);
  });
});
