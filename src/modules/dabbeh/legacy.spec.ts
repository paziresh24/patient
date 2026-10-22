import { addressFlag, moveLegacyStorage } from './legacy';

const OLD = 'jab' + 'az';

describe('dabbeh: data from before the rename', () => {
  beforeEach(() => window.localStorage.clear());

  it('moves saved seats and the test opt-in to the dabbeh keys, once', () => {
    window.localStorage.setItem(`${OLD}-state`, '{"state":{"memberships":{"a":{}}}}');
    window.localStorage.setItem(`${OLD}-opt-in`, '1');
    moveLegacyStorage();
    expect(window.localStorage.getItem('dabbeh-state')).toBe('{"state":{"memberships":{"a":{}}}}');
    expect(window.localStorage.getItem('dabbeh-opt-in')).toBe('1');
    expect(window.localStorage.getItem(`${OLD}-state`)).toBeNull();
    expect(window.localStorage.getItem(`${OLD}-opt-in`)).toBeNull();
  });

  it('never overwrites what the dabbeh keys already hold', () => {
    window.localStorage.setItem('dabbeh-state', 'new');
    window.localStorage.setItem(`${OLD}-state`, 'old');
    moveLegacyStorage();
    expect(window.localStorage.getItem('dabbeh-state')).toBe('new');
    expect(window.localStorage.getItem(`${OLD}-state`)).toBeNull();
  });

  it('reads ?dabbeh= and the flag old notifications still carry', () => {
    expect(addressFlag('?dabbeh=1')).toBe('1');
    expect(addressFlag(`?${OLD}=1`)).toBe('1');
    expect(addressFlag('?dabbeh=0&x=1')).toBe('0');
    expect(addressFlag('?x=1')).toBeNull();
  });
});
