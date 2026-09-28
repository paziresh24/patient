import { act, render } from '@testing-library/react';
import { __resetProgressiveMount, IMMEDIATE_PER_PASS, markHydrated, useProgressiveMount } from './useProgressiveMount';

const Item = ({ id }: { id: number }) => {
  const ready = useProgressiveMount();
  return <div data-testid={`item-${id}`} data-ready={String(ready)} />;
};

const List = ({ count }: { count: number }) => (
  <>
    {Array.from({ length: count }, (_, i) => (
      <Item key={i} id={i} />
    ))}
  </>
);

const readyStates = (container: HTMLElement) =>
  [...container.querySelectorAll('[data-ready]')].map(el => el.getAttribute('data-ready') === 'true');

describe('useProgressiveMount', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    __resetProgressiveMount();
  });
  afterEach(() => jest.useRealTimers());

  it('mounts everything immediately before hydration (SSR/hydration must match)', () => {
    const { container } = render(<List count={10} />);
    expect(readyStates(container).every(Boolean)).toBe(true);
  });

  it('after hydration: first items immediately, the rest one per frame', () => {
    markHydrated();
    const { container } = render(<List count={6} />);
    const initial = readyStates(container);
    expect(initial.filter(Boolean)).toHaveLength(IMMEDIATE_PER_PASS);
    expect(initial.slice(0, IMMEDIATE_PER_PASS).every(Boolean)).toBe(true);

    // One frame (rAF + task) upgrades exactly one more item.
    act(() => {
      jest.advanceTimersByTime(20);
    });
    expect(readyStates(container).filter(Boolean)).toHaveLength(IMMEDIATE_PER_PASS + 1);

    act(() => {
      jest.advanceTimersByTime(500);
    });
    expect(readyStates(container).every(Boolean)).toBe(true);
  });

  it('gives each render pass its own budget', () => {
    markHydrated();
    const first = render(<List count={5} />);
    act(() => {
      jest.advanceTimersByTime(500);
    });
    expect(readyStates(first.container).every(Boolean)).toBe(true);

    const second = render(<List count={5} />);
    expect(readyStates(second.container).filter(Boolean)).toHaveLength(IMMEDIATE_PER_PASS);
  });

  it('skips items that unmounted before their turn', () => {
    markHydrated();
    const { container, rerender } = render(<List count={8} />);
    rerender(<List count={4} />);
    act(() => {
      jest.advanceTimersByTime(20);
    });
    // Item 3 is the only pending survivor; it must not wait behind the 4 removed ones.
    expect(readyStates(container).every(Boolean)).toBe(true);
  });
});
