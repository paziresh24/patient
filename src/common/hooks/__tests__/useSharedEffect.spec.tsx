import { render } from '@testing-library/react';
import { useSharedEffect } from '../useSharedEffect';

const flush = () => new Promise<void>(resolve => queueMicrotask(resolve));

describe('useSharedEffect', () => {
  it('runs once for several components and keeps running across a same-commit swap', async () => {
    const stop = jest.fn();
    const start = jest.fn(() => stop);
    const A = () => {
      useSharedEffect('k1', start);
      return <i>a</i>;
    };
    const B = () => {
      useSharedEffect('k1', start);
      return <b>b</b>;
    };
    const view = render(<A />);
    expect(start).toHaveBeenCalledTimes(1);
    // A unmounts and B mounts in one commit (the lean home → full app hand-over)
    view.rerender(<B />);
    await flush();
    expect(start).toHaveBeenCalledTimes(1);
    expect(stop).not.toHaveBeenCalled();
    view.unmount();
    await flush();
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it('starts again after the last one unmounted', async () => {
    const stop = jest.fn();
    const start = jest.fn(() => stop);
    const A = () => {
      useSharedEffect('k2', start);
      return null;
    };
    render(<A />).unmount();
    await flush();
    render(<A />);
    expect(start).toHaveBeenCalledTimes(2);
    expect(stop).toHaveBeenCalledTimes(1);
  });
});
