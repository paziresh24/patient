import { fireEvent, render, screen } from '@testing-library/react';
import Info from './info';

const MEN = 'https://www.paziresh24.com/api/getImage/p24/search-men/noimage.png';
const WOMEN = 'https://www.paziresh24.com/api/getImage/p24/search-women/noimage.png';
const HOSPITAL = 'https://cdn.paziresh24.com/getImage/p24/search-hospitalclinic/noimage.png';

const img = (alt: string) => screen.getByAltText(alt) as HTMLImageElement;

describe('profile Info avatar', () => {
  describe('center variant (regression: centre pages showed the doctor avatar)', () => {
    it('shows the hospital placeholder when the centre has no photo', () => {
      render(<Info variant="center" image={HOSPITAL} displayName="بیمارستان مفرح تهران" />);
      expect(img('بیمارستان مفرح تهران').src).toBe(HOSPITAL);
    });

    it('shows the hospital placeholder when image is empty', () => {
      render(<Info variant="center" image="" displayName="کلینیک الف" />);
      expect(img('کلینیک الف').src).toBe(HOSPITAL);
    });

    it('never shows a doctor placeholder even if the API sends one', () => {
      render(<Info variant="center" image={MEN} displayName="آزمایشگاه ب" />);
      expect(img('آزمایشگاه ب').src).toBe(HOSPITAL);
    });

    it('keeps a real centre photo', () => {
      const real = 'https://cdn.paziresh24.com/getImage/p24/search-hospitalclinic/abc.jpg';
      render(<Info variant="center" image={real} displayName="بیمارستان ج" />);
      expect(img('بیمارستان ج').src).toBe(real);
    });

    it('after a photo load error falls back to the hospital placeholder, not a doctor', () => {
      const real = 'https://cdn.paziresh24.com/getImage/p24/search-hospitalclinic/broken.jpg';
      render(<Info variant="center" image={real} displayName="بیمارستان د" />);
      fireEvent.error(img('بیمارستان د'));
      expect(img('بیمارستان د').src).toBe(HOSPITAL);
    });

    it('if even the placeholder fails, renders no <img> (no broken image, no doctor)', () => {
      render(<Info variant="center" image={HOSPITAL} displayName="بیمارستان ه" />);
      fireEvent.error(img('بیمارستان ه'));
      expect(screen.queryByAltText('بیمارستان ه')).toBeNull();
    });

    it('does not open the photo lightbox for the placeholder', () => {
      render(<Info variant="center" image={HOSPITAL} displayName="بیمارستان و" />);
      expect(screen.queryByRole('button', { name: /بزرگ‌نمایی/ })).toBeNull();
    });

    it('opens the lightbox for a real centre photo', () => {
      render(
        <Info variant="center" image="https://cdn.paziresh24.com/getImage/p24/search-hospitalclinic/abc.jpg" displayName="بیمارستان ز" />,
      );
      expect(screen.getByRole('button', { name: /بزرگ‌نمایی/ })).toBeTruthy();
    });
  });

  describe('doctor variant (default, unchanged behaviour)', () => {
    it('still shows the men placeholder for a missing photo', () => {
      render(<Info image="" displayName="دکتر الف" />);
      expect(img('دکتر الف').src).toBe(MEN);
    });

    it('keeps a real doctor photo and swaps to the doctor default on error', () => {
      const real = 'https://pic.paziresh24.com/api/image/9';
      render(<Info image={real} displayName="دکتر ب" />);
      expect(img('دکتر ب').src).toBe(real);
      fireEvent.error(img('دکتر ب'));
      expect(img('دکتر ب').src).toBe(MEN);
      expect(img('دکتر ب').src).not.toBe(WOMEN);
    });
  });
});
