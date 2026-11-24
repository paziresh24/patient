import { sendMenuEvent } from './menuEvents';

const mockSend = jest.fn();
jest.mock('@/common/services/splunk', () => ({ splunkInstance: () => ({ sendEvent: mockSend }) }));

describe('sendMenuEvent', () => {
  it('sends the event under the mobile-menu group with the page path', () => {
    sendMenuEvent('link_click', { href: '/consult', title: 'مشاوره' });
    expect(mockSend).toHaveBeenCalledWith({
      group: 'mobile-menu',
      type: 'link_click',
      event: { page: '/', href: '/consult', title: 'مشاوره' },
    });
  });

  it('never throws when the sender fails', () => {
    mockSend.mockImplementationOnce(() => {
      throw new Error('boom');
    });
    expect(() => sendMenuEvent('menu_open')).not.toThrow();
  });
});
