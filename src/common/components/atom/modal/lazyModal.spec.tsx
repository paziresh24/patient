import { act, render, waitFor } from '@testing-library/react';

// The real Modal (bottom sheet, vaul, react-spring) is replaced by a probe that records what it received.
const mockRenders: Array<{ isOpen: boolean; title?: unknown }> = [];
let mockMounts = 0;
jest.mock('./modal', () => {
  const React = jest.requireActual('react');
  const Probe = (props: any) => {
    React.useEffect(() => {
      mockMounts += 1;
    }, []);
    mockRenders.push({ isOpen: props.isOpen, title: props.title });
    return props.isOpen ? <div data-testid="sheet">{props.children}</div> : null;
  };
  return { __esModule: true, default: Probe, Modal: Probe };
});

import LazyModal from './lazyModal';

beforeEach(() => {
  mockRenders.length = 0;
  mockMounts = 0;
});

describe('LazyModal', () => {
  it('renders nothing while closed (as the closed Modal did)', () => {
    const { container } = render(
      <LazyModal isOpen={false} onClose={() => undefined}>
        body
      </LazyModal>,
    );
    expect(container.innerHTML).toBe('');
    expect(mockRenders).toHaveLength(0);
  });

  it('on first open: the real Modal mounts closed, then opens — the sequence an always-mounted Modal saw', async () => {
    const { rerender, findByTestId } = render(
      <LazyModal isOpen={false} onClose={() => undefined} title="t">
        body
      </LazyModal>,
    );
    rerender(
      <LazyModal isOpen onClose={() => undefined} title="t">
        body
      </LazyModal>,
    );
    expect((await findByTestId('sheet')).textContent).toBe('body');
    expect(mockMounts).toBe(1);
    expect(mockRenders[0].isOpen).toBe(false);
    expect(mockRenders[mockRenders.length - 1].isOpen).toBe(true);
    expect(mockRenders.every(r => r.title === 't')).toBe(true);
  });

  it('stays mounted after closing, and opens again without remounting', async () => {
    const { rerender, findByTestId, queryByTestId } = render(<LazyModal isOpen onClose={() => undefined}>body</LazyModal>);
    await findByTestId('sheet');
    rerender(<LazyModal isOpen={false} onClose={() => undefined}>body</LazyModal>);
    expect(queryByTestId('sheet')).toBeNull();
    expect(mockRenders[mockRenders.length - 1].isOpen).toBe(false);
    rerender(<LazyModal isOpen onClose={() => undefined}>body</LazyModal>);
    await findByTestId('sheet');
    expect(mockMounts).toBe(1);
  });

  it('closed again before the Modal arrived: nothing opens', async () => {
    const { rerender, queryByTestId } = render(<LazyModal isOpen onClose={() => undefined}>body</LazyModal>);
    rerender(<LazyModal isOpen={false} onClose={() => undefined}>body</LazyModal>);
    await act(() => new Promise(r => setTimeout(r, 0)));
    await waitFor(() => expect(queryByTestId('sheet')).toBeNull());
  });
});
