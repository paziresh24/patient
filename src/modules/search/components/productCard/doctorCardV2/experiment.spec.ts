/**
 * The search card's page-load and in-app decision after the full rollout (owner 2026-11-24): what is left of the measured
 * rollout's machinery and still runs — the marker, the CSS that hides a list until its new cards are drawn, the held
 * failsafe, one view per search. Who gets the design (everyone on www) is in fixedCard.spec.tsx.
 */
import {
  CARD_ARM_ATTR,
  CARD_ARM_CSS,
  CARD_DESK_FRAME_CSS,
  CARD_READY_ATTR,
  CARD_READY_TIMEOUT_MS,
  CARD_SSR_ATTR,
  CARD_TIMEOUT_ATTR,
  DESKTOP_CARD_QUERY,
  __resetCardArm,
  isHeldSearch,
  readCardView,
  searchKeyOf,
  ssrCardArm,
  variantOfArm,
} from './experiment';

const env = () => ({ preview: false });
const go = (path: string) => window.history.replaceState({}, '', path);
const root = document.documentElement;

afterEach(() => {
  __resetCardArm();
  [CARD_ARM_ATTR, CARD_READY_ATTR, CARD_TIMEOUT_ATTR, CARD_SSR_ATTR, 'data-dcard-ring'].forEach(a => root.removeAttribute(a));
  jest.restoreAllMocks();
  go('/');
});

describe('variant and server decision', () => {
  it('design 2 = stacked, design 1 (removed 2026-11-22) = stacked too, control = today’s card', () => {
    expect(variantOfArm('design1')).toBe('stack');
    expect(variantOfArm('design2')).toBe('stack');
    expect(variantOfArm('control')).toBeNull();
    expect(variantOfArm(null)).toBeNull();
  });
  it('ssrCardArm: www «زیرِ هم» for everyone; another host or a preview link: none', () => {
    expect(ssrCardArm({ host: 'www.paziresh24.com' })).toEqual({ arm: 'design2', qa: false });
    expect(ssrCardArm({ host: 'www.paziresh24.com', query: { visit_price_preview: '1' } })).toBeNull();
    expect(ssrCardArm({ host: 'www.paziresh24.com', query: { doctor_card_live: '1' } })).toBeNull();
    expect(ssrCardArm({ host: 'dr.example.ir' })).toBeNull();
  });
});

describe('the CSS in the page', () => {
  it('hides only the result list, only for the design arms, only until ready', () => {
    expect(CARD_ARM_CSS).toContain(`html[${CARD_ARM_ATTR}=design2]:not([${CARD_READY_ATTR}])`);
    expect(CARD_ARM_CSS).not.toContain('control');
    expect(CARD_ARM_CSS).toContain('[class*="PlasmicSearchResults_resultCardsVerticalStack2"]');
    expect(CARD_ARM_CSS).toContain('[class*="PlasmicSearchResults_topSuggestedCardVerticalStack"]');
    expect(CARD_ARM_CSS).toContain('visibility:hidden');
    expect(CARD_ARM_CSS).not.toMatch(/display\s*:\s*none/);
  });
  it('desktop page frame: the page box takes the header box on a real desktop, for every visitor, from the first paint', () => {
    expect(CARD_ARM_CSS).toContain(CARD_DESK_FRAME_CSS);
    expect(CARD_DESK_FRAME_CSS).toBe(`@media ${DESKTOP_CARD_QUERY}{.container.md\\:space-y-3{width:calc(100% - 32px);max-width:1280px}}`);
    expect(CARD_DESK_FRAME_CSS).not.toContain('data-dcard');
    expect(CARD_ARM_CSS.indexOf('{visibility:hidden}')).toBeLessThan(CARD_ARM_CSS.indexOf('@media'));
  });
});

