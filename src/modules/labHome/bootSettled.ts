/**
 * "The lean home has done its boot work" (docs/performance.md §۳.۳۱): the page hydrated, every island is in and the
 * search page's code is warm (leanHome.tsx marks it at the end of its idle chain) — or the visitor touched / typed /
 * scrolled, whichever comes first, and the browser then had an idle moment. Third-party analytics (GTM → GA,
 * Clarity; Metrika) wait for it, so their parse and run (~330 ms at CPU ×4) do not land in the first seconds,
 * when the page is still hydrating and the visitor's first tap is most likely.
 */
import { nextIdle } from './islands/island';

const INTERACTIONS = ['pointerdown', 'keydown', 'touchstart', 'scroll'] as const;
/** If the chain never gets there (a chunk failed to load…), analytics still load this long after the page started listening. */
export const SETTLE_CAP_MS = 20000;

let markSettled: () => void = () => {};
const settled = new Promise<void>(resolve => (markSettled = resolve));

/** Called once by the lean home when its idle chain is done. */
export const markBootSettled = () => markSettled();

let gate: Promise<void> | null = null;
/** Resolves once (see above). Safe to call many times. */
export const whenBootSettledOrInteraction = (): Promise<void> => {
  if (typeof window === 'undefined') return settled;
  gate ??= new Promise<void>(resolve => {
    setTimeout(markBootSettled, SETTLE_CAP_MS);
    const onInteract = () => {
      INTERACTIONS.forEach(type => window.removeEventListener(type, onInteract, true));
      // after the work the interaction itself started (a tap on the box warms the search page)
      void nextIdle(3000).then(resolve);
    };
    INTERACTIONS.forEach(type => window.addEventListener(type, onInteract, { capture: true, passive: true }));
    void settled.then(() => {
      INTERACTIONS.forEach(type => window.removeEventListener(type, onInteract, true));
      resolve();
    });
  });
  return gate;
};
