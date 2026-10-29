import ProductCard from '.plasmic/ProductCard';
import { render } from '@testing-library/react';
import { cardUrl } from './landingPick';

jest.mock('next/router', () => ({ useRouter: () => ({ query: {}, push: jest.fn(), asPath: '/s/tehran/' }) }));

beforeAll(() => {
  Object.defineProperty(window, 'matchMedia', {
    value: () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }),
  });
});

describe('DR-56 landing rows — the real doctor card', () => {
  it('links the name and photo to the doctor profile (the card reads `url.destination`, not `href`)', () => {
    const card = { id: 'x', title: 'محمدی', prefix: 'دکتر', url: '/dr/x/' };
    const { container } = render(
      <ProductCard
        title="دکتر محمدی"
        avatarSrc="/a.png"
        actionButtons={[{ title: 'نوبت', url: '/booking/x/' }] as any}
        url={cardUrl(card) as any}
      />,
    );
    const hrefs = Array.from(container.querySelectorAll('a')).map(a => a.getAttribute('href'));
    expect(hrefs.filter(h => h?.startsWith('/dr/x')).length).toBeGreaterThan(0);
    expect(hrefs).not.toContain(null);
  });
});
