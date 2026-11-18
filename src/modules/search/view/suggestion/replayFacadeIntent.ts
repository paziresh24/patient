import type { FacadeIntent, FacadeIntentTarget } from './searchBoxFacade';

/** Later gestures refine the first one: a click stays the click while the visitor goes on typing; Enter wins. */
export const mergeFacadeIntent = (previous: FacadeIntent | null, next: FacadeIntent): FacadeIntent => ({
  target: next.target === 'focus' && previous ? previous.target : next.target,
  typed: next.typed ?? previous?.typed ?? null,
});

const click = (element: Element | null | undefined) =>
  element?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));

/** Type into a React-controlled input the way the browser does: the native setter, then an `input` event (React's onChange). */
const typeInto = (input: HTMLInputElement, text: string) => {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  setter?.call(input, text);
  input.dispatchEvent(new Event('input', { bubbles: true }));
};

const OPENS_TEXT: FacadeIntentTarget[] = ['text', 'clear', 'focus', 'enter'];

/**
 * Replays on the freshly mounted Plasmic box what the visitor did to the facade, through the box's own DOM
 * handlers — so the same code runs as if the Plasmic box had been there all along: its open step (mobile
 * Splunk `suggestion_open`, desktop Clarity `searchBoxOpen`), its typing (GrowthBook `search_query`, debounce),
 * its Enter/search-icon URLs and its city dialog. `container` holds the Plasmic box (closed, as just mounted).
 */
export const replayFacadeIntent = (container: HTMLElement | null, intent: FacadeIntent | null) => {
  if (!container || !intent) return;
  // The closed box: #searchInput23 on mobile (Plasmic's inline box), #searchInput on desktop.
  const input = container.querySelector<HTMLInputElement>('#searchInput23') ?? container.querySelector<HTMLInputElement>('#searchInput');
  if (!input) return;
  const searchInputRoot = input.closest('[data-fragment-component]') ?? container;
  const { target, typed } = intent;

  // mousedown focuses the input before the click opens the box (on mobile the open box then focuses its own input)
  if (OPENS_TEXT.includes(target)) input.focus();

  if (target === 'clear') {
    // the × clears the text, then its click reaches the text area (open)
    typeInto(input, '');
    click(input);
  } else if (target === 'text') {
    click(input);
  } else if (target === 'searchIcon') {
    click(searchInputRoot.querySelector('svg.lucide-search'));
  } else if (target === 'city') {
    click(searchInputRoot.querySelector('[class*="freeBox__gfDby"]'));
  }

  if (typed !== null && target !== 'clear') {
    // on mobile the open box's input (#searchInput22) may already be there; the text is shared state either way
    const typingInput = container.ownerDocument.querySelector<HTMLInputElement>('#searchInput22') ?? input;
    if (typingInput.value !== typed) typeInto(typingInput, typed);
    if (container.ownerDocument.activeElement === typingInput) typingInput.setSelectionRange?.(typed.length, typed.length);
  }

  if (target === 'enter') {
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true }));
  }
};
