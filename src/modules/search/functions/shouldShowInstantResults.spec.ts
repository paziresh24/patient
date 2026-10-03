import { shouldShowInstantResults } from './shouldShowInstantResults';

const on = { isReady: true, features: { is_instant_search_enabled: true } };

describe('shouldShowInstantResults', () => {
  it('shows only when the flags loaded and the flag is on', () => {
    expect(shouldShowInstantResults('بنیامین', on)).toBe(true);
  });

  it.each([
    ['flags not loaded yet', { isReady: false, features: undefined }],
    ['not ready but a stale value says on', { isReady: false, features: { is_instant_search_enabled: true } }],
    ['flag off', { isReady: true, features: { is_instant_search_enabled: false } }],
    ['flag missing', { isReady: true, features: {} }],
    ['features missing', { isReady: true }],
    ['non-boolean flag value', { isReady: true, features: { is_instant_search_enabled: 'true' } }],
    ['no context', undefined],
  ])('hides: %s', (_name, growthbook) => {
    expect(shouldShowInstantResults('بنیامین', growthbook as any)).toBe(false);
  });

  it.each([['بن'], ['  بن  '], [''], [undefined], [null]])('hides when the typed text is shorter than 3: %p', terms => {
    expect(shouldShowInstantResults(terms, on)).toBe(false);
  });
});
