import { act, render } from '@testing-library/react';
import useApplication from '@/common/hooks/useApplication';
import { ERASE_MS, GAP_MS, HOLD_MS, RotatingSearchHint, SEARCH_HINT_EXAMPLES, TYPE_MS } from './rotatingSearchHint';

jest.mock('next/router', () => ({ useRouter: jest.fn(() => ({ pathname: '/' })) }));
jest.mock('@/common/hooks/useApplication', () => ({ __esModule: true, default: jest.fn(() => true) }));

describe('RotatingSearchHint', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('کلمه را حرف‌به‌حرف تایپ می‌کند، پاک می‌کند و سراغ بعدی می‌رود', () => {
    const [first, second] = SEARCH_HINT_EXAMPLES;
    const { container } = render(<RotatingSearchHint />);
    const step = (ms: number) => act(() => jest.advanceTimersByTime(ms));

    step(TYPE_MS);
    expect(container.textContent).toBe(first.slice(0, 1));
    for (let i = 1; i < first.length; i++) step(TYPE_MS);
    expect(container.textContent).toBe(first);

    step(TYPE_MS); // reaches end → holding
    step(HOLD_MS); // → erasing
    for (let i = 0; i < first.length; i++) step(ERASE_MS);
    expect(container.textContent).toBe('');

    step(GAP_MS);
    step(TYPE_MS);
    expect(container.textContent).toBe(second.slice(0, 1));
  });

  it('وقتی کادر متن دارد چیزی نمایش نمی‌دهد', () => {
    const { container } = render(<RotatingSearchHint hidden />);
    expect(container.innerHTML).toBe('');
  });

  it('روی سایت (خارج از اپ) نمایش داده نمی‌شود', () => {
    (useApplication as jest.Mock).mockReturnValueOnce(false);
    const { container } = render(<RotatingSearchHint />);
    expect(container.innerHTML).toBe('');
  });

  it('در صفحهٔ /apphome حتی بیرون از اپ نمایش داده می‌شود', () => {
    (useApplication as jest.Mock).mockReturnValueOnce(false);
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    require('next/router').useRouter.mockReturnValueOnce({ pathname: '/apphome' });
    const { container } = render(<RotatingSearchHint />);
    act(() => jest.advanceTimersByTime(TYPE_MS));
    expect(container.textContent).toBe(SEARCH_HINT_EXAMPLES[0].slice(0, 1));
  });

  it('برای صفحه‌خوان پنهان است', () => {
    const { container } = render(<RotatingSearchHint />);
    expect(container.firstElementChild?.getAttribute('aria-hidden')).toBe('true');
  });
});
