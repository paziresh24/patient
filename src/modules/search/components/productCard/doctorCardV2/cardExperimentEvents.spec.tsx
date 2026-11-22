/**
 * What the measured rollout sends to Splunk (index `search`, group `search_card_experiment`): every field the analysis
 * needs per arm is on the events, and measurement can never break the page.
 */
const sendEvent = jest.fn();
jest.mock('@/common/services/splunk', () => ({ splunkInstance: () => ({ sendEvent, sendBatchEvent: jest.fn() }) }));

import { CARD_READY_ATTR, CARD_TIMEOUT_ATTR, __holdCurrentSearch, __resetCardArm } from './experiment';
import { cardArmTag, trackCardArmError, trackCardArmView } from './cardExperimentClient';
import { CARD_ARM_ATTR, __setCardExpStart } from './experiment';
import { CARD_FIXED_DEFAULT, __setCardFixed } from './experiment';

// the measured rollout's own path (before the fixed card, experiment.ts `cardFixed()`); the fixed card: fixedCard.spec.ts
beforeAll(() => __setCardFixed(null));
afterAll(() => __setCardFixed(CARD_FIXED_DEFAULT));

const events = (type: string) => sendEvent.mock.calls.map(c => c[0]).filter(e => e.type === type);
const flushFrames = () => new Promise(r => setTimeout(r, 30));

describe('card rollout events', () => {
  beforeEach(() => {
    sendEvent.mockClear();
    document.cookie = 'terminal_id=term-1; path=/';
    document.cookie = 'token=abc; path=/';
    window.localStorage.removeItem('doctor-home-device');
    [CARD_READY_ATTR, CARD_TIMEOUT_ATTR, 'data-dcard-arm'].forEach(a => document.documentElement.removeAttribute(a));
    document.body.innerHTML = '';
  });
  afterEach(() => __resetCardArm());

  it('card_exp_view carries the arm, bucket, window, device, login and doctor flags, and the page fields', () => {
    trackCardArmView('design1', { held: false, query_id: 'q1', user_type: 'normal-user', user_id: 7, pathname: '/s/tehran/' });
    const [view] = events('card_exp_view');
    expect(view.group).toBe('search_card_experiment');
    expect(view.event).toMatchObject({
      experiment: 'doctor_card_v2_live',
      arm: 'design1',
      held: false,
      query_id: 'q1',
      user_type: 'normal-user',
      user_id: 7,
      logged_in: true,
      doctor_device: false,
      pathname: '/s/tehran/',
    });
    expect(typeof view.event.bucket).toBe('number');
    expect(typeof view.event.viewport_width).toBe('number');
    expect(typeof view.event.ua).toBe('string');
  });

  it('card_exp_ready is sent once, when a design arm’s list is shown, with how many new and today’s cards were on it', async () => {
    document.body.innerHTML =
      '<div data-doctor-slug="a" data-doctor-card-v2="icon"></div><div data-doctor-slug="b" data-doctor-card-v2="icon"></div><div data-doctor-slug="c"></div>';
    trackCardArmView('design2', { query_id: 'q2' });
    await flushFrames();
    expect(events('card_exp_ready')).toHaveLength(0); // list still hidden
    document.documentElement.setAttribute(CARD_READY_ATTR, '');
    await flushFrames();
    document.documentElement.removeAttribute(CARD_READY_ATTR);
    document.documentElement.setAttribute(CARD_READY_ATTR, '');
    await flushFrames();
    const ready = events('card_exp_ready');
    expect(ready).toHaveLength(1);
    expect(ready[0].event).toMatchObject({ arm: 'design2', query_id: 'q2', v2_cards: 2, current_cards: 1, timed_out: false });
    expect(typeof ready[0].event.ms_since_load).toBe('number');
  });

  it('the failsafe is visible in the numbers: timed_out on the ready event', async () => {
    trackCardArmView('design1', { query_id: 'q3' });
    __holdCurrentSearch();
    document.documentElement.setAttribute(CARD_READY_ATTR, '');
    await flushFrames();
    expect(events('card_exp_ready')[0].event.timed_out).toBe(true);
  });

  it('control hides nothing: its ready event goes at once', async () => {
    trackCardArmView('control', { query_id: 'q4' });
    await flushFrames();
    expect(events('card_exp_ready')[0].event).toMatchObject({ arm: 'control', v2_cards: 0 });
  });

  it('the ready event says how fast the page reached the visitor, for every arm (control too), never failing', async () => {
    // jsdom has no navigation/paint entries: give the page the browser's records
    const perf = performance as unknown as Record<string, unknown>;
    const saved = { byType: perf.getEntriesByType, byName: perf.getEntriesByName };
    perf.getEntriesByType = (t: string) => (t === 'navigation' ? [{ responseStart: 412.4, type: 'navigate' }] : []);
    perf.getEntriesByName = (n: string) => (n === 'first-contentful-paint' ? [{ startTime: 1180.6 }] : []);
    document.documentElement.setAttribute('data-dcard-arm', 'control');
    trackCardArmView('control', { held: false, query_id: 'q9' });
    await flushFrames();
    expect(events('card_exp_ready')[0].event).toMatchObject({ arm: 'control', ttfb_ms: 412, fcp_ms: 1181, nav_type: 'navigate', server_drawn: false });
    expect(events('card_exp_ready')[0].event).toHaveProperty('lcp_ms');
    perf.getEntriesByType = saved.byType;
    perf.getEntriesByName = saved.byName;
  });

  it('errors are sent for a visitor in an arm only, at most ten per page load', () => {
    trackCardArmError(null, { where: 'x' });
    expect(events('card_exp_error')).toHaveLength(0);
    for (let i = 0; i < 15; i++) trackCardArmError('design1', { where: 'window_error', message: `e${i}` });
    expect(events('card_exp_error')).toHaveLength(10);
  });

  it('the arm tag on views and clicks is the assigned arm, held or not (held is read from card_exp_view / card_exp_ready)', () => {
    __setCardExpStart('2026-11-10T10:00:00+03:30');
    jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-11-10T10:30:00+03:30'));
    window.history.replaceState({}, '', '/s/tehran/');
    document.documentElement.setAttribute(CARD_ARM_ATTR, 'design1');
    __holdCurrentSearch();
    expect(cardArmTag()).toBe('design1');
    document.documentElement.setAttribute('data-dcard-qa', '');
    expect(cardArmTag()).toBe('qa_design1');
    document.documentElement.removeAttribute('data-dcard-qa');
    jest.restoreAllMocks();
    window.history.replaceState({}, '', '/');
  });

  it('card_exp_held-free view still says held, and the ready event the wait from this search’s view', async () => {
    trackCardArmView('design2', { query_id: 'q6', held: true });
    document.documentElement.setAttribute(CARD_READY_ATTR, '');
    await flushFrames();
    expect(events('card_exp_view')[0].event.held).toBe(true);
    expect(typeof events('card_exp_ready')[0].event.ms_since_view).toBe('number');
  });

  it('a Splunk client that throws never breaks the page', () => {
    sendEvent.mockImplementation(() => {
      throw new Error('down');
    });
    expect(() => trackCardArmView('design1', { query_id: 'q5' })).not.toThrow();
    sendEvent.mockReset();
  });
});
