import { render } from '@testing-library/react';
import { ProHeroBadge } from './Sparkles';

const clearCookie = () => {
  document.cookie = 'p24-pro-intro=; max-age=0; path=/';
};
const slams = (container: HTMLElement) =>
  Array.from(container.querySelectorAll<HTMLElement>('span')).some(el => el.style.animation.includes('pro-hero-slam'));

beforeEach(clearCookie);
afterAll(clearCookie);

test('the entrance plays once, then not again while the one-minute cookie lives', () => {
  const vibrate = jest.fn();
  Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true });
  jest.useFakeTimers();
  const first = render(<ProHeroBadge />);
  expect(slams(first.container)).toBe(true);
  expect(document.cookie).toContain('p24-pro-intro=1');
  jest.advanceTimersByTime(200);
  expect(vibrate).toHaveBeenCalledTimes(1);
  first.unmount();

  vibrate.mockClear();
  const again = render(<ProHeroBadge />);
  expect(slams(again.container)).toBe(false);
  jest.advanceTimersByTime(200);
  expect(vibrate).not.toHaveBeenCalled();
  again.unmount();

  // the minute is over: the cookie is gone and it plays again
  clearCookie();
  expect(slams(render(<ProHeroBadge />).container)).toBe(true);
  jest.useRealTimers();
});
