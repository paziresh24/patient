import { sendOpeningQueueEvent } from './openingQueue';

const sendEvent = jest.fn();
jest.mock('@/common/services/splunk', () => ({ splunkInstance: () => ({ sendEvent }) }));

describe('opening queue analytics', () => {
  beforeEach(() => sendEvent.mockClear());

  test('an event carries who, which office, the ticket and how far from the start, in booking_events/opening_queue', () => {
    sendOpeningQueueEvent(
      'get_turn_click',
      {
        slug: 'دکتر-نمونه',
        center_id: '305',
        user_center_id: 'uc-1',
        server_id: '15',
        opens_at: '2026-11-22T09:30:00.000Z',
        phase: 'open',
        now: Date.parse('2026-11-22T09:30:02.340Z'),
        user_id: 19514925,
        ticket_id: 't-1',
        ticket_state: 'waiting',
      },
      { is_login: true },
    );
    expect(sendEvent).toHaveBeenCalledTimes(1);
    const { group, type, event } = sendEvent.mock.calls[0][0];
    expect(group).toBe('opening_queue');
    expect(type).toBe('get_turn_click');
    expect(event).toMatchObject({
      slug: 'دکتر-نمونه',
      center_id: '305',
      user_center_id: 'uc-1',
      server_id: '15',
      phase: 'open',
      seconds_from_open: 2.3,
      user_id: '19514925',
      ticket_id: 't-1',
      ticket_state: 'waiting',
      is_login: true,
    });
    expect(typeof event.user_agent).toBe('string');
  });

  test('analytics that fails never throws into the page', () => {
    sendEvent.mockImplementationOnce(() => {
      throw new Error('down');
    });
    expect(() => sendOpeningQueueEvent('phase_view', { slug: 's', center_id: '1' })).not.toThrow();
  });
});
