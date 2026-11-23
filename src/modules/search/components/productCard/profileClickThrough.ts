/**
 * A tap on a doctor card's plain parts (rating, review count, specialty, tags, address, first turn, price line, the empty
 * space between them) opens the doctor's profile, the same as a tap on the name.
 *
 * Mohammad 2026-11-23: «روی امتیاز و تگ‌ها و این‌ها وقتی کلیک می‌کنیم نمی‌رود توی پروفایل … باید برود توی پروفایل».
 *
 * How: the card's own name link is clicked, so the address, its parameters, `target` and the analytics call are exactly
 * the name's. The link stays the only real `<a>` (Google, open in a new tab), no link is nested in another, and the server
 * HTML is unchanged: this is a click handler only.
 *
 * Left alone, each keeping its own behaviour:
 * - anything interactive: a link (photo, name, the visit buttons), a button (bookmark, share, a badge's explanation), a
 *   field, anything marked `role=button|link|dialog`, a tooltip (`data-card-tip`), a part marked `data-card-own-click`,
 *   and the parts a card names itself (`alsoOwn`: today's card's buttons row and badge chips). The new card's visit
 *   boxes sit outside the part that listens (`doctorCardV2` `profile`);
 * - a click with a modifier key or another mouse button (the browser's own new tab or window stays on the real link);
 * - a click that ends a text selection;
 * - a click whose default was already prevented (a tooltip that closed on this tap, for example).
 */
export const OWN_CLICK =
  'a[href],button,input,select,textarea,label,summary,[role="button"],[role="link"],[role="dialog"],[data-card-tip],[data-card-own-click]';

export type CardClick = Pick<
  MouseEvent,
  'button' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'altKey' | 'defaultPrevented' | 'target' | 'currentTarget'
>;

/** `alsoOwn`: more parts of this card that keep their own click (a selector), e.g. today's card's buttons row. */
export function shouldOpenProfile(event: CardClick, alsoOwn?: string): boolean {
  if (event.defaultPrevented || event.button !== 0) return false;
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return false;
  const target = event.target instanceof Element ? event.target : (event.target as Node | null)?.parentElement ?? null;
  const card = event.currentTarget instanceof Element ? event.currentTarget : null;
  if (!target || !card || !card.contains(target)) return false;
  const own = target.closest(alsoOwn ? `${OWN_CLICK},${alsoOwn}` : OWN_CLICK);
  if (own && card.contains(own)) return false;
  if (typeof window !== 'undefined') {
    const selection = window.getSelection?.();
    if (selection && !selection.isCollapsed && selection.toString().trim()) return false;
  }
  return true;
}

let forwarding = false;
/**
 * True while the name link is being clicked on behalf of a tap on a plain part. A wrapper that already counted that tap
 * (DR-56 rows `cardClick`, capture phase) skips this second click: one tap, one event.
 */
export const isForwardedProfileClick = () => forwarding;

/** Opens the profile through `link` (the card's name link) when the click landed on a plain part of the card. */
export function openProfileOnPlainClick(event: CardClick, link: Element | null | undefined, alsoOwn?: string): boolean {
  if (!(link instanceof HTMLAnchorElement) || !link.isConnected || !link.getAttribute('href') || !shouldOpenProfile(event, alsoOwn)) return false;
  forwarding = true;
  try {
    link.click();
  } finally {
    forwarding = false;
  }
  return true;
}
