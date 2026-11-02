import { render } from '@testing-library/react';
import PlasmicSeoBoxInfo from '../../../../../.plasmic/plasmic/paziresh_24_search/PlasmicSeoBoxInfo';

// DR-43 e2e: the server renders the default SEO box (has an <h1>) and the client swaps to this Plasmic box once
// GrowthBook loads. The Plasmic box used a <div> for the heading, so the page lost its only <h1> after hydration.
beforeAll(() => {
  // jsdom has no matchMedia; Plasmic's screen-variant hook reads it on mount
  window.matchMedia =
    window.matchMedia ??
    ((q: string) => ({ matches: false, media: q, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {} } as any));
});

describe('Plasmic SEO box heading', () => {
  it('renders the page heading as exactly one <h1>', () => {
    const { container } = render(<PlasmicSeoBoxInfo title="دکتر پوست و مو در سعادت آباد" description="d" content="<p>x</p>" footer={[]} />);
    const h1s = container.querySelectorAll('h1');
    expect(h1s.length).toBe(1);
    expect(h1s[0].textContent).toBe('دکتر پوست و مو در سعادت آباد');
  });
});
