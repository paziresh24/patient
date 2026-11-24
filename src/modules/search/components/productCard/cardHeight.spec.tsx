/**
 * @jest-environment jsdom
 * @jest-environment-options {"url": "https://www.paziresh24.com/s/tehran/"}
 */
/**
 * A card's placeholder takes the room the cards of the results list have taken, not a fixed 325px (cardHeight.ts): the
 * new card on a phone is 175–280px, and every card that replaced a 325px placeholder pulled the list and the SEO box under
 * it up under the visitor (RUM 2026-11-23: the two largest layout-shift sources on /s/*).
 */
import { __resetProgressiveMount, markHydrated } from '@/common/hooks/useProgressiveMount';
import { CARD_PLACEHOLDER_HEIGHT, __resetCardHeights, cardPlaceholderHeight, watchCardHeight } from './cardHeight';

type Entry = { target: Element; borderBoxSize?: { blockSize: number }[]; contentRect: { height: number } };
let report: (entries: Entry[]) => void = () => undefined;
const observed = new Set<Element>();
class FakeResizeObserver {
  constructor(cb: (entries: Entry[]) => void) {
    report = cb;
  }
  observe(el: Element) {
    observed.add(el);
  }
  unobserve(el: Element) {
    observed.delete(el);
  }
  disconnect() {
    observed.clear();
  }
}
const sized = (el: Element, height: number): Entry => ({ target: el, borderBoxSize: [{ blockSize: height }], contentRect: { height } });

/** The search results list (PlasmicSearchResults' card stack; its bare class name under Jest). */
const newList = () => {
  const list = document.createElement('div');
  list.className = 'resultCardsVerticalStack2';
  document.body.appendChild(list);
  return list;
};
const cardIn = (list: Element, style = '') => {
  const card = document.createElement('div');
  if (style) card.setAttribute('style', style);
  list.appendChild(card);
  return card;
};

beforeEach(() => {
  (global as unknown as { ResizeObserver: unknown }).ResizeObserver = FakeResizeObserver;
  __resetCardHeights();
  __resetProgressiveMount();
  observed.clear();
  document.body.innerHTML = '';
});

describe('cardPlaceholderHeight', () => {
  it('is the old 325px until a card of the list was drawn', () => {
    markHydrated();
    expect(cardPlaceholderHeight()).toBe(CARD_PLACEHOLDER_HEIGHT);
  });

  it('is the median room of the cards of the results list', () => {
    markHydrated();
    const list = newList();
    const heights = [177, 206, 177, 278, 177];
    const cards = heights.map(() => cardIn(list));
    cards.forEach(c => watchCardHeight(c));
    report(cards.map((c, i) => sized(c, heights[i])));
    expect(cardPlaceholderHeight()).toBe(177);
  });

  it('counts a card\'s vertical margins: the new card\'s -my-[3px] takes 6px less than its box', () => {
    markHydrated();
    const card = cardIn(newList(), 'margin-top: -3px; margin-bottom: -3px');
    watchCardHeight(card);
    report([sized(card, 206)]);
    expect(cardPlaceholderHeight()).toBe(200);
  });

  it('ignores what is not a doctor card: a specialty row (~64px) and a card in a hidden list (0)', () => {
    markHydrated();
    const list = newList();
    const [a, b, c] = [cardIn(list), cardIn(list), cardIn(list)];
    [a, b, c].forEach(e => watchCardHeight(e));
    report([sized(a, 64), sized(b, 0), sized(c, 210)]);
    expect(cardPlaceholderHeight()).toBe(210);
  });

  it('ignores cards outside the results list (a DR-56 landing row, the home row, suggested doctors)', () => {
    markHydrated();
    const list = newList();
    const row = document.createElement('div');
    document.body.appendChild(row);
    const inList = cardIn(list);
    const inRow = Array.from({ length: 5 }, () => cardIn(row));
    watchCardHeight(inList);
    inRow.forEach(c => expect(observed.has((watchCardHeight(c), c))).toBe(false));
    report([sized(inList, 190)]);
    expect(cardPlaceholderHeight()).toBe(190);
  });

  it('a new list (another page) starts over: the old list\'s cards say nothing about it', () => {
    markHydrated();
    const first = newList();
    const old = [cardIn(first), cardIn(first)];
    old.forEach(c => watchCardHeight(c));
    report(old.map(c => sized(c, 325)));
    expect(cardPlaceholderHeight()).toBe(325);
    const second = newList();
    const fresh = cardIn(second);
    watchCardHeight(fresh);
    report([sized(fresh, 180)]);
    expect(cardPlaceholderHeight()).toBe(180);
  });

  it('one card counts once, at its latest height (a card that resizes does not fill the window)', () => {
    markHydrated();
    const list = newList();
    const busy = cardIn(list);
    const others = [cardIn(list), cardIn(list)];
    [busy, ...others].forEach(c => watchCardHeight(c));
    report(others.map(c => sized(c, 180)));
    for (let i = 0; i < 20; i++) report([sized(busy, 400)]);
    expect(cardPlaceholderHeight()).toBe(180); // median of 180, 180, 400
  });

  it('keeps the server\'s 325px while hydrating, so a placeholder in the server HTML matches', () => {
    const card = cardIn(newList());
    watchCardHeight(card);
    report([sized(card, 200)]);
    expect(cardPlaceholderHeight()).toBe(CARD_PLACEHOLDER_HEIGHT);
    markHydrated();
    expect(cardPlaceholderHeight()).toBe(200);
  });

  it('stops following a card that is gone', () => {
    markHydrated();
    const card = cardIn(newList());
    const stop = watchCardHeight(card);
    expect(observed.has(card)).toBe(true);
    stop();
    expect(observed.has(card)).toBe(false);
  });

  it('without ResizeObserver (an old browser) nothing breaks: 325px', () => {
    (global as unknown as { ResizeObserver: unknown }).ResizeObserver = undefined;
    markHydrated();
    const stop = watchCardHeight(cardIn(newList()));
    expect(() => stop()).not.toThrow();
    expect(cardPlaceholderHeight()).toBe(CARD_PLACEHOLDER_HEIGHT);
  });
});
