import React from 'react';
import { render, screen } from '@testing-library/react';
import FactorTopCard from './factorTopCard';

jest.mock('@/common/hooks/useDoctorExpertise', () => ({ useDoctorExpertise: () => ({ data: [{ alias_title: 'طراح محصول' }] }) }));
describe('FactorTopCard', () => {
  it('shows service, date • time and center without the old labels', () => {
    render(<FactorTopCard fullName="دکتر نمونه" serviceTitle="سونوگرافی" date="۳۰ آبان" time="۰۸:۰۰" centerName="مطب دکتر نمونه" />);
    expect(screen.getByTestId('factor-top-card__service').textContent).toBe('سونوگرافی');
    expect(screen.getByTestId('factor-top-card__time').textContent).toContain('۳۰ آبان');
    expect(screen.getByTestId('factor-top-card__time').textContent).toContain('•');
    expect(screen.getByTestId('factor-top-card__time').textContent).toContain('ساعت ۰۸:۰۰');
    expect(screen.getByTestId('factor-top-card__center').textContent).toBe('مطب دکتر نمونه');
    expect(screen.queryByText('زمان نوبت')).toBeNull();
    expect(screen.queryByText('مرکز')).toBeNull();
    expect(screen.getByLabelText('تأییدشده')).toBeTruthy();
    expect(screen.getByTestId('factor-top-card__expertise').textContent).toBe('طراح محصول');
    expect(screen.getByTestId('factor-top-card__name').textContent).toBe('دکتر نمونه');
  });

  it('shows «ویزیت درمانی» when the hold has no service title', () => {
    render(<FactorTopCard fullName="دکتر نمونه" date="۳۰ آبان" time="۰۸:۰۰" centerName="مطب" />);
    expect(screen.getByTestId('factor-top-card__service').textContent).toBe('ویزیت درمانی');
  });
});
