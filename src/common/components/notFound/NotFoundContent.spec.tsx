import { fireEvent, render, screen } from '@testing-library/react';
import NotFoundContent from './NotFoundContent';

const push = jest.fn();
const back = jest.fn();
jest.mock('next/router', () => ({ useRouter: () => ({ push, back, asPath: '/dr/x/' }) }));

const nav = { nav_type: 'hard', prev_path: '' };
jest.mock('@/common/analytics/sessionContext', () => ({ getNavigationContext: () => nav }));

const sendEvent = jest.fn(() => Promise.resolve());
jest.mock('@/common/services/splunk', () => ({ splunkInstance: () => ({ sendEvent }) }));

const setReferrer = (value: string) => Object.defineProperty(document, 'referrer', { value, configurable: true });

beforeEach(() => {
  push.mockReset();
  back.mockReset();
  sendEvent.mockClear();
  nav.nav_type = 'hard';
  nav.prev_path = '';
  setReferrer('');
  window.history.pushState({}, '', '/dr/x/');
});

describe('site 404 page', () => {
  it('shows the status, the title and two ways out, without «تلاش مجدد»', () => {
    render(<NotFoundContent source="site" />);
    expect(screen.getByText('404')).toBeTruthy();
    expect(screen.getByText('صفحه یافت نشد')).toBeTruthy();
    expect(screen.getByText('صفحه اصلی')).toBeTruthy();
    expect(screen.getByText('بازگشت به صفحه قبل')).toBeTruthy();
    expect(screen.queryByText('تلاش مجدد')).toBeNull();
  });

  it('«صفحه اصلی» opens the search page', () => {
    render(<NotFoundContent source="site" />);
    fireEvent.click(screen.getByText('صفحه اصلی'));
    expect(push).toHaveBeenCalledWith('/s/');
  });

  it('«بازگشت» from Google goes to the search page, not back to Google', () => {
    setReferrer('https://www.google.com/');
    render(<NotFoundContent source="site" />);
    fireEvent.click(screen.getByText('بازگشت به صفحه قبل'));
    expect(back).not.toHaveBeenCalled();
    expect(push).toHaveBeenCalledWith('/s/');
  });

  it('«بازگشت» after a page of our own site really goes back', () => {
    nav.nav_type = 'client';
    nav.prev_path = '/s/tehran/';
    render(<NotFoundContent source="site" />);
    fireEvent.click(screen.getByText('بازگشت به صفحه قبل'));
    expect(back).toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
  });

  it('logs the view and every click to Splunk', () => {
    setReferrer('https://www.google.com/search?q=x');
    render(
      <>
        <header>
          {/* a plain anchor, like the header's own markup after render */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/login/?next=1">ورود</a>
        </header>
        <NotFoundContent source="doctor_profile" extra={{ slug: 'x' }} />
      </>,
    );
    expect(sendEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        group: 'not_found_page',
        type: 'view',
        event: expect.objectContaining({
          source: 'doctor_profile',
          status: 404,
          path: '/dr/x/',
          referrer: 'https://www.google.com/search',
          slug: 'x',
        }),
      }),
    );
    fireEvent.click(screen.getByText('صفحه اصلی'));
    fireEvent.click(screen.getByText('ورود'));
    const clicks = (sendEvent.mock.calls as any[])
      .map(c => c[0])
      .filter(p => p.type === 'click')
      .map(p => p.event);
    expect(clicks).toEqual([
      expect.objectContaining({ action: 'home', region: 'content' }),
      expect.objectContaining({ action: 'link', region: 'header', href: '/login/', text: null }),
    ]);
  });
});

describe('404 click events never carry personal data', () => {
  it('a header link is logged by path and region only, not by its text (the account menu shows name and phone)', () => {
    render(
      <>
        <header>
          {/* a plain anchor, like the header's own markup after render */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/patient/profile?x=1">علی رضایی 09121234567</a>
        </header>
        <NotFoundContent source="site" />
      </>,
    );
    fireEvent.click(screen.getByText(/09121234567/));
    const click = (sendEvent.mock.calls as any[]).map(c => c[0]).find(p => p.type === 'click').event;
    expect(JSON.stringify(click)).not.toContain('0912');
    expect(click).toEqual(expect.objectContaining({ href: '/patient/profile', region: 'header', text: null }));
  });
});
