import { act, render, waitFor } from '@testing-library/react';
import { useEffect } from 'react';

// The selector view (list, Modal, Hamdast runtime) is replaced by a probe with the same imperative API.
const mockCalls: Array<[string, unknown[]]> = [];
let mockViewMounts = 0;
jest.mock('./apps-selector-modal-view', () => {
  const React = jest.requireActual('react');
  const View = React.forwardRef((_props: unknown, ref: unknown) => {
    React.useEffect(() => {
      mockViewMounts += 1;
    }, []);
    React.useImperativeHandle(ref, () => ({
      open: (...args: unknown[]) => mockCalls.push(['open', args]),
      close: () => mockCalls.push(['close', []]),
    }));
    return null;
  });
  return { __esModule: true, HamdastAppsSelectorModal: View, default: View };
});

import { HamdastAppsSelectorModalProvider, useHamdastAppsSelectorModal, type HamdastAppsSelectorModalRef } from './apps-selector-modal';

let selector: React.RefObject<HamdastAppsSelectorModalRef> | null = null;
const Consumer = () => {
  const ref = useHamdastAppsSelectorModal();
  useEffect(() => {
    selector = ref;
  });
  return null;
};

beforeEach(() => {
  mockCalls.length = 0;
  mockViewMounts = 0;
  selector = null;
  document.documentElement.className = '';
  document.body.className = '';
});

describe('HamdastAppsSelectorModalProvider', () => {
  it('does not load or mount the selector until it is opened', async () => {
    render(
      <HamdastAppsSelectorModalProvider>
        <Consumer />
      </HamdastAppsSelectorModalProvider>,
    );
    await act(() => new Promise(r => setTimeout(r, 0)));
    expect(mockViewMounts).toBe(0);
    expect(selector?.current).toBeTruthy();
  });

  it('an open before the selector is there runs once it has loaded, with the same arguments', async () => {
    render(
      <HamdastAppsSelectorModalProvider>
        <Consumer />
      </HamdastAppsSelectorModalProvider>,
    );
    act(() => selector!.current!.open(undefined, undefined, 'جعبه ابزار', 'assistant', { openInModal: true, chatId: '7' }));
    await waitFor(() => expect(mockCalls).toEqual([['open', [undefined, undefined, 'جعبه ابزار', 'assistant', { openInModal: true, chatId: '7' }]]]));
    expect(mockViewMounts).toBe(1);

    // From then on calls go straight through.
    act(() => selector!.current!.close());
    act(() => selector!.current!.open(['a']));
    expect(mockCalls.slice(1)).toEqual([
      ['close', []],
      ['open', [['a'], undefined, undefined, undefined, undefined]],
    ]);
    expect(mockViewMounts).toBe(1);
  });

  it('close before it was ever opened: releases the page scroll lock like the closed selector did, loads nothing', async () => {
    document.documentElement.classList.add('overflow-hidden');
    document.body.classList.add('overflow-hidden');
    render(
      <HamdastAppsSelectorModalProvider>
        <Consumer />
      </HamdastAppsSelectorModalProvider>,
    );
    act(() => selector!.current!.close());
    expect(document.body.classList.contains('overflow-hidden')).toBe(false);
    expect(document.documentElement.classList.contains('overflow-hidden')).toBe(false);
    await act(() => new Promise(r => setTimeout(r, 0)));
    expect(mockViewMounts).toBe(0);
    expect(mockCalls).toEqual([]);
  });
});
