import { BATCH_SIZE, canLoadMore, needsServerPage, nextLimit, triggerIndex } from './batching';

describe('infinite scroll batching', () => {
  it('batches of 10', () => {
    expect(BATCH_SIZE).toBe(10);
    expect(nextLimit(10)).toBe(20);
  });

  it('the 8th review of the first batch triggers the next', () => {
    expect(triggerIndex(10, true)).toBe(7);
  });

  it('then the 8th of each next batch (18th, 28th)', () => {
    expect(triggerIndex(20, true)).toBe(17);
    expect(triggerIndex(30, true)).toBe(27);
  });

  it('a short last batch triggers on its last review', () => {
    expect(triggerIndex(13, true)).toBe(12);
    expect(triggerIndex(3, true)).toBe(2);
  });

  it('no trigger when nothing more can load or the list is empty', () => {
    expect(triggerIndex(10, false)).toBeNull();
    expect(triggerIndex(0, true)).toBeNull();
  });

  it('can load more when filtered items exceed the limit or the server has pages', () => {
    expect(canLoadMore(25, 10, false)).toBe(true);
    expect(canLoadMore(10, 10, true)).toBe(true);
    expect(canLoadMore(10, 10, false)).toBe(false);
  });

  it('asks the server only while the filtered list cannot fill the limit', () => {
    expect(needsServerPage(4, 10, true)).toBe(true);
    expect(needsServerPage(10, 10, true)).toBe(false);
    expect(needsServerPage(4, 10, false)).toBe(false);
  });
});
