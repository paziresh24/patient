import { render, screen } from '@testing-library/react';

import { OnlineVisitStatusTimeline } from './onlineVisitStatusTimeline';

describe('OnlineVisitStatusTimeline', () => {
  it('renders all four step labels', () => {
    render(<OnlineVisitStatusTimeline state="awaiting" />);
    expect(screen.getByText('ثبت نوبت')).toBeInTheDocument();
    expect(screen.getByText('در انتظار پذیرش')).toBeInTheDocument();
    expect(screen.getByText('در حال ویزیت')).toBeInTheDocument();
    expect(screen.getByText('ویزیت شد')).toBeInTheDocument();
  });

  it('marks the awaiting state current on step 2 and keeps later steps neutral', () => {
    render(<OnlineVisitStatusTimeline state="awaiting" />);
    const current = screen.getByText('در انتظار پذیرش');
    expect(current).toHaveClass('text-primary');
    expect(screen.getByText('در حال ویزیت')).toHaveClass('text-gray-400');
    expect(screen.getByText('ثبت نوبت')).toHaveClass('text-gray-500');
  });

  it('marks all steps done for a visited book', () => {
    const { container } = render(<OnlineVisitStatusTimeline state="visited" />);
    ['ثبت نوبت', 'پذیرش شد', 'در حال ویزیت', 'ویزیت شد'].forEach(label => {
      expect(screen.getByText(label)).toHaveClass('text-gray-500');
    });
    expect(container.querySelector('.text-primary')).toBeNull();
  });
});

describe('OnlineVisitStatusTimeline — not_visited must never render as fully visited', () => {
  it('in_visit: step 3 is the blue current step and step 4 stays upcoming', () => {
    const { container } = render(<OnlineVisitStatusTimeline state="in_visit" />);
    expect(screen.getByText('در حال ویزیت')).toHaveClass('text-primary');
    expect(screen.getByText('ویزیت شد')).toHaveClass('text-gray-400');
    expect(screen.getByText('پذیرش شد')).toHaveClass('text-gray-500');
    // exactly 2 green halos, 1 blue core, 1 empty gray ring
    expect(container.querySelectorAll('.bg-green-600\\/10')).toHaveLength(2);
    expect(container.querySelectorAll('.bg-green-600')).toHaveLength(2); // halos' cores
    expect(container.querySelectorAll('.border-primary')).toHaveLength(1);
  });
});
