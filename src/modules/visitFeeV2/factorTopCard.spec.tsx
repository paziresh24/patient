import React from 'react';
import { render, screen } from '@testing-library/react';
import FactorTopCard from './factorTopCard';

jest.mock('@/common/hooks/useDoctorExpertise', () => ({ useDoctorExpertise: () => ({ data: [{ alias_title: 'طراح محصول' }] }) }));
jest.mock('@/modules/myTurn/components/doctorInfo', () => ({
  __esModule: true,
  default: ({ fullName, expertise, avatarBadge }: any) => (
    <div data-testid="doctor">
      {fullName}
      <span data-testid="exp">{expertise}</span>
      {avatarBadge}
    </div>
  ),
}));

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
    expect(screen.getByTestId('exp').textContent).toContain('طراح محصول');
  });

  it('hides the service row when the hold has no service title', () => {
    render(<FactorTopCard fullName="دکتر نمونه" date="۳۰ آبان" time="۰۸:۰۰" centerName="مطب" />);
    expect(screen.queryByTestId('factor-top-card__service')).toBeNull();
  });
});
