const mockQuery: Record<string, string> = {};
const mockReplace = jest.fn(async () => true);
jest.mock('next/router', () => ({ useRouter: () => ({ query: mockQuery, pathname: '/dr/[slug]', replace: mockReplace }) }));
jest.mock('../appLink', () => {
  const actual = jest.requireActual('../appLink');
  return { ...actual, appInstalled: jest.fn(), goTo: jest.fn() };
});
jest.mock('@/common/components/atom/modal', () => ({
  __esModule: true,
  default: ({ isOpen, children }: any) => (isOpen ? <div role="dialog">{children}</div> : null),
}));
const mockWait = { isWaiting: false, isLoading: false, busy: false, start: jest.fn(async () => true), stop: jest.fn() };
jest.mock('../useDoctorWait', () => ({ sendWaitEvent: jest.fn(), useDoctorWait: () => mockWait }));
jest.mock('../pending', () => {
  const actual = jest.requireActual('../pending');
  return { ...actual, waitPlatform: jest.fn(), savePendingWait: jest.fn() };
});

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { appInstalled, goTo } from '../appLink';
import { savePendingWait, waitPlatform } from '../pending';
import DoctorWaitButton from './doctorWaitButton';

const doctor = { slug: 'دکتر-سهیل-فاتح', name: 'سهیل فاتح', similar: [] };
const platform = waitPlatform as jest.Mock;

describe('«وقتی نوبت داد خبرم کنید»', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockWait.isWaiting = false;
    for (const k of Object.keys(mockQuery)) delete mockQuery[k];
    (appInstalled as jest.Mock).mockResolvedValue(false);
  });

  it('on an Android browser without the app keeps the doctor on the phone and invites to install it', async () => {
    platform.mockReturnValue('android');
    render(<DoctorWaitButton doctor={doctor} />);
    await act(async () => fireEvent.click(screen.getByText('وقتی نوبت داد خبرم کنید')));
    expect(goTo).not.toHaveBeenCalled();
    expect(savePendingWait).toHaveBeenCalledWith(doctor);
    expect(screen.getByText('خبرش را در اپ می‌دهیم')).toBeInTheDocument();
    expect(screen.getByText(/هر وقت دکتر سهیل فاتح نوبت داد/)).toBeInTheDocument();
    expect(screen.queryByText('دریافت از کافه‌بازار')).not.toBeInTheDocument();

    // tapping install lists where to get the app, and nothing else
    fireEvent.click(screen.getByText('نصب اپ پذیرش۲۴'));
    for (const label of ['دریافت از کافه‌بازار', 'دریافت از گوگل‌پلی', 'دریافت از مایکت', 'دانلود مستقیم فایل نصب (اندروید)']) {
      expect(screen.getByText(label).closest('a')).toHaveAttribute('href');
    }
    expect(screen.queryByText('نصب از راه دیگر')).not.toBeInTheDocument();
  });

  it.each([true, null])('with the app on the phone (or when Chrome cannot tell: %s) opens the profile in the app to start the wait', async installed => {
    (appInstalled as jest.Mock).mockResolvedValue(installed);
    platform.mockReturnValue('android');
    render(<DoctorWaitButton doctor={doctor} />);
    await act(async () => fireEvent.click(screen.getByText('وقتی نوبت داد خبرم کنید')));
    const url = (goTo as jest.Mock).mock.calls[0][0] as string;
    expect(url).toMatch(/^intent:\/\/www\.paziresh24\.com\/dr\/.+\/\?wait=1#Intent;scheme=https;package=com\.paziresh24\.paziresh24;/);
    // no app after all: Chrome comes back here with the invite
    expect(decodeURIComponent(url.split('S.browser_fallback_url=')[1])).toContain('wait=install');
    expect(savePendingWait).not.toHaveBeenCalled();
  });

  it('back from an intent link that found no app, the invite opens by itself', async () => {
    mockQuery.wait = 'install';
    platform.mockReturnValue('android');
    render(<DoctorWaitButton doctor={doctor} />);
    await waitFor(() => expect(screen.getByText('خبرش را در اپ می‌دهیم')).toBeInTheDocument());
    expect(savePendingWait).toHaveBeenCalledWith(doctor);
    // the param is taken off, so Back or a reload does not reopen it
    expect(mockReplace).toHaveBeenCalledWith({ pathname: '/dr/[slug]', query: {} }, undefined, { shallow: true, scroll: false });
  });

  it('inside the app, a profile opened from the website (?wait=1) starts the wait once', async () => {
    mockQuery.wait = '1';
    platform.mockReturnValue('app');
    const { rerender } = render(<DoctorWaitButton doctor={doctor} />);
    await waitFor(() => expect(mockWait.start).toHaveBeenCalledTimes(1));
    expect(mockReplace).toHaveBeenCalled();
    rerender(<DoctorWaitButton doctor={doctor} />);
    expect(mockWait.start).toHaveBeenCalledTimes(1);
  });

  it.each(['ios', 'desktop', 'old-app'])('shows nothing on %s (only Android phones get the app)', name => {
    platform.mockReturnValue(name);
    const { container } = render(<DoctorWaitButton doctor={doctor} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('inside the app the switch starts the wait, and switching it off stops it', () => {
    platform.mockReturnValue('app');
    const { rerender } = render(<DoctorWaitButton doctor={doctor} />);
    expect(screen.getByText('وقتی نوبت داد خبرم کنید')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox', { name: 'وقتی نوبت داد خبرم کنید' }));
    expect(mockWait.start).toHaveBeenCalled();
    expect(savePendingWait).not.toHaveBeenCalled();

    mockWait.isWaiting = true;
    rerender(<DoctorWaitButton doctor={doctor} />);
    expect(screen.getByText('وقتی نوبت داد، خبرتان می‌کنیم')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox', { name: 'وقتی نوبت داد خبرم کنید' }));
    expect(mockWait.stop).toHaveBeenCalled();
  });
});
