import { render, screen, waitFor } from '@testing-library/react';
import { InsuranceSection } from './sections';

jest.mock('next/dynamic', () => () => () => null);
let mockLogin = true;
jest.mock('@/modules/login/store/userInfo', () => ({
  useUserInfoStore: Object.assign((sel: any) => sel({ isLogin: mockLogin }), { getState: () => ({ isLogin: mockLogin }), subscribe: () => () => undefined }),
}));
jest.mock('@/modules/search/hooks/useFilterChange', () => ({ useFilterChange: () => ({ handleChange: jest.fn(), filters: {} }) }));
jest.mock('@/modules/search/hooks/useSearch', () => ({ useSearch: () => ({ filters: [], orderItems: {}, isLoading: false }) }));

// «بیمه و فرد مراجعه‌کننده» of the new filter sheet is still being designed: only the owner's personal preview
// (?filter_sheet_navid=1 in this browser) shows it — a rollout visitor in the `new` arm never does
describe('InsuranceSection (personal preview only)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.cookie = 'filter_sheet_navid=; path=/; max-age=0';
    document.cookie = 'visit_price_preview=; path=/; max-age=0';
    window.history.replaceState({}, '', '/s/tehran/');
  });

  it('is not shown without the personal preview (a rollout visitor)', async () => {
    const { container } = render(<InsuranceSection onOpen={() => undefined} />);
    await waitFor(() => expect(container).toBeEmptyDOMElement());
    expect(screen.queryByTestId('search-insurance-row')).toBeNull();
  });

  it('is not shown to a visitor who is not logged in, even with ?filter_sheet_navid=1', async () => {
    mockLogin = false;
    window.history.replaceState({}, '', '/s/tehran/?filter_sheet_navid=1');
    const { container } = render(<InsuranceSection onOpen={() => undefined} />);
    await waitFor(() => expect(container).toBeEmptyDOMElement());
    mockLogin = true;
  });

  it('is shown with ?filter_sheet_navid=1', async () => {
    window.history.replaceState({}, '', '/s/tehran/?filter_sheet_navid=1');
    render(<InsuranceSection onOpen={() => undefined} />);
    expect(await screen.findByTestId('search-insurance-row')).toBeInTheDocument();
  });
});
