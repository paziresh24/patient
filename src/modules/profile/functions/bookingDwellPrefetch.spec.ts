import { DWELL_MS, DWELL_PREFETCH_CAP, startBookingDwellPrefetch } from './bookingDwellPrefetch';

type Entry = { target: Element; isIntersecting: boolean; intersectionRatio: number };
let observers: { cb: (e: Entry[]) => void; observed: Set<Element> }[] = [];

class FakeIO {
  observed = new Set<Element>();
  constructor(public cb: (e: Entry[]) => void) {
    observers.push(this);
  }
  observe(el: Element) {
    this.observed.add(el);
  }
  unobserve(el: Element) {
    this.observed.delete(el);
  }
  disconnect() {
    this.observed.clear();
  }
}

const show = (el: Element, ratio = 1) =>
  observers.forEach(o => o.observed.has(el) && o.cb([{ target: el, isIntersecting: ratio > 0, intersectionRatio: ratio }]));
const hide = (el: Element) => show(el, 0);

const card = (root: HTMLElement, slug: string) => {
  const a = document.createElement('a');
  a.href = `/dr/${encodeURIComponent(slug)}/`;
  root.appendChild(a);
  return a;
};

/** The patient scrolled the results: from now on a card needs the 1s pause. */
const scrolled = () => window.dispatchEvent(new Event('scroll'));

const setConnection = (connection: any) => Object.defineProperty(navigator, 'connection', { value: connection, configurable: true });

let root: HTMLElement;
beforeEach(() => {
  jest.useFakeTimers();
  observers = [];
  (global as any).IntersectionObserver = FakeIO;
  jest.spyOn(window, 'requestAnimationFrame').mockImplementation(cb => setTimeout(() => cb(0), 0) as any);
  setConnection(undefined);
  root = document.createElement('div');
  document.body.appendChild(root);
});
afterEach(() => {
  root.remove();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

it('first screen of results (no scroll yet): a card on screen is prefetched at once', () => {
  const onDwell = jest.fn();
  const a = card(root, 'a');
  const b = card(root, 'b');
  const stop = startBookingDwellPrefetch(root, onDwell);
  show(a);
  show(b, 0.5); // less than 60% on screen: not yet
  jest.advanceTimersByTime(0);
  expect(onDwell).toHaveBeenCalledTimes(1);
  expect(onDwell).toHaveBeenCalledWith('a');
  stop();
});

it('after the first scroll: a card on screen (≥60%) for 1s prefetches its doctor once, with the decoded slug', () => {
  const onDwell = jest.fn();
  const a = card(root, 'دکتر-تست-0');
  const stop = startBookingDwellPrefetch(root, onDwell);
  scrolled();
  show(a);
  jest.advanceTimersByTime(DWELL_MS - 1);
  expect(onDwell).not.toHaveBeenCalled();
  jest.advanceTimersByTime(1);
  expect(onDwell).toHaveBeenCalledWith('دکتر-تست-0');
  // scrolling away and back does not prefetch the same doctor again
  hide(a);
  show(a);
  jest.advanceTimersByTime(DWELL_MS * 2);
  expect(onDwell).toHaveBeenCalledTimes(1);
  stop();
});

it('a card scrolled past (<1s) or barely visible (<60%) is not prefetched', () => {
  const onDwell = jest.fn();
  const a = card(root, 'a');
  const b = card(root, 'b');
  startBookingDwellPrefetch(root, onDwell);
  scrolled();
  show(a);
  jest.advanceTimersByTime(DWELL_MS - 100);
  hide(a);
  show(b, 0.5);
  jest.advanceTimersByTime(DWELL_MS * 3);
  expect(onDwell).not.toHaveBeenCalled();
});

it('two links of the same doctor (photo + name) count as one', () => {
  const onDwell = jest.fn();
  const a1 = card(root, 'a');
  const a2 = card(root, 'a');
  startBookingDwellPrefetch(root, onDwell);
  show(a1);
  show(a2);
  jest.advanceTimersByTime(DWELL_MS);
  expect(onDwell).toHaveBeenCalledTimes(1);
});

it(`at most ${DWELL_PREFETCH_CAP} doctors per result set; a restart gives a new budget`, () => {
  const onDwell = jest.fn();
  const links = Array.from({ length: DWELL_PREFETCH_CAP + 3 }, (_, i) => card(root, `d${i}`));
  const stop = startBookingDwellPrefetch(root, onDwell);
  links.forEach(l => show(l));
  jest.advanceTimersByTime(DWELL_MS);
  expect(onDwell).toHaveBeenCalledTimes(DWELL_PREFETCH_CAP);
  stop();

  onDwell.mockClear();
  startBookingDwellPrefetch(root, onDwell);
  show(links[links.length - 1]);
  jest.advanceTimersByTime(DWELL_MS);
  expect(onDwell).toHaveBeenCalledWith(`d${links.length - 1}`);
});

it('cards rendered later (progressive render, next page) are observed too', () => {
  const onDwell = jest.fn();
  startBookingDwellPrefetch(root, onDwell);
  const late = card(root, 'late');
  return Promise.resolve().then(() => {
    jest.advanceTimersByTime(0); // MutationObserver → rAF scan
    show(late);
    jest.advanceTimersByTime(DWELL_MS);
    expect(onDwell).toHaveBeenCalledWith('late');
  });
});

it.each([
  ['Save-Data', { saveData: true, effectiveType: '4g' }],
  ['2G', { saveData: false, effectiveType: '2g' }],
  ['slow 2G', { saveData: false, effectiveType: 'slow-2g' }],
])('nothing on a constrained connection (%s)', (_, connection) => {
  setConnection(connection);
  const onDwell = jest.fn();
  const a = card(root, 'a');
  startBookingDwellPrefetch(root, onDwell);
  show(a);
  jest.advanceTimersByTime(DWELL_MS);
  expect(onDwell).not.toHaveBeenCalled();
});

it('a connection that drops to 2G mid-pause stops it', () => {
  setConnection({ effectiveType: '4g' });
  const onDwell = jest.fn();
  const a = card(root, 'a');
  startBookingDwellPrefetch(root, onDwell);
  show(a);
  setConnection({ effectiveType: '2g' });
  jest.advanceTimersByTime(DWELL_MS);
  expect(onDwell).not.toHaveBeenCalled();
});

it('stop() cancels a pending pause; other origins and non-profile links are ignored', () => {
  const onDwell = jest.fn();
  const a = card(root, 'a');
  const other = document.createElement('a');
  other.href = 'https://example.com/dr/x/';
  root.appendChild(other);
  const stop = startBookingDwellPrefetch(root, onDwell);
  show(other);
  show(a);
  stop();
  jest.advanceTimersByTime(DWELL_MS);
  expect(onDwell).not.toHaveBeenCalled();
});
