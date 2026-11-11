import { applyOptimistic, getOptimistic, resetOptimistic, setOptimistic, settleOptimistic } from './optimisticFilters';

describe('optimisticFilters', () => {
  beforeEach(() => resetOptimistic());
  afterEach(() => jest.useRealTimers());

  it('shows a removal at once and drops the key from the filters', () => {
    setOptimistic('good_behave_doctor', null);
    expect(applyOptimistic({ good_behave_doctor: 'true', gender: 'female' }, getOptimistic())).toEqual({ gender: 'female' });
  });

  it('shows a choice at once', () => {
    setOptimistic('result_type', 'فقط پزشکان');
    expect(applyOptimistic({}, getOptimistic())).toEqual({ result_type: 'فقط پزشکان' });
  });

  it('keeps the entry while the real data still disagrees, forgets it once it agrees', () => {
    setOptimistic('a', null);
    settleOptimistic({ a: 'true' });
    expect(getOptimistic()).toEqual({ a: null });
    settleOptimistic({});
    expect(getOptimistic()).toEqual({});
    setOptimistic('b', 'x');
    settleOptimistic({ b: 'y' });
    expect(getOptimistic()).toEqual({ b: 'x' });
    settleOptimistic({ b: 'x' });
    expect(getOptimistic()).toEqual({});
  });

  it('never sticks: an entry expires if the request never answers', () => {
    jest.useFakeTimers();
    setOptimistic('a', null);
    jest.advanceTimersByTime(12001);
    expect(getOptimistic()).toEqual({});
  });

  it('leaves other filters alone', () => {
    const base = { a: '1' };
    expect(applyOptimistic(base, {})).toBe(base);
  });
});
