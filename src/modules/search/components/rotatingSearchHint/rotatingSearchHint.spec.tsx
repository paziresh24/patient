import { act, render } from '@testing-library/react';
import { RotatingSearchHint, SEARCH_HINT_EXAMPLES } from './rotatingSearchHint';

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

  it('برای صفحه‌خوان پنهان است', () => {
    const { container } = render(<RotatingSearchHint />);
    expect(container.firstElementChild?.getAttribute('aria-hidden')).toBe('true');
  });
});
