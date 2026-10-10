import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render as rtlRender } from '@testing-library/react';
import { ReactElement } from 'react';

const render = (ui: ReactElement) => rtlRender(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);

jest.mock('next/config', () => () => ({
  publicRuntimeConfig: { CDN_BASE_URL: 'https://cdn.paziresh24.com' },
  serverRuntimeConfig: {},
}));
jest.mock('next/router', () => ({ useRouter: () => ({ asPath: '/dashboard/bookmarks/', query: {} }) }));
jest.mock('@/common/services/splunk', () => ({ splunkInstance: () => ({ sendEvent: jest.fn() }) }));
jest.mock('@/common/apis/services/bookmarks/deleteBookmark', () => ({ useDeleteBookmark: () => ({ mutateAsync: jest.fn() }) }));

let bookmarks: any[] = [];
jest.mock('@/common/apis/services/bookmarks/getBookmarksList', () => ({
  useGetBookMarksList: () => ({ data: { data: { result: bookmarks } }, mutate: jest.fn(), isSuccess: true, isLoading: false }),
}));

// eslint-disable-next-line import/first
import { BookmarksList } from './bookmarksList';

const doctor = (extra: Record<string, any>) => ({
  id: 'id-1',
  name: 'هادی',
  family: 'عبدیان',
  expertises: [],
  slug: 'دکتر-هادی-عبدیان',
  doctor_url: '/dr/دکتر-هادی-عبدیان/',
  ...extra,
});

const avatar = (container: HTMLElement) => container.querySelector('img[alt="avatar"]') as HTMLImageElement | null;

describe('BookmarksList avatar', () => {
  it('uses the same photo source as the doctor profile when user_id is known', () => {
    bookmarks = [doctor({ user_id: 3477399, image: '/getImage/p24/search-men/f2bf417f2e38435f538eacb3068e0a20.png' })];
    const { container } = render(<BookmarksList />);
    expect(avatar(container)?.getAttribute('src')).toBe('https://pic.paziresh24.com/api/image/3477399?p=thumb');
  });

  it('falls back to the old image, then to initials, when a photo fails to load', () => {
    bookmarks = [doctor({ user_id: 3477399, image: '/getImage/p24/search-men/f2bf417f2e38435f538eacb3068e0a20.png' })];
    const { container, getByText } = render(<BookmarksList />);
    fireEvent.error(avatar(container)!);
    expect(avatar(container)?.getAttribute('src')).toBe(
      'https://cdn.paziresh24.com/getImage/p24/search-men/f2bf417f2e38435f538eacb3068e0a20.png',
    );
    fireEvent.error(avatar(container)!);
    expect(avatar(container)).toBeNull();
    expect(getByText('ه ع')).toBeInTheDocument();
  });

  it('never requests an image URL with no file name (it answers 400 and shows a blank circle)', () => {
    bookmarks = [doctor({ image: '/getImage/p24/search-men/' })];
    const { container, getByText } = render(<BookmarksList />);
    expect(avatar(container)).toBeNull();
    expect(getByText('ه ع')).toBeInTheDocument();
  });
});
