const mockPush = jest.fn();
let mockUser: { isLogin: boolean; info?: { id: number } } = { isLogin: true, info: { id: 7 } };
const mockOpenLogin = jest.fn();

jest.mock('next/router', () => ({
  useRouter: () => ({ push: mockPush }),
}));

jest.mock('@/modules/login/store/userInfo', () => ({
  useUserInfoStore: (selector: (state: typeof mockUser) => unknown) => selector(mockUser),
}));

jest.mock('@/modules/login/context/loginModal', () => ({
  useLoginModalContext: () => ({ handleOpenLoginModal: mockOpenLogin }),
}));

jest.mock('../analytics/trackRaviReviewEvent', () => ({
  trackRaviReviewEvent: jest.fn(),
}));

jest.mock('../api', () => ({
  deleteFeedback: jest.fn(),
  reportFeedback: jest.fn(),
}));

import { fireEvent, render, screen } from '@testing-library/react';
import { MY_REVIEWS_EDIT_PATH, RaviReviewOptions } from './RaviReviewOptions';

const openMenu = () => fireEvent.click(screen.getByRole('button', { name: 'گزینه‌های نظر' }));

describe('RaviReviewOptions edit', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUser = { isLogin: true, info: { id: 7 } };
  });

  it('sends the owner to «نظرات من» instead of editing inline', () => {
    render(<RaviReviewOptions feedbackId="1" reviewUserId="7" commentText="متن" doctorSlug="dr-a" />);
    openMenu();
    fireEvent.click(screen.getByRole('button', { name: 'ویرایش' }));

    expect(mockPush).toHaveBeenCalledWith(`${MY_REVIEWS_EDIT_PATH}?feedback=1`);
    expect(MY_REVIEWS_EDIT_PATH).toBe('/dashboard/my-reviews/');
    expect(screen.queryByText('ثبت ویرایش')).not.toBeInTheDocument();
  });

  it('does not offer edit on someone else’s review', () => {
    render(<RaviReviewOptions feedbackId="1" reviewUserId="99" commentText="متن" doctorSlug="dr-a" />);
    openMenu();
    expect(screen.queryByRole('button', { name: 'ویرایش' })).not.toBeInTheDocument();
  });
});
