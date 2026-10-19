import { isSelfCardGuardEnabled } from './selfCardGuard';

describe('isSelfCardGuardEnabled', () => {
  beforeEach(() => window.localStorage.clear());

  it('is off by default', () => {
    expect(isSelfCardGuardEnabled('')).toBe(false);
  });

  it('?selfcard_guard=1 turns it on and remembers it', () => {
    expect(isSelfCardGuardEnabled('?selfcard_guard=1')).toBe(true);
    expect(isSelfCardGuardEnabled('')).toBe(true);
  });

  it('?selfcard_guard=0 turns it off again', () => {
    isSelfCardGuardEnabled('?selfcard_guard=1');
    expect(isSelfCardGuardEnabled('?selfcard_guard=0')).toBe(false);
    expect(isSelfCardGuardEnabled('')).toBe(false);
  });

  it('ignores any other value', () => {
    expect(isSelfCardGuardEnabled('?selfcard_guard=true')).toBe(false);
  });
});
