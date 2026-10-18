import { getCallIdFromQuery, toHamiIframeSrc, toHamiPathFromAppRoute, withCallParam } from './chatsRouting';

describe('getCallIdFromQuery', () => {
  it('takes a numeric id, also from the first item of a repeated param', () => {
    expect(getCallIdFromQuery('41')).toBe('41');
    expect(getCallIdFromQuery(['41', '7'])).toBe('41');
  });

  it.each([undefined, '', 'abc', '4 1', '41&x=1', '../1', '1234567890123', ['x'], 41])('rejects %p', value => {
    expect(getCallIdFromQuery(value)).toBeNull();
  });
});

describe('withCallParam', () => {
  it('hands the call id to a chat detail path', () => {
    expect(withCallParam('/chats/7', '41')).toBe('/chats/7?call=41');
    expect(withCallParam('/chats/7/', '41')).toBe('/chats/7/?call=41');
  });

  it('leaves everything else alone', () => {
    expect(withCallParam('/chats/7', null)).toBe('/chats/7');
    expect(withCallParam('/', '41')).toBe('/');
    expect(withCallParam('/stories/3', '41')).toBe('/stories/3');
    expect(withCallParam('/chats/7?x=1', '41')).toBe('/chats/7?x=1');
  });

  it('builds the iframe URL the app route /_/chats/7?call=41 needs', () => {
    const path = withCallParam(toHamiPathFromAppRoute(['7']), getCallIdFromQuery('41'));
    expect(toHamiIframeSrc(path)).toBe('https://hami.paziresh24.com/chats/7?call=41');
  });
});
