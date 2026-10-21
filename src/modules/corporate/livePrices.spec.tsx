import { render, renderHook, screen } from '@testing-library/react';
import { LIVE_PLAN } from './mock';
import { corporateCardPrice, useCorporateProfilePrice } from './livePrices';

let mockMember: { plan: typeof LIVE_PLAN; firstName: string } | null = null;
jest.mock('./rollout', () => ({ useCorporateMember: () => mockMember }));

const label = 'ویزیت آنلاین: ۹۸,۰۰۰ تومان';
const member = { plan: LIVE_PLAN, firstName: 'محمد' };

describe('corporate live prices', () => {
  it('returns the card line itself, untouched, for everyone else', () => {
    const fragment = <>ویزیت آنلاین: ۹۸,۰۰۰</>;
    expect(corporateCardPrice(label, { price: '۹۸,۰۰۰ تومان' }, false, null)).toBe(label);
    expect(corporateCardPrice(fragment, { consult_services: [{ free_price: '980000' }] }, true, null)).toBe(fragment);
    expect(corporateCardPrice('', { price: '۹۸,۰۰۰ تومان' }, false, member)).toBe('');
    expect(corporateCardPrice(undefined, {}, false, member)).toBeUndefined();
  });

  it('strikes the fee and shows «رایگان» for the member (explicit price, with VAT)', () => {
    const { container } = render(<>{corporateCardPrice(label, { price: '۱۰۰,۰۰۰ تومان' }, true, member)}</>);
    expect(container.querySelector('s')?.textContent).toBe('103,000');
    expect(screen.getByText('رایگان')).toBeInTheDocument();
  });

  it('reads the fee from consult_services (rial) when the card has no price', () => {
    const { container } = render(<>{corporateCardPrice(label, { consult_services: [{ free_price: '2500000' }] }, false, member)}</>);
    expect(container.querySelector('s')?.textContent).toBe('250,000');
  });

  it('profile price: null for everyone else, struck fee + «رایگان» for the member', () => {
    mockMember = null;
    expect(renderHook(() => useCorporateProfilePrice(2500000, false)).result.current).toBeNull();
    mockMember = member;
    const { result } = renderHook(() => useCorporateProfilePrice(2500000, false));
    const { container } = render(<>{result.current}</>);
    expect(container.querySelector('s')?.textContent).toBe('250,000');
    expect(screen.getByText('رایگان')).toBeInTheDocument();
  });
});
