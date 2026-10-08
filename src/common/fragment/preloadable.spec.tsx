import { act, render, screen } from '@testing-library/react';
import { preloadable } from './preloadable';

const Dynamic = () => <span>dynamic</span>;
const Loaded = ({ label }: { label: string }) => <span>{label}</span>;

describe('preloadable', () => {
  it('uses the dynamic component until preloaded, then renders the module in the first commit', async () => {
    const { Component, preload } = preloadable(Dynamic, () => Promise.resolve(Loaded));
    const first = render(<Component label="direct" />);
    expect(screen.getByText('dynamic')).toBeTruthy();

    await act(async () => {
      await preload();
    });
    // an instance keeps what it mounted with: never remounted under the user
    first.rerender(<Component label="direct" />);
    expect(screen.getByText('dynamic')).toBeTruthy();
    first.unmount();

    render(<Component label="direct" />);
    expect(screen.getByText('direct')).toBeTruthy();
  });

  it('loads once, and can retry after a failure', async () => {
    const load = jest.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(Loaded);
    const { preload } = preloadable(Dynamic, load);
    await expect(preload()).rejects.toThrow('offline');
    await preload();
    await preload();
    expect(load).toHaveBeenCalledTimes(2);
  });
});
