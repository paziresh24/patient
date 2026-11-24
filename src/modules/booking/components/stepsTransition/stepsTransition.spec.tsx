import Transition from '@/common/components/atom/transition/transition';
import { render } from '@testing-library/react';
import BookingStepsTransition from './stepsTransition';

/**
 * The step's «ادامه» bar is `position: fixed; bottom: 0`. Any transform on an ancestor (even a finished `translateY(0)`)
 * makes that ancestor its containing block: the bar stood mid-screen while the steps slid in, then fell to the bottom
 * (RUM 2026-11-24: the second largest layout shift counted on /s/*).
 */
const stepsBox = (ui: React.ReactElement) => {
  const { getByTestId } = render(ui);
  return getByTestId('bar').parentElement as HTMLElement;
};

it('the booking steps appear with no transform on them, from the first frame', () => {
  const box = stepsBox(
    <BookingStepsTransition show>
      <div data-testid="bar" className="fixed bottom-0" />
    </BookingStepsTransition>,
  );
  expect(box.style.transform).toBe('');
  expect(box.style.opacity).not.toBe('');
});

it('(why) the old slide put a transform on the box of the fixed bar', () => {
  const box = stepsBox(
    <Transition match animation="bottom">
      <div data-testid="bar" className="fixed bottom-0" />
    </Transition>,
  );
  expect(box.style.transform).not.toBe('');
});
