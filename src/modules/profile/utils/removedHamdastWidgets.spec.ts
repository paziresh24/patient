import { hasCallableDataEndpoint } from './removedHamdastWidgets';

describe('hasCallableDataEndpoint', () => {
  it('skips the retired cywoc24 widget by id or app', () => {
    expect(hasCallableDataEndpoint({ id: 'aed80eahprc1qs0', data_endpoint: '/x' })).toBe(false);
    expect(hasCallableDataEndpoint({ id: 'other', app: 'cywoc24', data_endpoint: '/x' })).toBe(false);
  });

  it('keeps other widgets that have a data endpoint', () => {
    expect(hasCallableDataEndpoint({ id: 'q2fgq5glc7cj06n', app: 'vira', data_endpoint: '/x' })).toBe(true);
  });

  it('skips widgets without a data endpoint', () => {
    expect(hasCallableDataEndpoint({ id: 'q2fgq5glc7cj06n' })).toBe(false);
    expect(hasCallableDataEndpoint(null)).toBe(false);
  });
});
