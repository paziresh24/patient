import Transition from '@/common/components/atom/transition/transition';
import { ReactNode } from 'react';

/**
 * How the booking steps appear on `/booking/<slug>/`: a fade only, no slide.
 *
 * Why (RUM `shift_node` 2026-11-24, `div>div.bg-white.rounded-lg>div.flex.flex-col>div.fixed.flex`, 744 views a morning,
 * dy ~570px, the second largest layout-shift source counted on /s/*: a visit from the search reaches booking by a client
 * navigation): the steps slid in (`translateY(10px)` → 0). An element with a transform is the containing block of a
 * `position: fixed` child, so the step's fixed «ادامه» bar (selectTime/turnRequest) stood in the middle of the screen, at
 * the bottom of the steps box, for as long as the slide ran (~3s on a slow phone, the page is busy rendering), then fell
 * to the bottom of the screen when the transform was dropped (one shift of 0.24 on a Pixel 7 at CPU×4). Opacity makes
 * no containing block: the bar is at the bottom of the screen from the first frame.
 */
export const BookingStepsTransition = ({ show, children }: { show: boolean; children: ReactNode }) => (
  <Transition match={show} animation="fade">
    {children}
  </Transition>
);

export default BookingStepsTransition;
