import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import CardActions, { SEARCH_CARD_ACTIONS_GROUP } from './cardActions';

const sendEvent = jest.fn();
const openLogin = jest.fn();
const share = jest.fn();
const addMutate = jest.fn();
const delMutate = jest.fn();
let mockLogin = false;
let mockSaved: string[] = [];

jest.mock('@/common/services/splunk', () => ({ splunkInstance: () => ({ sendEvent: (e: unknown) => sendEvent(e) }) }));
jest.mock('@/common/hooks/useCustomize', () => ({ __esModule: true, default: () => ({ customize: { bookMark: true } }) }));
jest.mock('@/common/hooks/useShare', () => ({ __esModule: true, default: () => share }));
jest.mock('@/modules/login/context/loginModal', () => ({ useLoginModalContext: () => ({ handleOpenLoginModal: openLogin }) }));
jest.mock('@/modules/login/store/userInfo', () => ({ useUserInfoStore: (sel: any) => sel({ isLogin: mockLogin }) }));
jest.mock('@/common/apis/services/bookmarks/bookmark', () => ({ useBookmark: () => ({ mutateAsync: addMutate }) }));
jest.mock('@/common/apis/services/bookmarks/deleteBookmark', () => ({ useDeleteBookmark: () => ({ mutateAsync: delMutate }) }));
jest.mock('@/common/apis/services/bookmarks/getBookmarksList', () => ({ getBookmarksList: jest.fn() }));
jest.mock('@tanstack/react-query', () => ({
  useQuery: (_k: unknown, _f: unknown, opts: any) => ({ data: opts.enabled ? opts.select({ data: { result: mockSaved.map(slug => ({ slug })) } }) : undefined }),
}));

const events = () => sendEvent.mock.calls.map(c => c[0]);

describe('CardActions', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockLogin = false;
    mockSaved = [];
    addMutate.mockResolvedValue({});
    delMutate.mockResolvedValue({});
    share.mockResolvedValue('native');
  });

  it('logged out: bookmark asks to log in and records the click; nothing is saved', () => {
    render(<CardActions slug="dr-a" title="دکتر الف" />);
    fireEvent.click(screen.getByTestId('card-bookmark'));
    expect(openLogin).toHaveBeenCalledWith(expect.objectContaining({ state: true }));
    expect(addMutate).not.toHaveBeenCalled();
    expect(events()).toEqual([expect.objectContaining({ group: SEARCH_CARD_ACTIONS_GROUP, type: 'search_card_actions-bookmark_click', event: { slug: 'dr-a', action: 'add', logged_in: false } })]);
  });

  it('logged in: saves, flips the icon at once, reports the result', async () => {
    mockLogin = true;
    render(<CardActions slug="dr-a" />);
    const btn = screen.getByTestId('card-bookmark');
    expect(btn.getAttribute('aria-pressed')).toBe('false');
    await act(async () => {
      fireEvent.click(btn);
    });
    expect(addMutate).toHaveBeenCalledWith({ slug: 'dr-a' });
    expect(btn.getAttribute('aria-pressed')).toBe('true');
    expect(events().map(e => e.type)).toEqual(['search_card_actions-bookmark_click', 'search_card_actions-bookmark_result']);
  });

  it('an already saved doctor shows filled and clicking removes it', async () => {
    mockLogin = true;
    mockSaved = ['dr-a'];
    render(<CardActions slug="dr-a" />);
    const btn = screen.getByTestId('card-bookmark');
    expect(btn.getAttribute('aria-pressed')).toBe('true');
    await act(async () => {
      fireEvent.click(btn);
    });
    expect(delMutate).toHaveBeenCalledWith({ slug: 'dr-a' });
    expect(btn.getAttribute('aria-pressed')).toBe('false');
    expect(events()[0].event.action).toBe('remove');
  });

  it('a failed save is rolled back and reported ok:false', async () => {
    mockLogin = true;
    addMutate.mockRejectedValue(new Error('x'));
    render(<CardActions slug="dr-a" />);
    const btn = screen.getByTestId('card-bookmark');
    await act(async () => {
      fireEvent.click(btn);
    });
    await waitFor(() => expect(btn.getAttribute('aria-pressed')).toBe('false'));
    expect(events()[1].event).toEqual({ slug: 'dr-a', action: 'add', ok: false });
  });

  it('share sends the doctor link with the search utm and records how it was shared', async () => {
    render(<CardActions slug="dr-a" title="دکتر الف" />);
    await act(async () => {
      fireEvent.click(screen.getByTestId('card-share'));
    });
    expect(share).toHaveBeenCalledWith(expect.objectContaining({ url: expect.stringContaining('/dr/dr-a?utm_source=paziresh24&utm_medium=share_button&utm_campaign=search_results') }));
    expect(events()).toEqual([expect.objectContaining({ group: SEARCH_CARD_ACTIONS_GROUP, type: 'search_card_actions-share_click', event: { slug: 'dr-a', share_method: 'native' } })]);
  });

  it('uses its own event group, never the card view/click group', () => {
    expect(SEARCH_CARD_ACTIONS_GROUP).not.toBe('search_metrics');
  });
});
