import { decideHamiFront, parseForce } from './hamiFront';

describe('decideHamiFront', () => {
  it('waits until the client knows whether this is the new app', () => {
    expect(decideHamiFront({ force: null, newApp: null })).toBe('pending');
  });

  it('gives the new app the native messenger and everyone else the old iframe', () => {
    expect(decideHamiFront({ force: null, newApp: true })).toBe('native');
    expect(decideHamiFront({ force: null, newApp: false })).toBe('legacy');
  });

  it('lets a forced choice win', () => {
    expect(decideHamiFront({ force: true, newApp: false })).toBe('native');
    expect(decideHamiFront({ force: false, newApp: true })).toBe('legacy');
    expect(decideHamiFront({ force: true, newApp: null })).toBe('native');
  });
});

describe('parseForce', () => {
  it('reads ?native and the build switch', () => {
    expect(parseForce('1', undefined)).toBe(true);
    expect(parseForce('0', '1')).toBe(false);
    expect(parseForce(undefined, '1')).toBe(true);
    expect(parseForce(undefined, undefined)).toBeNull();
    expect(parseForce(['1'], undefined)).toBe(true);
  });
});
