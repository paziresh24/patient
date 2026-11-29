import { render, screen } from '@testing-library/react';
import React from 'react';
import { DoctorViewSwitcher } from './doctorViewSwitcher';

let mockPathname = '/';
let mockUser: unknown = null;
let mockDeviceCached = false;
let mockActingDoctor: string | null = null;

jest.mock('next/router', () => ({
  useRouter: () => ({
    pathname: mockPathname,
    prefetch: jest.fn(),
    push: jest.fn(),
  }),
}));

jest.mock('@/modules/login/store/userInfo', () => ({
  useUserInfoStore: (selector: (state: unknown) => unknown) => selector({ info: mockUser }),
}));

jest.mock('@/common/hooks/useDoctorDeviceCached', () => ({
  useDoctorDeviceCached: () => mockDeviceCached,
}));

jest.mock('@/modules/doctorPanel/secretary/gateway', () => ({
  useActingDoctor: () => mockActingDoctor,
}));

jest.mock('../utils/analytics', () => ({
  sendDoctorHomeEvent: jest.fn(),
}));

describe('DoctorViewSwitcher', () => {
  beforeEach(() => {
    mockPathname = '/';
    mockUser = { id: '1', is_doctor: true, provider: { centers: [{ id: '10' }] } };
    mockDeviceCached = true;
    mockActingDoctor = null;
  });

  it('shows پزشک / بیمار for a doctor', () => {
    render(<DoctorViewSwitcher />);
    expect(screen.getByRole('tab', { name: 'پزشک' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'بیمار' })).toBeTruthy();
    expect(screen.queryByRole('tab', { name: 'منشی' })).toBeNull();
  });

  it('shows منشی / بیمار when logged in as a secretary on patient home', () => {
    mockPathname = '/';
    mockUser = { id: '2', is_doctor: false, provider: { centers: [{ id: '10' }] } };
    mockActingDoctor = '3429653';

    render(<DoctorViewSwitcher />);
    expect(screen.getByRole('tab', { name: 'منشی' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'بیمار' })).toBeTruthy();
    expect(screen.queryByRole('tab', { name: 'پزشک' })).toBeNull();
  });

  it('shows منشی / بیمار when logged in as a secretary on panel home', () => {
    mockPathname = '/_/';
    mockUser = { id: '2', is_doctor: false };
    mockDeviceCached = false;
    mockActingDoctor = '3429653';

    render(<DoctorViewSwitcher forceShow />);
    expect(screen.getByRole('tab', { name: 'منشی' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'بیمار' })).toBeTruthy();
  });
});
