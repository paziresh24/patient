import { fireEvent, render, screen } from '@testing-library/react';
import AppDownload from './appDownload';
import { APP_STORES } from '../constants/stores';

const mutate = jest.fn();
jest.mock('../apis/sendDownloadLink', () => ({
  useSendDownloadLink: () => ({ mutate, isLoading: false }),
}));
jest.mock('react-hot-toast', () => ({ toast: { success: jest.fn(), error: jest.fn() } }));

describe('AppDownload', () => {
  beforeEach(() => mutate.mockReset());

  it('labels every store button with the store it really opens', () => {
    render(<AppDownload />);
    APP_STORES.forEach(store => {
      const link = screen.getByText(store.label).closest('a');
      expect(link).toHaveAttribute('href', store.href);
    });
    expect(screen.queryByText(/دانلود مستقیم/)).not.toBeInTheDocument();
  });

  it('rejects an invalid mobile number without calling the API', () => {
    render(<AppDownload />);
    fireEvent.change(screen.getByPlaceholderText(/۰۹۱۲/), { target: { value: '12345' } });
    fireEvent.click(screen.getByText('ارسال لینک'));
    expect(mutate).not.toHaveBeenCalled();
    expect(screen.getByText('شماره موبایل معتبر نیست.')).toBeInTheDocument();
  });

  it('sends a Persian-digit mobile number as Latin digits', () => {
    render(<AppDownload />);
    fireEvent.change(screen.getByPlaceholderText(/۰۹۱۲/), { target: { value: '۰۹۱۲۳۴۵۶۷۸۹' } });
    fireEvent.click(screen.getByText('ارسال لینک'));
    expect(mutate).toHaveBeenCalledWith('09123456789', expect.any(Object));
  });
});
