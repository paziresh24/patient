import { render } from '@testing-library/react';
import { onlineVisitPriceLabel } from './onlineVisitPrice';

describe('onlineVisitPriceLabel wording', () => {
  const psychologist = { price: '300000', expertises: [{ expertise_groups: [{ name: 'روانشناسی' }] }] };
  const doctor = { price: '300000', expertises: [{ expertise_groups: [{ name: 'پوست و مو' }] }] };
  const psychiatrist = { price: '300000', expertises: [{ expertise_groups: [{ name: 'روانپزشکی' }] }] };

  it('says «جلسه آنلاین» for a psychologist', () => {
    expect(String(onlineVisitPriceLabel(psychologist, false))).toMatch(/^جلسه آنلاین: /);
  });

  it('keeps «ویزیت آنلاین» for doctors, psychiatrists and unknown expertise', () => {
    expect(String(onlineVisitPriceLabel(doctor, false))).toMatch(/^ویزیت آنلاین: /);
    expect(String(onlineVisitPriceLabel(psychiatrist, false))).toMatch(/^ویزیت آنلاین: /);
    expect(String(onlineVisitPriceLabel({ price: '300000' }, false))).toMatch(/^ویزیت آنلاین: /);
  });

  it('gives the same amount text with either label', () => {
    const amount = (v: unknown) => String(v).replace(/^(?:ویزیت|جلسه) آنلاین: /, '');
    expect(amount(onlineVisitPriceLabel(psychologist, false))).toBe(amount(onlineVisitPriceLabel(doctor, false)));
  });

  describe('price built from the online-visit fee (no explicit price)', () => {
    const withFee = (group: string) => ({ consult_services: [{ free_price: '3000000' }], expertises: [{ expertise_groups: [{ name: group }] }] });
    const text = (node: React.ReactNode) => render(<div>{node}</div>).container.textContent;

    beforeAll(() => {
      process.env.NEXT_PUBLIC_VISIT_PRICE_PREVIEW = '1';
    });
    afterAll(() => {
      delete process.env.NEXT_PUBLIC_VISIT_PRICE_PREVIEW;
    });

    it('labels the fee «جلسه آنلاین» for a psychologist and «ویزیت آنلاین» for a doctor, same amount', () => {
      const psy = text(onlineVisitPriceLabel(withFee('روانشناسی'), false));
      const doc = text(onlineVisitPriceLabel(withFee('پوست و مو'), false));
      expect(psy).toMatch(/^جلسه آنلاین: /);
      expect(doc).toMatch(/^ویزیت آنلاین: /);
      expect(psy?.replace(/^جلسه آنلاین/, '')).toBe(doc?.replace(/^ویزیت آنلاین/, ''));
    });
  });
});
