/**
 * RUM — which element made the biggest layout shift, named so a person can find it in the code.
 *
 * Why (2026-11-23): mobile CLS on /s/* rose (app, city root p75 0.163 → 0.218 week over week) and the
 * `largestShiftTarget` Next sends could not say where. 85% of the CLS mass was either the page's Plasmic
 * root or an empty string. web-vitals builds that selector from the node upward and stops at 100
 * characters, and one Plasmic class list alone is longer, so only the first, generic node survived.
 * When the user had already navigated away, the node was gone by the time CLS was reported.
 *
 * Here the node is described at the moment of the shift, while it is still in the page, from its
 * stable names only: `data-testid` / `data-preview` / `data-plasmic-name`, an id, or a class with the
 * Plasmic hash removed. Up to four ancestors, joined with `>`.
 *
 * Privacy (ghane/analytics-events-map): never text, never a URL, never a query string. The page is
 * sent as its template (`pageTemplate`), not as a path.
 */

export interface ShiftSource {
  /** the element that moved, e.g. `section[landing-row-online]>div.PlasmicSearchResults_freeBox` (often a big container) */
  node: string;
  /**
   * what is right above it in the page — usually what grew or appeared and pushed it (the cause). Chrome reports the
   * container that moved (live: the page's Plasmic root), not the block above it that changed.
   */
  before: string;
  /** how far it moved, px; + = down (pushed), − = up (something above shrank or went away) */
  dy: number;
  /** the value of that single shift entry */
  value: number;
  /** ms since navigation start */
  t: number;
  /** the page's pathname at the moment of the shift (used only to derive the template, never sent) */
  path: string;
  /** ms since the last tap/key before the shift; null if none (CLS ignores shifts within 500 ms of one) */
  sinceInput: number | null;
}

const MAX_DEPTH = 4;
const MAX_LEN = 200;
const NAME_ATTRS = ['data-testid', 'data-preview', 'data-plasmic-name'];
/** Plasmic's generated class: `PlasmicSearchResults_freeBox__a1Zy3` → `PlasmicSearchResults_freeBox` */
const PLASMIC_CLASS = /^(Plasmic[A-Za-z0-9]+_[A-Za-z0-9]+?)(?:__[A-Za-z0-9_-]{4,6})?$/;
/** a class worth keeping: plain words and dashes (no Tailwind arbitrary values, variants or numbers-only) */
const PLAIN_CLASS = /^[a-z][a-z-]{1,30}$/;

const clean = (value: string) => value.replace(/[^\w\-.]/g, '').slice(0, 48);

export function describeElement(el: Element): string {
  const tag = el.tagName.toLowerCase();
  for (const attr of NAME_ATTRS) {
    const value = clean(el.getAttribute(attr) ?? '');
    // a value with a number in it may be an id (`refund-destination-<id>`): never sent, like ids below
    if (value && !/\d{3,}/.test(value)) return `${tag}[${value}]`;
  }
  if (el.id && !/\d{3,}/.test(el.id)) return `${tag}#${clean(el.id)}`;
  const classes = String(el.getAttribute('class') ?? '')
    .split(/\s+/)
    .filter(Boolean);
  const plasmic = classes.map(c => PLASMIC_CLASS.exec(c)?.[1]).find(Boolean);
  if (plasmic) return `${tag}.${plasmic}`;
  const plain = classes.filter(c => PLAIN_CLASS.test(c) && !c.startsWith('plasmic')).slice(0, 2);
  return plain.length ? `${tag}.${plain.join('.')}` : tag;
}

export function describeNode(node: Node | null | undefined): string {
  if (!node) return '(none)';
  let el: Element | null = node.nodeType === 1 ? (node as Element) : node.parentElement;
  if (!el || !el.isConnected) return '(gone)';
  const parts: string[] = [];
  while (el && parts.length < MAX_DEPTH && el.tagName !== 'BODY' && el.tagName !== 'HTML') {
    parts.unshift(describeElement(el));
    el = el.parentElement;
  }
  return parts.join('>').slice(-MAX_LEN) || '(root)';
}

/** The element just before the moved one in the page: its previous sibling, or the nearest ancestor's. */
export function describeBefore(node: Node | null | undefined): string {
  let el: Element | null = !node ? null : node.nodeType === 1 ? (node as Element) : node.parentElement;
  if (!el || !el.isConnected) return '(gone)';
  while (el && !el.previousElementSibling && el.parentElement && el.parentElement.tagName !== 'BODY') el = el.parentElement;
  const prev = el?.previousElementSibling;
  return prev ? describeNode(prev) : '(none)';
}

type ShiftSourceEntry = { node?: Node | null; previousRect: DOMRectReadOnly; currentRect: DOMRectReadOnly };
type ShiftEntry = PerformanceEntry & { value: number; hadRecentInput: boolean; sources?: ShiftSourceEntry[] };

const area = (r: DOMRectReadOnly) => Math.max(0, r.width) * Math.max(0, r.height);
/** the source that moved the most screen: the larger of its two rects */
const moved = (s: ShiftSourceEntry) => Math.max(area(s.previousRect), area(s.currentRect));

let largest: ShiftSource | null = null;
let lastInput: number | null = null;
let started = false;

/** Records the single largest shift CLS counts (no recent input). Safe to call more than once. */
export function startShiftTracking(): void {
  if (started || typeof window === 'undefined' || typeof PerformanceObserver === 'undefined') return;
  started = true;
  try {
    const onInput = () => {
      lastInput = performance.now();
    };
    window.addEventListener('pointerdown', onInput, { capture: true, passive: true });
    window.addEventListener('keydown', onInput, { capture: true, passive: true });
    // back from the back/forward cache: a new life of the page, its CLS starts again (web-vitals does the same)
    window.addEventListener('pageshow', event => {
      if ((event as PageTransitionEvent).persisted) {
        largest = null;
        lastInput = null;
      }
    });
    new PerformanceObserver(list => {
      for (const entry of list.getEntries() as ShiftEntry[]) {
        if (entry.hadRecentInput || (largest && entry.value <= largest.value)) continue;
        let source: ShiftSourceEntry | null = null;
        for (const s of entry.sources ?? []) {
          if (!source || moved(s) > moved(source)) source = s;
        }
        largest = {
          node: describeNode(source?.node),
          before: describeBefore(source?.node),
          dy: source ? Math.round(source.currentRect.y - source.previousRect.y) : 0,
          value: Math.round(entry.value * 10000) / 10000,
          t: Math.round(entry.startTime),
          path: window.location.pathname,
          sinceInput: lastInput === null || lastInput > entry.startTime ? null : Math.round(entry.startTime - lastInput),
        };
      }
    }).observe({ type: 'layout-shift', buffered: true });
  } catch {
    // monitoring must never break the page
  }
}

export function largestShift(): ShiftSource | null {
  return largest;
}

/** tests only */
export function resetShiftTracking(): void {
  largest = null;
  lastInput = null;
  started = false;
}