describe('readCardView: one view per search', () => {
  beforeEach(() => go('/s/tehran/'));

  it('a page load takes what the pre-paint script set; an empty mark stays out for the whole page load', () => {
    root.setAttribute(CARD_ARM_ATTR, 'design2');
    expect(readCardView(env).arm).toBe('design2');
    __resetCardArm();
    root.setAttribute(CARD_ARM_ATTR, '');
    expect(readCardView(env).arm).toBeNull();
    go('/s/mashhad/');
    expect(readCardView(env).arm).toBeNull();
  });

  it('only search pages: the same card on the home page is never in the design', () => {
    root.setAttribute(CARD_ARM_ATTR, 'design2');
    go('/');
    expect(readCardView(env).arm).toBeNull();
    go('/s/tehran/');
    expect(readCardView(env).arm).toBe('design2');
  });

  it('localhost (not www): a search reached inside the app decides «none» and shows the list', () => {
    expect(readCardView(env).arm).toBeNull();
    expect(root.getAttribute(CARD_ARM_ATTR)).toBe('');
    expect(root.hasAttribute(CARD_READY_ATTR)).toBe(true);
  });

  it('the timeout attribute alone holds nothing; the same object while nothing changed', () => {
    root.setAttribute(CARD_ARM_ATTR, 'design2');
    const before = readCardView(env);
    expect(before).toEqual({ arm: 'design2', held: false, entry: false });
    expect(readCardView(env)).toBe(before);
    root.setAttribute(CARD_TIMEOUT_ATTR, '');
    expect(readCardView(env)).toBe(before);
  });

  it('«more results» (?page=N) and a sheet are the same search', () => {
    root.setAttribute(CARD_ARM_ATTR, 'design2');
    expect(readCardView(env).arm).toBe('design2');
    go('/s/tehran/?page=2');
    expect(readCardView(env).arm).toBe('design2');
    expect(searchKeyOf('/s/tehran/', '?page=2&text=x')).toBe(searchKeyOf('/s/tehran/', '?text=x'));
    expect(searchKeyOf('/s/tehran/', '?page=3&sheets=filters')).toBe('/s/tehran/');
  });

  it('one slow search keeps today’s card for itself only; the server-drawn search and every later search keep the design', () => {
    jest.useFakeTimers();
    const list = document.createElement('div');
    list.className = 'PlasmicSearchResults_resultCardsVerticalStack2';
    list.innerHTML = '<div data-doctor-slug="dr-a"></div>';
    document.body.appendChild(list);
    try {
      root.setAttribute(CARD_ARM_ATTR, 'design2');
      root.setAttribute(CARD_SSR_ATTR, 'design2');
      root.setAttribute(CARD_READY_ATTR, '');
      expect(readCardView(env, true).held).toBe(false);
      go('/s/mashhad/');
      expect(readCardView(env, true).held).toBe(false);
      jest.advanceTimersByTime(CARD_READY_TIMEOUT_MS + 1);
      expect(readCardView(env, true)).toEqual({ arm: 'design2', held: true, entry: false });
      expect(isHeldSearch()).toBe(true);
      go('/s/shiraz/');
      expect(readCardView(env, true)).toEqual({ arm: 'design2', held: false, entry: false });
      root.setAttribute(CARD_READY_ATTR, '');
      go('/s/tehran/');
      expect(readCardView(env, true)).toEqual({ arm: 'design2', held: false, entry: false });
      go('/s/mashhad/');
      expect(readCardView(env, true).held).toBe(true);
    } finally {
      list.remove();
      jest.useRealTimers();
    }
  });

  it('a page the server drew: its own search is never hidden; a later search inside the app is, until drawn', () => {
    jest.useFakeTimers();
    try {
      root.setAttribute(CARD_ARM_ATTR, 'design2');
      root.setAttribute(CARD_SSR_ATTR, 'design2');
      root.setAttribute(CARD_READY_ATTR, '');
      expect(readCardView(env, true)).toEqual({ arm: 'design2', held: false, entry: false });
      expect(root.hasAttribute(CARD_READY_ATTR)).toBe(true);
      go('/s/mashhad/');
      readCardView(env, true);
      expect(root.hasAttribute(CARD_READY_ATTR)).toBe(false);
    } finally {
      jest.useRealTimers();
    }
  });
});
