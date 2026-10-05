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
