import { fireEvent, render, screen } from '@testing-library/react';
import { LIVE_PLAN } from './mock';
import { CorporateHomeEntry, CorporateSearchWelcome } from './live';

let mockMember: { plan: typeof LIVE_PLAN; firstName: string } | null = null;
jest.mock('./rollout', () => ({ useCorporateMember: () => mockMember }));

let mockQuery: Record<string, string> = {};
jest.mock('next/router', () => ({ useRouter: () => ({ query: mockQuery }) }));

const mockChangeRoute = jest.fn();
jest.mock('@/modules/search/hooks/useSearchRouting', () => ({ useSearchRouting: () => ({ changeRoute: mockChangeRoute }) }));

jest.mock('next/link', () => ({ __esModule: true, default: ({ href, children, ...rest }: any) => <a href={href} {...rest}>{children}</a> }));

describe('corporate live pieces', () => {
  beforeEach(() => {
    mockMember = { plan: LIVE_PLAN, firstName: 'محمد' };
    mockQuery = {};
    mockChangeRoute.mockClear();
  });

  it('renders nothing for everyone else', () => {
    mockMember = null;
    const { container } = render(
      <>
        <CorporateHomeEntry />
        <CorporateSearchWelcome />
      </>,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('search welcome: «گفت‌وگو با پزشک» keeps the search and switches it to online visit', () => {
    mockQuery = { text: 'پوست', params: 'tehran' } as any;
    render(<CorporateSearchWelcome />);
    expect(screen.getByText('محمد عزیز، سلام')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /گفت‌وگو با پزشک/ }));
    // changeRoute keeps the current city/category/text (previousQueries) and only adds turn_type
    expect(mockChangeRoute).toHaveBeenCalledWith({ query: { turn_type: 'consult' } });
  });

  it('search welcome: no button once the list is already online visit', () => {
    mockQuery = { turn_type: 'consult' };
    render(<CorporateSearchWelcome />);
    expect(screen.getByText(/۳|3/)).toBeInTheDocument();
    expect(screen.queryByText(/گفت‌وگو با پزشک/)).toBeNull();
  });

  it('home pill links to the online-visit doctors', () => {
    render(<CorporateHomeEntry />);
    expect(screen.getByRole('link').getAttribute('href')).toBe('/s/?turn_type=consult');
  });
});
