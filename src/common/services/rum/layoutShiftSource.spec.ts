/**
 * @jest-environment jsdom
 */
import { describeBefore, describeElement, describeNode, largestShift, resetShiftTracking, startShiftTracking } from './layoutShiftSource';

beforeEach(() => {
  document.body.innerHTML = '';
});

const el = (html: string) => {
  const host = document.createElement('div');
  host.innerHTML = html;
  document.body.appendChild(host);
  return host;
};

describe('describeElement — stable names only', () => {
  it('prefers data-testid, data-preview, data-plasmic-name', () => {
    const h = el('<section data-testid="landing-row-online"></section><div data-preview="factor"></div><div data-plasmic-name="freeBox"></div>');
    expect(describeElement(h.children[0])).toBe('section[landing-row-online]');
    expect(describeElement(h.children[1])).toBe('div[factor]');
    expect(describeElement(h.children[2])).toBe('div[freeBox]');
  });

  it('drops the Plasmic hash and the generic plasmic_* classes', () => {
    const h = el('<div class="plasmic_all__SAkWn plasmic_root_reset PlasmicSearchResults_resultCardsVerticalStack2__x9Kq1"></div>');
    expect(describeElement(h.children[0])).toBe('div.PlasmicSearchResults_resultCardsVerticalStack2');
  });

  it('keeps plain words, not Tailwind arbitrary values or variants', () => {
    const h = el('<div class="w-full -my-[3px] [@media(max-width:767px)]:-mx-1 bg-white rounded-lg md:h-full"></div>');
    expect(describeElement(h.children[0])).toBe('div.w-full.bg-white');
  });

  it('a data- name with a number in it is treated like an id: not sent', () => {
    const h = el('<div data-testid="refund-destination-48213" class="flex"></div>');
    expect(describeElement(h.children[0])).toBe('div.flex');
  });

  it('never carries text, a non-ASCII name or an id that looks like a number', () => {
    const h = el('<div id="user-1234567" data-testid="دکتر علی">دکتر علی ۰۹۱۲</div><p id="results">x</p>');
    expect(describeElement(h.children[0])).toBe('div');
    expect(describeElement(h.children[1])).toBe('p#results');
  });
});

describe('describeNode — up to four ancestors', () => {
  it('joins the chain from the outermost kept ancestor', () => {
    const h = el('<main><section data-testid="row"><div class="flex"><a class="card"><span>t</span></a></div></section></main>');
    const span = h.querySelector('span')!;
    expect(describeNode(span)).toBe('section[row]>div.flex>a.card>span');
    expect(describeNode(span.firstChild)).toBe('section[row]>div.flex>a.card>span');
  });

  it('says so when the node is already gone or missing', () => {
    const detached = document.createElement('div');
    expect(describeNode(detached)).toBe('(gone)');
    expect(describeNode(null)).toBe('(none)');
  });
});

describe('describeBefore — what sits right above the moved element (usually the cause)', () => {
  it('the previous sibling, or the nearest ancestor\'s when the element is first in its parent', () => {
    const h = el('<header data-testid="banner"></header><main><div class="flex"><section data-testid="results"></section></div></main>');
    expect(describeBefore(h.querySelector('main'))).toBe('div>header[banner]');
    expect(describeBefore(h.querySelector('section'))).toBe('div>header[banner]');
  });

  it('nothing above, or already gone', () => {
    const h = el('<main></main>');
    expect(describeBefore(h.querySelector('main'))).toBe('(none)');
    expect(describeBefore(document.createElement('div'))).toBe('(gone)');
  });
});

describe('startShiftTracking — the largest shift CLS counts', () => {
  let callback: (list: { getEntries: () => unknown[] }) => void;
  const rect = (w: number, h: number, y = 0) => ({ width: w, height: h, y }) as DOMRectReadOnly;
  const shift = (value: number, startTime: number, sources: { node: Node; w: number; h: number; dy?: number }[], hadRecentInput = false) =>
    callback({
      getEntries: () => [
        {
          value,
          startTime,
          hadRecentInput,
          sources: sources.map(s => ({ node: s.node, previousRect: rect(s.w, s.h, 100), currentRect: rect(s.w, s.h, 100 + (s.dy ?? 0)) })),
        },
      ],
    });

  beforeEach(() => {
    resetShiftTracking();
    (global as any).PerformanceObserver = class {
      constructor(cb: typeof callback) {
        callback = cb;
      }
      observe() {}
    };
    startShiftTracking();
  });

  it('keeps the largest entry, the source that moved the most screen, described at that moment', () => {
    const h = el('<section data-testid="small"></section><section data-testid="big"></section>');
    shift(0.02, 1000, [{ node: h.children[0], w: 10, h: 10 }]);
    shift(0.3, 20000, [
      { node: h.children[0], w: 10, h: 10 },
      { node: h.children[1], w: 400, h: 300, dy: 193 },
    ]);
    h.remove(); // the page changed afterwards: the name was already taken
    shift(0.1, 21000, [{ node: document.body, w: 1, h: 1 }]);
    expect(largestShift()).toMatchObject({ node: 'div>section[big]', before: 'div>section[small]', dy: 193, value: 0.3, t: 20000 });
  });

  it('ignores a shift right after input, and says how long after the last tap a counted one came', () => {
    const h = el('<div data-testid="results"></div>');
    jest.spyOn(performance, 'now').mockReturnValue(5000);
    window.dispatchEvent(new Event('pointerdown'));
    shift(0.5, 5100, [{ node: h.children[0], w: 100, h: 100 }], true);
    expect(largestShift()).toBeNull();
    shift(0.2, 6800, [{ node: h.children[0], w: 100, h: 100 }]);
    expect(largestShift()).toMatchObject({ node: 'div>div[results]', sinceInput: 1800 });
  });

  it('back from the back/forward cache: the record starts again', () => {
    const h = el('<div data-testid="results"></div>');
    shift(0.4, 3000, [{ node: h.children[0], w: 100, h: 100 }]);
    expect(largestShift()).not.toBeNull();
    const back = new Event('pageshow') as PageTransitionEvent;
    Object.defineProperty(back, 'persisted', { value: true });
    window.dispatchEvent(back);
    expect(largestShift()).toBeNull();
  });

  it('never throws when the browser has no layout-shift support', () => {
    resetShiftTracking();
    (global as any).PerformanceObserver = class {
      observe() {
        throw new TypeError('unsupported');
      }
    };
    expect(() => startShiftTracking()).not.toThrow();
    expect(largestShift()).toBeNull();
  });
});
