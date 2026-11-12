import { isSmart404On, turnSmart404Off } from './flag';

describe('smart404 flag', () => {
  beforeEach(() => window.localStorage.clear());

  it('is off by default', () => {
    expect(isSmart404On('')).toBe(false);
  });

  it('?smart404=1 turns it on and it stays on without the parameter', () => {
    expect(isSmart404On('?smart404=1')).toBe(true);
    expect(isSmart404On('')).toBe(true);
    expect(isSmart404On('?other=1')).toBe(true);
  });

  it('the old design B link (?smart404=2) opens the same page', () => {
    expect(isSmart404On('?smart404=2')).toBe(true);
    expect(isSmart404On('')).toBe(true);
    expect(isSmart404On('?smart404=3')).toBe(true);
  });

  it('?smart404=0 turns it off for good', () => {
    isSmart404On('?smart404=1');
    expect(isSmart404On('?smart404=0')).toBe(false);
    expect(isSmart404On('')).toBe(false);
  });

  it('any other value does not turn it on', () => {
    expect(isSmart404On('?smart404=true')).toBe(false);
    expect(isSmart404On('?smart404=yes')).toBe(false);
  });

  it('the ✕ of the preview turns it off', () => {
    isSmart404On('?smart404=1');
    turnSmart404Off();
    expect(isSmart404On('')).toBe(false);
  });

  it('storage throwing → off, never a crash', () => {
    const spy = jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(isSmart404On('')).toBe(false);
    spy.mockRestore();
  });
});
