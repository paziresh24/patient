/**
 * @jest-environment jsdom
 */
import { decideHamiFront, parseForce, willUseNativeFront } from './hamiFront';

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

describe('willUseNativeFront (before React, in the browser)', () => {
  const setUrl = (search: string) => window.history.replaceState({}, '', `/_/chats/${search}`);
  afterEach(() => {
    document.documentElement.removeAttribute('data-floating-bottom-nav');
    setUrl('');
  });

  it('is off on the website and in older app builds, so nothing of the messenger is downloaded', () => {
    expect(willUseNativeFront()).toBe(false);
  });

  it('is on inside the new app', () => {
    document.documentElement.setAttribute('data-floating-bottom-nav', '');
    expect(willUseNativeFront()).toBe(true);
  });

  it('follows ?native=1 and ?legacy=1', () => {
    setUrl('?native=1');
    expect(willUseNativeFront()).toBe(true);
    document.documentElement.setAttribute('data-floating-bottom-nav', '');
    setUrl('?legacy=1');
    expect(willUseNativeFront()).toBe(false);
  });
});
