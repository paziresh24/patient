import { isAppHydrated } from '@/common/hooks/useProgressiveMount';

/**
 * The height a card's placeholder holds while the card is not drawn yet (useProgressiveMount: from the fourth card of a
 * client render on, one card per frame; or the new card's code still loading).
 *
 * Why (RUM, 2026-11-23, `shift_node`): the placeholder was a fixed 325px, today's card on a phone as measured on
 * 2026-09-26. The new card on a phone is 175–280px (177 at 412px, 206 at 390px, 278 at 360px, live). Every card that
 * replaced its placeholder shortened the list by ~50–150px under the visitor: after «نمایش نتایج بیشتر» and on a client
 * visit the list and the SEO box below it jumped up one card at a time (the two largest layout-shift sources on /s/*,
 * one shift of 0.22 measured live on /s/khoy/neurology/).
 * Now the placeholder takes the room the cards of the results list have actually taken (the median of the last few
 * cards: their border box plus their vertical margins, the new card has `-my-[3px]`), read by a ResizeObserver, which
 * reads no layout of its own. Only the search results list counts (a DR-56 landing row, the home page's row, a profile's
 * suggested doctors hold wider or narrower cards), and a new list starts over. Before any card of the list was drawn,
 * and during hydration (the server's HTML has the fixed height), it is the old 325px.
 */
export const CARD_PLACEHOLDER_HEIGHT = 325;

/** Below this it is not a doctor card (a specialty row of the city page is ~64px; the smallest card is ~175px). */
const MIN_CARD_HEIGHT = 120;
const RECENT = 15;
/** The search results list (PlasmicSearchResults' card stack): its CSS-module class in a build, the bare name under Jest. */
const RESULTS_LIST = '[class*="PlasmicSearchResults_resultCardsVerticalStack2"],[class~="resultCardsVerticalStack2"]';

/** The room each card of the current list takes, most recent last (one entry per card). */
const rooms = new Map<Element, number>();
let currentList: Element | null = null;
let observer: ResizeObserver | null = null;

const margins = (el: Element) => {
  const style = getComputedStyle(el); // a style read only: the ResizeObserver callback runs after layout
  return (parseFloat(style.marginTop) || 0) + (parseFloat(style.marginBottom) || 0);
};

const record = (entry: ResizeObserverEntry) => {
  const height = entry.borderBoxSize?.[0]?.blockSize ?? entry.contentRect.height;
  rooms.delete(entry.target);
  if (!(height >= MIN_CARD_HEIGHT)) return; // also a card in a hidden list (0) or a NaN
  rooms.set(entry.target, Math.round(height + margins(entry.target)));
  if (rooms.size > RECENT) rooms.delete(rooms.keys().next().value as Element);
};

export const cardPlaceholderHeight = (): number => {
  if (!isAppHydrated() || rooms.size === 0) return CARD_PLACEHOLDER_HEIGHT;
  const sorted = Array.from(rooms.values()).sort((a, b) => a - b);
  return sorted[sorted.length >> 1];
};

/** Follow a drawn card's height (a card of the search results list only); returns the function that stops following it. */
export const watchCardHeight = (node: Element): (() => void) => {
  if (typeof ResizeObserver === 'undefined') return () => undefined;
  const list = node.closest(RESULTS_LIST);
  if (!list) return () => undefined;
  if (list !== currentList) {
    // another list (another page, or the list drawn anew): the cards of the old one say nothing about it
    currentList = list;
    rooms.clear();
  }
  observer ??= new ResizeObserver(entries => entries.forEach(record));
  observer.observe(node);
  return () => {
    observer?.unobserve(node);
  };
};

/** Test-only. */
export const __resetCardHeights = () => {
  rooms.clear();
  currentList = null;
  observer?.disconnect();
  observer = null;
};
