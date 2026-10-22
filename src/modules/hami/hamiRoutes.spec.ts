import { getHamiChatIdFromRoute, isHamiMainChatsRoute } from './hamiRoutes';

describe('hamiRoutes', () => {
  it('shows the bottom navigation only on the chat list', () => {
    expect(isHamiMainChatsRoute('/chats')).toBe(true);
    expect(isHamiMainChatsRoute('/chats/')).toBe(true);
    expect(isHamiMainChatsRoute('/')).toBe(true);
    expect(isHamiMainChatsRoute('/chats/123')).toBe(false);
    expect(isHamiMainChatsRoute('/chats/settings/two-factor')).toBe(false);
    expect(isHamiMainChatsRoute('/stories')).toBe(false);
  });

  it('reads the ticket id of an open conversation only', () => {
    expect(getHamiChatIdFromRoute('/chats/123')).toBe('123');
    expect(getHamiChatIdFromRoute('/chats')).toBeNull();
    expect(getHamiChatIdFromRoute('/chats/settings')).toBeNull();
    expect(getHamiChatIdFromRoute('/chats/settings/auto-reply')).toBeNull();
    expect(getHamiChatIdFromRoute('/stories/5')).toBeNull();
  });
});
