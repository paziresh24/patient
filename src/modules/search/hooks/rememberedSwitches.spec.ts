import { resetRememberedSwitches, withRememberedSwitches } from './rememberedSwitches';

type F = { name: string; title: string; type: string; items?: unknown[]; disabled?: boolean };
const radio = (name: string): F => ({ name, title: name, type: 'radio', items: [] });
const sw = (name: string): F => ({ name, title: name, type: 'switch', items: [] });

describe('withRememberedSwitches', () => {
  beforeEach(() => resetRememberedSwitches());

  it('returns the same list when nothing is missing', () => {
    const list = [radio('gender'), sw('good'), sw('popular'), sw('wait')];
    expect(withRememberedSwitches('tehran|derm', list)).toBe(list);
  });

  it('puts a switch the API left out back in its place, disabled', () => {
    withRememberedSwitches('tehran|derm', [radio('gender'), sw('good'), sw('popular'), sw('wait'), { name: 'price', title: 'p', type: 'slider_with_count' }]);
    const out = withRememberedSwitches('tehran|derm', [radio('gender'), sw('good'), sw('popular'), { name: 'price', title: 'p', type: 'slider_with_count' }]);
    expect(out.map(f => f.name)).toEqual(['gender', 'good', 'popular', 'wait', 'price']);
    expect(out.find(f => f.name === 'wait')).toMatchObject({ type: 'switch', disabled: true });
    expect(out.find(f => f.name === 'good')?.disabled).toBeUndefined();
  });

  it('keeps the API order when the first answer was the partial one', () => {
    withRememberedSwitches('k', [sw('popular'), sw('rx')]);
    withRememberedSwitches('k', [sw('good'), sw('popular'), sw('wait'), sw('rx')]);
    const out = withRememberedSwitches('k', [radio('gender'), sw('rx')]);
    expect(out.map(f => f.name)).toEqual(['gender', 'good', 'popular', 'wait', 'rx']);
  });

  it('does not carry switches over to another city / specialty', () => {
    withRememberedSwitches('tehran|derm', [sw('good'), sw('wait')]);
    const list = [sw('good')];
    expect(withRememberedSwitches('qom|derm', list)).toBe(list);
  });

  it('places them after the radios when the answer has no switch at all, and does not learn from a stale answer', () => {
    withRememberedSwitches('k', [radio('gender'), sw('good')]);
    const out = withRememberedSwitches('k', [radio('gender'), radio('degree'), { name: 'price', title: 'p', type: 'slider_with_count' }]);
    expect(out.map(f => f.name)).toEqual(['gender', 'degree', 'good', 'price']);
    withRememberedSwitches('k', [sw('other')], false);
    expect(withRememberedSwitches('k', [sw('good')]).map(f => f.name)).toEqual(['good']);
  });
});
