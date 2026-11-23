import React from 'react';
import { render, screen } from '@testing-library/react';
import FactorTopCard, { friendlyDay, officeLine } from './factorTopCard';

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
    expect(screen.getByTestId('factor-top-card__expertise').textContent).toBe('طراح محصول');
    expect(screen.getByTestId('factor-top-card__name').textContent).toBe('دکتر نمونه');
  });

  it('shows «ویزیت درمانی» when the hold has no service title', () => {
    render(<FactorTopCard fullName="دکتر نمونه" date="۳۰ آبان" time="۰۸:۰۰" centerName="مطب" />);
    expect(screen.getByTestId('factor-top-card__service').textContent).toBe('ویزیت درمانی');
  });
});

describe('friendlyDay & office row', () => {
  const moment = require('jalali-moment');
  const now = moment('2026-11-22T10:00:00+03:30').utcOffset(210).locale('fa');
  it('today / tomorrow / weekday + date', () => {
    expect(friendlyDay(now.clone().hour(18), now)).toBe('امروز');
    expect(friendlyDay(now.clone().add(1, 'day'), now)).toBe('فردا');
    expect(friendlyDay(now.clone().add(4, 'day'), now)).toMatch(/شنبه (5|۵) آذر$/);
  });
  it('office ⇒ «مطب · address», not the doctor name again', () => {
    render(<FactorTopCard fullName="دکتر نمونه" date="امروز" time="۰۸:۰۰" centerName="مطب دکتر نمونه" isOffice address="تهران، ولیعصر" />);
    expect(screen.getByTestId('factor-top-card__center').textContent).toBe('مطب در تهران، ولیعصر');
  });
});

describe('officeLine', () => {
  it('long address is cut like the search card', () => {
    const l = officeLine('تهران,خیابان ولیعصر، بالاتر از میدان ونک، کوچه نهم، پلاک ۱۲، طبقه سوم');
    expect(l.startsWith('مطب در تهران، خیابان')).toBe(true);
    expect(l.endsWith('…')).toBe(true);
    expect(l.length).toBeLessThan(42);
  });
});

describe('address tooltip', () => {
  const { fireEvent } = require('@testing-library/react');
  it('cut address: tap shows the whole address', () => {
    const long = 'تهران,خیابان ولیعصر، بالاتر از میدان ونک، کوچه نهم، پلاک ۱۲، طبقه سوم';
    render(<FactorTopCard fullName="د" date="امروز" time="۰۸:۰۰" isOffice address={long} />);
    expect(screen.queryByTestId('factor-top-card__address-full')).toBeNull();
    fireEvent.click(screen.getByTestId('factor-top-card__address-toggle'));
    expect(screen.getByTestId('factor-top-card__address-full').textContent).toContain('پلاک ۱۲، طبقه سوم');
  });
  it('short address: no toggle', () => {
    render(<FactorTopCard fullName="د" date="امروز" time="۰۸:۰۰" isOffice address="تهران,ونک" />);
    expect(screen.queryByTestId('factor-top-card__address-toggle')).toBeNull();
  });
});

describe('کارتِ بالا در مراحلِ نوبت‌دهی (پیش از انتخابِ زمان)', () => {
  it('hideTimeUntilKnown و بی زمان ⇒ ردیفِ زمان اصلاً نیست (نه اسکلتی که هرگز پر نمی‌شود)', () => {
    const { queryByTestId } = render(
      <FactorTopCard fullName="الف ب" expertise="متخصص قلب" serviceTitle="ویزیت" isOffice address="تهران، خیابان یک" hideTimeUntilKnown />,
    );
    expect(queryByTestId('factor-top-card__time')).toBeNull();
    expect(queryByTestId('factor-top-card__service')?.textContent).toContain('ویزیت');
  });

  it('hideTimeUntilKnown و زمانِ انتخاب‌شده ⇒ ردیفِ زمان هست', () => {
    const { getByTestId } = render(
      <FactorTopCard fullName="الف ب" expertise="متخصص قلب" date="فردا" time="14:00" isOffice hideTimeUntilKnown />,
    );
    expect(getByTestId('factor-top-card__time').textContent).toContain('ساعت 14:00');
  });
});
