import { decideHamiFront, parseForce } from './hamiFront';

describe('decideHamiFront', () => {
  const base = { force: null, flagsReady: false, flagOn: false, waitedOut: false };

  it('waits for the flags, then follows them', () => {
    expect(decideHamiFront(base)).toBe('pending');
    expect(decideHamiFront({ ...base, flagsReady: true, flagOn: true })).toBe('native');
    expect(decideHamiFront({ ...base, flagsReady: true, flagOn: false })).toBe('legacy');
  });

  it('falls back to the old iframe when the flags never arrive', () => {
    expect(decideHamiFront({ ...base, waitedOut: true })).toBe('legacy');
  });

  it('lets a forced choice win over the flag', () => {
    expect(decideHamiFront({ ...base, force: true, flagsReady: true, flagOn: false })).toBe('native');
    expect(decideHamiFront({ ...base, force: false, flagsReady: true, flagOn: true })).toBe('legacy');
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
