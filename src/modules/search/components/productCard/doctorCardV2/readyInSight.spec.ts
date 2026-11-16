/**
 * @jest-environment jsdom
 */
/**
 * Owner 2026-11-16 («ادغام ها و اصلاح هارو بزن بفرست»): a design arm's hidden list is shown once the cards the visitor can
 * see are drawn, not all ~20 (searches inside the app waited ~480 ms median, 1.7 s p90, 4 s for ~2%). Red before the
 * change: any pending box anywhere kept the list hidden.
 */
import { CARD_PENDING_ATTR, CARD_READY_ATTR, CARD_READY_BELOW_PX, markCardsReady } from './experiment';

const root = document.documentElement;
const box = (top: number, height = 325) => {
  const el = document.createElement('div');
  el.setAttribute(CARD_PENDING_ATTR, '');
  el.getBoundingClientRect = () => ({ top, bottom: top + height, height, width: height ? 360 : 0, left: 0, right: 360, x: 0, y: top, toJSON: () => ({}) }) as DOMRect;
  document.body.appendChild(el);
  return el;
};
beforeEach(() => {
  document.body.innerHTML = '';
  root.removeAttribute(CARD_READY_ATTR);
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 });
});

describe('the hidden list waits only for the cards in sight', () => {
  it('a pending box below the screen does not hold the list', () => {
    box(800 + CARD_READY_BELOW_PX + 1);
    box(2000);
    markCardsReady();
    expect(root.hasAttribute(CARD_READY_ATTR)).toBe(true);
  });
  it('a pending box on screen, partly on screen, or just under it holds the list', () => {
    for (const top of [100, -200, 790, 800 + CARD_READY_BELOW_PX - 1]) {
      document.body.innerHTML = '';
      root.removeAttribute(CARD_READY_ATTR);
      box(top);
      markCardsReady();
      expect([top, root.hasAttribute(CARD_READY_ATTR)]).toEqual([top, false]);
    }
  });
  it('a box with no layout yet counts as in sight (wait, as before)', () => {
    box(5000, 0);
    markCardsReady();
    expect(root.hasAttribute(CARD_READY_ATTR)).toBe(false);
  });
  it('a box scrolled above the screen (Back to a scrolled list) does not hold it', () => {
    box(-400);
    markCardsReady();
    expect(root.hasAttribute(CARD_READY_ATTR)).toBe(true);
  });
  it('no pending box: shown', () => {
    markCardsReady();
    expect(root.hasAttribute(CARD_READY_ATTR)).toBe(true);
  });
});
