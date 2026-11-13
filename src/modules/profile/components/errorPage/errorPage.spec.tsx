import { render, screen } from '@testing-library/react';
import ErrorPage from './index';
import { sendCenterProfileEvent, sendDoctorProfileEvent } from '@/modules/profile/events/nightBatEvents';

jest.mock('next/router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn(), asPath: '/dr/x/', query: { slug: 'x' } }) }));
jest.mock('@/modules/profile/events/nightBatEvents', () => ({ sendDoctorProfileEvent: jest.fn(), sendCenterProfileEvent: jest.fn() }));
jest.mock('@/common/services/splunk', () => ({ splunkInstance: () => ({ sendEvent: () => Promise.resolve() }) }));
jest.mock('@/modules/smart404/Smart404Gate', () => ({ Smart404Gate: ({ children }: any) => <>{children}</> }));

describe('profile error page', () => {
  it.each([404, 410])('%s: no «تلاش مجدد»; «صفحه اصلی» and «بازگشت به صفحه قبل»', status => {
    render(<ErrorPage statusCode={status} refresh={jest.fn()} />);
    expect(screen.queryByText('تلاش مجدد')).toBeNull();
    expect(screen.getByText('صفحه اصلی')).toBeTruthy();
    expect(screen.getByText('بازگشت به صفحه قبل')).toBeTruthy();
  });

  it('the profile 404 still sends its own profile_error events (doctor and center)', () => {
    render(<ErrorPage statusCode={404} refresh={jest.fn()} />);
    expect(sendDoctorProfileEvent).toHaveBeenCalledWith(
      'profile_error',
      'profile_error_client_side',
      expect.objectContaining({ http_status: 404, slug: 'x' }),
    );
    render(<ErrorPage statusCode={404} refresh={jest.fn()} pageType="center" />);
    expect(sendCenterProfileEvent).toHaveBeenCalledWith(
      'center_profile_error',
      'profile_error_client_side',
      expect.objectContaining({ http_status: 404 }),
    );
  });

  it('500 keeps «تلاش مجدد» (a server error can pass)', () => {
    render(<ErrorPage statusCode={500} refresh={jest.fn()} />);
    expect(screen.getByText('تلاش مجدد')).toBeTruthy();
    expect(screen.queryByText('صفحه اصلی')).toBeNull();
  });
});
