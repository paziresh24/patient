import { fireEvent, render, screen } from '@testing-library/react';
import AppDownload from './appDownload';
import { APP_STORES, DIRECT_APK_PATH } from '../constants/stores';
import { TOP_CENTERS, TOP_SPECIALTIES } from '../constants/links';
import { APP_ARTICLE_TITLE, APP_FEATURES } from '../constants/content';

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
  });

  it('offers the direct download on the page', () => {
    render(<AppDownload />);
    expect(screen.getByText(/دانلود مستقیم/).closest('a')).toHaveAttribute('href', DIRECT_APK_PATH);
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

  // The PHP page this replaced earns ~12.6k Google visits a month on this text
  // and these internal links; a redesign that drops them costs that traffic.
  it('keeps the search-visible content: features, centre and specialty links, article', () => {
    render(<AppDownload />);
    expect(screen.getByRole('heading', { name: APP_ARTICLE_TITLE })).toBeInTheDocument();
    APP_FEATURES.forEach(feature => expect(screen.getByText(feature.title)).toBeInTheDocument());
    [...TOP_CENTERS, ...TOP_SPECIALTIES].forEach(link => {
      expect(screen.getByText(link.title).closest('a')).toHaveAttribute('href', link.href);
    });
  });
});
