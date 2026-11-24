import { act, render } from '@testing-library/react';

jest.mock('next/dynamic', () => () => {
  const C: any = () => null;
  C.preload = () => Promise.resolve();
  return C;
});

import { __resetLeanPage, onFullPage, requestFullPage, useFullPageRequested } from './leanPage';

const Probe = () => <span>{useFullPageRequested() ? 'full' : 'lean'}</span>;

describe('lean page hand-over', () => {
  beforeEach(() => __resetLeanPage());
  it('flips only after the full app and the page’s own loaders are in', async () => {
    let release: () => void = () => {};
    onFullPage(() => new Promise<void>(r => (release = r)));
    const { container } = render(<Probe />);
    expect(container.textContent).toBe('lean');
    await act(async () => requestFullPage());
    expect(container.textContent).toBe('lean');
    await act(async () => release());
    expect(container.textContent).toBe('full');
  });
});
