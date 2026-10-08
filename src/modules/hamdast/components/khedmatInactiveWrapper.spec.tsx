import React from 'react';
import { render, screen } from '@testing-library/react';
import { HamdastKhedmatInactiveWrapper } from './khedmatInactiveWrapper';

let mockUserInfo: any = {};
let mockQuery: any = {};
jest.mock('@/modules/login/store/userInfo', () => ({
  useUserInfoStore: (select: any) => select({ info: mockUserInfo }),
}));
jest.mock('next/router', () => ({ useRouter: () => ({ query: mockQuery }) }));
jest.mock('next/dynamic', () => () => function MockWidget() {
  return <div data-testid="inactive-services" />;
});

const profileData = { user_id: '42', seo: { slug: 'test-doctor' } };
beforeEach(() => { mockUserInfo = {}; mockQuery = {}; });
test('shows inactive services for the profile owner with equivalent numeric id', () => {
  mockUserInfo = { id: 42 };
  render(<HamdastKhedmatInactiveWrapper profileData={profileData} centerId="1" />);
  expect(screen.getByTestId('inactive-services')).toBeInTheDocument();
});
test.each(['preview_khedmat', 'preview_khedmat_doctor'])('URL %s cannot expose owner services to a logged-out visitor', flag => {
  mockQuery = { [flag]: 'true' };
  render(<HamdastKhedmatInactiveWrapper profileData={profileData} centerId="1" />);
  expect(screen.queryByTestId('inactive-services')).not.toBeInTheDocument();
});
test('another doctor cannot expose owner services with preview flags', () => {
  mockUserInfo = { id: 43 };
  mockQuery = { preview_khedmat: 'true', preview_khedmat_doctor: 'true' };
  render(<HamdastKhedmatInactiveWrapper profileData={profileData} centerId="1" />);
  expect(screen.queryByTestId('inactive-services')).not.toBeInTheDocument();
});
