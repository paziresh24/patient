jest.mock('next/router', () => ({ useRouter: () => ({ query: {} }) }));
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

import { fireEvent, render, screen } from '@testing-library/react';
import { savePendingWait, waitPlatform } from '../pending';
import DoctorWaitButton from './doctorWaitButton';

const doctor = { slug: 'دکتر-سهیل-فاتح', name: 'سهیل فاتح', similar: [] };
const platform = waitPlatform as jest.Mock;

describe('«وقتی نوبت داد خبرم کنید»', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockWait.isWaiting = false;
  });

  it('on an Android browser keeps the doctor on the phone and invites to install the app', () => {
    platform.mockReturnValue('android');
    render(<DoctorWaitButton doctor={doctor} />);
    fireEvent.click(screen.getByText('وقتی نوبت داد خبرم کنید'));
    expect(savePendingWait).toHaveBeenCalledWith(doctor);
    expect(screen.getByText('خبرش را در اپ می‌دهیم')).toBeInTheDocument();
    expect(screen.getByText(/هر وقت دکتر سهیل فاتح نوبت داد/)).toBeInTheDocument();
    expect(screen.getByText('نصب اپ پذیرش۲۴')).toBeInTheDocument();
  });

  it('shows nothing on an iPhone (there is no app to tell them)', () => {
    platform.mockReturnValue('ios');
    const { container } = render(<DoctorWaitButton doctor={doctor} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('inside the app starts the wait, and once waiting offers to stop it', () => {
    platform.mockReturnValue('app');
    const { rerender } = render(<DoctorWaitButton doctor={doctor} />);
    fireEvent.click(screen.getByText('وقتی نوبت داد خبرم کنید'));
    expect(mockWait.start).toHaveBeenCalled();
    expect(savePendingWait).not.toHaveBeenCalled();

    mockWait.isWaiting = true;
    rerender(<DoctorWaitButton doctor={doctor} />);
    expect(screen.getByText('وقتی نوبت داد، خبرتان می‌کنیم')).toBeInTheDocument();
    fireEvent.click(screen.getByText('دیگر خبر نده'));
    expect(mockWait.stop).toHaveBeenCalled();
  });
});
