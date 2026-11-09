import { render, screen } from '@testing-library/react';
import CenterCard from './centerCard';

jest.mock('@/modules/profile/components/notification/notification', () => ({ __esModule: true, default: () => null }));

const center = { id: '5532', name: 'ویزیت آنلاین', type: 'consult', isDisable: false, isAvailable: true } as any;

describe('CenterCard online center name', () => {
  it('reads «جلسه آنلاین» for a psychologist', () => {
    render(<CenterCard {...center} isPsychologist onClick={jest.fn()} />);
    expect(screen.getByText('جلسه آنلاین')).toBeTruthy();
    expect(screen.queryByText('ویزیت آنلاین')).toBeNull();
  });

  it('keeps «ویزیت آنلاین» for a doctor', () => {
    render(<CenterCard {...center} onClick={jest.fn()} />);
    expect(screen.getByText('ویزیت آنلاین')).toBeTruthy();
  });

  it('does not rename an office center for a psychologist', () => {
    render(<CenterCard {...center} id="1" name="مطب دکتر الف" type="office" isPsychologist onClick={jest.fn()} />);
    expect(screen.getByText('مطب دکتر الف')).toBeTruthy();
  });
});
