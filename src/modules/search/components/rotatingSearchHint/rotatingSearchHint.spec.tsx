import { act, render } from '@testing-library/react';
import useApplication from '@/common/hooks/useApplication';
import { RotatingSearchHint, SEARCH_HINT_EXAMPLES } from './rotatingSearchHint';

jest.mock('next/router', () => ({ useRouter: jest.fn(() => ({ pathname: '/' })) }));
jest.mock('@/common/hooks/useApplication', () => ({ __esModule: true, default: jest.fn(() => true) }));

describe('RotatingSearchHint', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('هر چند ثانیه مثال بعدی را نشان می‌دهد', () => {
    const { container } = render(<RotatingSearchHint />);
    expect(container.textContent).toContain(SEARCH_HINT_EXAMPLES[0]);
    act(() => jest.advanceTimersByTime(2500));
    expect(container.textContent).toContain(SEARCH_HINT_EXAMPLES[1]);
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
    expect(container.textContent).toContain(SEARCH_HINT_EXAMPLES[0]);
  });

  it('برای صفحه‌خوان پنهان است', () => {
    const { container } = render(<RotatingSearchHint />);
    expect(container.firstElementChild?.getAttribute('aria-hidden')).toBe('true');
  });
});
