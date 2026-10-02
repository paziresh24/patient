import { render, screen } from '@testing-library/react';
import Loading from './loading';

describe('Loading', () => {
  it('announces pending work with a Persian accessible label', () => {
    render(<Loading />);
    expect(screen.getByRole('status', { name: 'در حال بارگذاری' })).toBeInTheDocument();
  });

  it('preserves the label, size and color supplied by its caller', () => {
    render(<Loading title="در حال دریافت نوبت" width={20} height={20} className="text-white" />);
    const loading = screen.getByRole('status', { name: 'در حال دریافت نوبت' });
    expect(loading).toHaveAttribute('width', '20');
    expect(loading).toHaveAttribute('height', '20');
    expect(loading).toHaveClass('text-white');
  });
});
