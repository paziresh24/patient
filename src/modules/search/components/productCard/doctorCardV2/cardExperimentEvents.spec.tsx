/**
 * What the search card sends to Splunk since the full rollout (2026-11-24; index `search`, group `search_card_experiment`):
 * a card that failed to draw or a script error on a search page (`card_exp_error`) and a search whose new cards were not
 * drawn in time (`card_exp_held`); the search events carry `doctor_card_arm` (`cardArmTag`). The per-view
 * `card_exp_view` / `card_exp_ready` of the measured rollout are gone. Measurement can never break the page.
 */
const sendEvent = jest.fn();
jest.mock('@/common/services/splunk', () => ({ splunkInstance: () => ({ sendEvent, sendBatchEvent: jest.fn() }) }));

import { CARD_ARM_ATTR, CARD_READY_ATTR, CARD_TIMEOUT_ATTR, __holdCurrentSearch, __resetCardArm } from './experiment';
import { cardArmTag, trackCardArmError } from './cardExperimentClient';
import * as client from './cardExperimentClient';

const events = (type: string) => sendEvent.mock.calls.map(c => c[0]).filter(e => e.type === type);

describe('search card events', () => {
  beforeEach(() => {
    sendEvent.mockClear();
    [CARD_READY_ATTR, CARD_TIMEOUT_ATTR, CARD_ARM_ATTR].forEach(a => document.documentElement.removeAttribute(a));
    document.body.innerHTML = '';
  });
  afterEach(() => __resetCardArm());

  it('errors are sent for a card page only, at most ten per page load', () => {
    trackCardArmError(null, { where: 'x' });
    expect(events('card_exp_error')).toHaveLength(0);
    for (let i = 0; i < 15; i++) trackCardArmError('design2', { where: 'window_error', message: `e${i}` });
    expect(events('card_exp_error')).toHaveLength(10);
    expect(events('card_exp_error')[0].event).toMatchObject({ arm: 'design2', qa: false, where: 'window_error' });
  });

  it('the arm tag on views and clicks is the design, held or not', () => {
    window.history.replaceState({}, '', '/s/tehran/');
    document.documentElement.setAttribute(CARD_ARM_ATTR, 'design2');
    __holdCurrentSearch();
    expect(cardArmTag()).toBe('design2');
    window.history.replaceState({}, '', '/');
  });

  it('the per-view rollout events are gone (no card_exp_view / card_exp_ready sender)', () => {
    expect((client as Record<string, unknown>).trackCardArmView).toBeUndefined();
  });

  it('a Splunk client that throws never breaks the page', () => {
    sendEvent.mockImplementation(() => {
      throw new Error('down');
    });
    expect(() => trackCardArmError('design2', { where: 'x' })).not.toThrow();
    sendEvent.mockReset();
  });
});
