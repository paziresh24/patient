/**
 * The visit-price preview must stay invisible to every visitor who did not opt in, on production too.
 */
import { render, screen } from '@testing-library/react';
import { cardPriceWithPreview, isVisitPricePreviewOn, normaliseSlug, sampleVisitPrice } from './visitPricePreview';

const setUrl = (search: string) => window.history.replaceState({}, '', `/s/tehran/${search}`);

beforeEach(() => {
  window.localStorage.clear();
  document.cookie = 'visit_price_preview=; path=/; max-age=0';
  delete process.env.NEXT_PUBLIC_VISIT_PRICE_PREVIEW;
  setUrl('');
});

describe('visit price preview flag', () => {
  it('is off for a visitor who never opted in', () => {
    expect(isVisitPricePreviewOn()).toBe(false);
  });

  it('turns on with ?visit_price_preview=1 and stays on without the param', () => {
    setUrl('?visit_price_preview=1');
    expect(isVisitPricePreviewOn()).toBe(true);
    setUrl('');
    expect(isVisitPricePreviewOn()).toBe(true);
  });

  it('turns off for good with ?visit_price_preview=0', () => {
    setUrl('?visit_price_preview=1');
    isVisitPricePreviewOn();
    setUrl('?visit_price_preview=0');
    expect(isVisitPricePreviewOn()).toBe(false);
    setUrl('');
    expect(isVisitPricePreviewOn()).toBe(false);
  });

  it('card price prop is the very same value when off (empty stays empty, a string stays a string)', () => {
    // The Plasmic card shows its price row only for a truthy price, and turns a «… تومان» string into the sign.
    expect(cardPriceWithPreview(undefined, 'x-1', false)).toBeUndefined();
    expect(cardPriceWithPreview('', 'x-1', false)).toBe('');
    expect(cardPriceWithPreview('ویزیت آنلاین: ۱۰۰ تومان', 'x-1', false)).toBe('ویزیت آنلاین: ۱۰۰ تومان');
  });

  it('card shows the in-person line when on', () => {
    render(<div data-testid="c">{cardPriceWithPreview('ویزیت آنلاین: ۱۰۰', 'x-1', true) as React.ReactNode}</div>);
    expect(screen.getByTestId('c').textContent).toMatch(/ویزیت آنلاین: ۱۰۰/);
    expect(screen.getByTestId('c').textContent).toMatch(/ویزیت حضوری/);
  });

  it('same doctor, same sample price, whatever the slug form', () => {
    expect(normaliseSlug('/dr/%D8%AF%DA%A9%D8%AA%D8%B1-1/')).toBe('دکتر-1');
    expect(sampleVisitPrice('/dr/%D8%AF%DA%A9%D8%AA%D8%B1-1/')).toEqual(sampleVisitPrice('دکتر-1'));
  });
});
