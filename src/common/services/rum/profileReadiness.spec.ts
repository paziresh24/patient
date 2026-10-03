import { watchProfileReadiness } from './profileReadiness';

describe('profile readiness RUM', () => {
  let frames: Map<number, FrameRequestCallback>;
  let nextFrame: number;
  const flushFrames = () => {
    for (const [id, callback] of [...frames]) {
      frames.delete(id);
      callback(performance.now());
    }
  };
  const paint = () => { flushFrames(); flushFrames(); };
  const tick = async () => { await Promise.resolve(); };
  const mount = (slug = 'secret-doctor') => {
    document.body.innerHTML = `<main data-profile-rum-slug="${slug}" data-profile-content-ready="true"><h1>Private name</h1><button data-profile-booking-cta="presence" disabled>Book</button></main>`;
    const main = document.querySelector('main')!;
    const button = document.querySelector('button')!;
    main.getBoundingClientRect = button.getBoundingClientRect = () => ({ x: 10, y: 10, left: 10, top: 10, right: 110, bottom: 50, width: 100, height: 40, toJSON() {} });
    document.elementFromPoint = () => button;
    return { main, button };
  };
  const begin = (send = jest.fn()) => {
    const stop = watchProfileReadiness({ slug: 'secret-doctor', startedAt: performance.now(), transitionId: 'random-transition', fromRoute: '/s/[[...params]]' }, send);
    stop.routeComplete();
    return { send, stop };
  };
  beforeEach(() => {
    jest.useFakeTimers();
    frames = new Map(); nextFrame = 0;
    window.requestAnimationFrame = callback => { frames.set(++nextFrame, callback); return nextFrame; };
    window.cancelAnimationFrame = id => { frames.delete(id); };
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
  });
  afterEach(() => { jest.clearAllTimers(); jest.useRealTimers(); document.body.innerHTML = ''; });

  it('reports painted real content once, then an enabled CTA arriving later', async () => {
    const { button } = mount();
    const { send, stop } = begin();
    flushFrames();
    expect(send).not.toHaveBeenCalled();
    flushFrames();
    expect(send.mock.calls.map(([p]) => p.milestone)).toEqual(['profile_content_ready']);
    button.disabled = false; await tick(); paint();
    expect(send.mock.calls.map(([p]) => p.milestone)).toEqual(['profile_content_ready', 'booking_cta_ready']);
    button.disabled = true; button.disabled = false; await tick(); paint();
    expect(send).toHaveBeenCalledTimes(2);
    expect(Object.keys(send.mock.calls[1][0]).sort()).toEqual(['elapsed_ms', 'from_route', 'milestone', 'to_route', 'transition_id']);
    expect(JSON.stringify(send.mock.calls)).not.toMatch(/secret-doctor|Private name|https|query/);
    stop();
  });

  it('never credits a preview, another doctor, skeleton, disabled CTA, or overlay', async () => {
    const { main, button } = mount('another-doctor');
    const { send, stop } = begin(); paint(); expect(send).not.toHaveBeenCalled();
    main.dataset.profileRumSlug = 'secret-doctor'; main.setAttribute('aria-hidden', 'true'); await tick(); paint();
    expect(send).not.toHaveBeenCalled();
    main.removeAttribute('aria-hidden'); button.disabled = false; button.setAttribute('aria-busy', 'true'); await tick(); paint();
    expect(send.mock.calls.map(([p]) => p.milestone)).toEqual(['profile_content_ready']);
    button.removeAttribute('aria-busy'); document.elementFromPoint = () => document.body; await tick(); paint();
    expect(send).toHaveBeenCalledTimes(1);
    stop();
  });

  it('invalidates pending frames on cancellation and suppresses hidden-tab success', () => {
    mount(); const { send, stop } = begin(); flushFrames(); stop(); flushFrames();
    expect(send).not.toHaveBeenCalled();
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    const hidden = begin(); paint(); expect(hidden.send).not.toHaveBeenCalled(); hidden.stop();
  });

  it('does not credit an offscreen CTA while the page loading overlay blocks interaction', async () => {
    const { main, button } = mount(); button.disabled = false;
    button.getBoundingClientRect = () => ({ x: 10, y: 2000, left: 10, top: 2000, right: 110, bottom: 2040, width: 100, height: 40, toJSON() {} });
    main.dataset.profileInteractive = 'false';
    const { send, stop } = begin(); paint();
    expect(send.mock.calls.map(([p]) => p.milestone)).toEqual(['profile_content_ready']);
    main.dataset.profileInteractive = 'true'; await tick(); paint();
    expect(send.mock.calls.map(([p]) => p.milestone)).toEqual(['profile_content_ready', 'booking_cta_ready']); stop();
  });

  it('rechecks when a browser view transition ends without changing the profile DOM', async () => {
    const { button } = mount(); button.disabled = false;
    document.elementFromPoint = () => document.body;
    const { send, stop } = begin(); paint();
    expect(send).toHaveBeenCalledTimes(1);
    document.elementFromPoint = () => button;
    document.documentElement.setAttribute('data-route-dir', 'forward');
    await tick(); paint();
    expect(send.mock.calls[1][0].milestone).toBe('booking_cta_ready');
    stop(); document.documentElement.removeAttribute('data-route-dir');
  });
});
