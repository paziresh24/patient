/**
 * The visit-price preview must stay invisible to every visitor who did not opt in, on production too.
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import {
  cardActionPrice,
  cardPreviewProps,
  onlinePriceAmount,
  FactorPricePreview,
  isVisitPricePreviewOn,
  normaliseSlug,
  PatientInsuranceLine,
  placesText,
  PREVIEW_SORT,
  previewOrderItems,
  PriceTag,
  personShare,
  sampleVisitPrice,
  SearchInsuranceBar,
  setSelectedPatient,
  sortByInPersonPrice,
  useFactorPreviewAmount,
} from './visitPricePreview';
import * as fs from 'fs';
import * as path from 'path';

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

  it('card: no action price when off, so the card gets exactly the props it got before', () => {
    expect(cardActionPrice('ویزیت آنلاین: ۱۰۰ تومان', 'x-1', false)).toBeUndefined();
  });

  it('card boxes: online box shows the online amount + «پرداخت آنلاین»; booking box the in-person price + payment terms', () => {
    const slug = Array.from({ length: 80 }, (_, i) => `dr-${i}`).find(s => sampleVisitPrice(s)!.places.length > 1)!;
    const fn = cardActionPrice(<>ویزیت آنلاین: <span>۶۰۰٬۰۰۰</span></>, slug, true)!;
    const online = render(<div>{fn({ title: 'ویزیت آنلاین', url: '/x' })}</div>);
    expect(online.container.textContent).toBe('۶۰۰٬۰۰۰پرداخت آنلاین');
    const booking = render(<div>{fn({ title: 'نوبت‌دهی', url: '/booking/x' })}</div>);
    expect(booking.container.textContent).toMatch(/پرداخت آنلاین یا در مطب/);
    expect(booking.container.textContent).toMatch(/[۰-۹]{3}/);
    expect(render(<div>{fn({ title: 'تماس', url: 'tel:1' })}</div>).container.textContent).toBe('');
  });

  it('online amount comes out of both line shapes, without the «ویزیت آنلاین:» label', () => {
    const fromString = render(<div>{onlinePriceAmount('ویزیت آنلاین: ۱۲۰,۰۰۰ تومان')}</div>);
    expect(fromString.container.textContent).toMatch(/۱۲۰,۰۰۰/);
    expect(fromString.container.textContent).not.toMatch(/ویزیت/);
    expect(onlinePriceAmount('')).toBeNull();
  });

  it('Plasmic card: each action column renders its price between its badge and its button, in both button branches', () => {
    const src = fs.readFileSync(path.join(__dirname, '../../../.plasmic/plasmic/paziresh_24_search/PlasmicProductCard.tsx'), 'utf8');
    expect(src.match(/\{\$props\.actionPrice\?\.\(actionButton\) \?\? null\}\s*<Button/g)).toHaveLength(2);
    expect(src.match(/\$props\.actionPrice\s*\?\s*"vpp-box/g)).toHaveLength(2);
  });

  it('card plan: off gives the very same price and no boxes', () => {
    const props = { price: 'ویزیت آنلاین: ۱۰۰ تومان', actionButtons: [{ title: 'ویزیت آنلاین' }, { title: 'نوبت‌دهی' }] };
    expect(cardPreviewProps(props, 'dr-1', false)).toEqual({ price: props.price });
  });

  it('card plan: the middle price row goes only when the online amount really shows in a box', () => {
    const two = [{ title: 'ویزیت آنلاین' }, { title: 'نوبت‌دهی' }];
    const ok = cardPreviewProps({ price: 'ویزیت آنلاین: ۱۰۰ تومان', actionButtons: two }, 'dr-1', true);
    expect(ok.price).toBeUndefined();
    expect(ok.actionPrice).toBeDefined();
    // no button titled online → the row stays
    expect(cardPreviewProps({ price: 'ویزیت آنلاین: ۱۰۰ تومان', actionButtons: [{ title: 'گفتگو با پزشک' }, { title: 'نوبت‌دهی' }] }, 'dr-1', true).price).toBe('ویزیت آنلاین: ۱۰۰ تومان');
    // one outline button without a badge (the card may show its «risman» button instead) → no boxes, row stays
    const risman = cardPreviewProps({ price: 'ویزیت آنلاین: ۱۰۰ تومان', actionButtons: [{ title: 'ویزیت آنلاین', outline: true }] }, 'dr-1', true);
    expect(risman).toEqual({ price: 'ویزیت آنلاین: ۱۰۰ تومان' });
    // chatbot / no doctor → nothing changes
    expect(cardPreviewProps({ price: 'x', actionButtons: two, recordType: 'application.chatbot' }, 'dr-1', true)).toEqual({ price: 'x' });
    expect(cardPreviewProps({ price: 'x', actionButtons: two }, undefined, true)).toEqual({ price: 'x' });
  });

  it('online amount: a corporate-style element and a price without «تومان» are kept, never dropped', () => {
    const Corporate = () => <span>رایگان</span>;
    const el = <Corporate />;
    expect(onlinePriceAmount(el)).toBe(el);
    expect(onlinePriceAmount('ویزیت آنلاین: ۱۰۰٬۰۰۰')).toBe('۱۰۰٬۰۰۰');
  });

  it('same doctor, same sample price, whatever the slug form', () => {
    expect(normaliseSlug('/dr/%D8%AF%DA%A9%D8%AA%D8%B1-1/')).toBe('دکتر-1');
    expect(sampleVisitPrice('/dr/%D8%AF%DA%A9%D8%AA%D8%B1-1/')).toEqual(sampleVisitPrice('دکتر-1'));
  });

  it('sort option exists only when on; cheapest in-person visit first', () => {
    expect(previewOrderItems({ clinic: 'مرتبط‌ترین' }, false)).toEqual({ clinic: 'مرتبط‌ترین' });
    expect((previewOrderItems({ clinic: 'مرتبط‌ترین' }, true) as Record<string, string>)[PREVIEW_SORT]).toBe('ارزان‌ترین ویزیت حضوری');
    const items = ['a-1', 'b-2', 'c-3', 'd-4', 'e-5'].map(slug => ({ slug }));
    const prices = sortByInPersonPrice(items).map(i => sampleVisitPrice(i.slug)!.price);
    expect(prices).toEqual([...prices].sort((x, y) => x - y));
    expect(sortByInPersonPrice([{ title: 'x' }, { slug: 'a-1' }])[1]).toEqual({ title: 'x' });
  });

  it('a covered insurance strikes the doctor price and shows the final one; no «≈» or «تخمینی»', () => {
    // find a sample doctor that accepts a basic insurance
    const slug = Array.from({ length: 50 }, (_, i) => `dr-${i}`).find(s => sampleVisitPrice(s)!.base.length > 0)!;
    const p = sampleVisitPrice(slug)!;
    const ins = { base: p.base[0], supp: 'none' as const };
    const { container } = render(<PriceTag p={p} ins={ins} />);
    expect(container.querySelector('s')?.textContent).toBeTruthy();
    expect(container.textContent).not.toMatch(/≈|تخمین/);
    expect(personShare(p, ins).share).toBeLessThan(p.price);
    const plain = render(<PriceTag p={p} />);
    expect(plain.container.querySelector('s')).toBeNull();
  });

  it('both payment places read «پرداخت آنلاین یا در مطب» (one «پرداخت»)', () => {
    expect(placesText(['online', 'office'])).toBe('پرداخت آنلاین یا در مطب');
    expect(placesText(['office'])).toBe('پرداخت در مطب');
  });
});

describe('booking steps (preview on)', () => {
  beforeEach(() => setUrl('?visit_price_preview=1'));

  it('patient card, not selected: national code and insurance name only — no price, no acceptance, no chips', async () => {
    const { container } = render(<PatientInsuranceLine slug="dr-1" userId="u-new" nationalCode="0012345678" />);
    await act(async () => {});
    const text = container.textContent ?? '';
    expect(text).toMatch(/بیمه آزاد/);
    expect(text).toMatch(/678/);
    expect(text).not.toMatch(/مبلغ|قرارداد|تغییر بیمه|ثبت بیمه/);
  });

  it('patient card, selected: whether the doctor accepts each insurance, the change button and this person\'s visit price', async () => {
    const slug = Array.from({ length: 120 }, (_, i) => `dr-${i}`).find(s => sampleVisitPrice(s)!.base.includes('tamin'))!;
    const { container } = render(<PatientInsuranceLine slug={slug} userId="u-sel" nationalCode="0012345678" selected />);
    await act(async () => {});
    fireEvent.click(screen.getByText('ثبت بیمه'));
    fireEvent.click(screen.getByText('تامین اجتماعی'));
    fireEvent.click(screen.getByText('تأیید'));
    const text = container.textContent ?? '';
    expect(text).toMatch(/تامین اجتماعی \(طرف قرارداد پزشک\)/);
    expect(text).toMatch(/مبلغ ویزیت این مراجعه‌کننده/);
    expect(text).not.toMatch(/سهم/);
    expect(container.querySelector('s')).not.toBeNull();
    fireEvent.click(screen.getByText('تغییر بیمه'));
    expect(screen.getByText('تکمیلی:')).toBeTruthy();
  });

  it('one card per person: the rows sit inside the card; edit can be a pencil only', () => {
    const Select = require('../booking/components/select/select').default;
    const { container } = render(
      <Select selected={false} onSelect={() => {}} title="مریم قانع" actionText="ویرایش" actionIcon={<i data-testid="pencil" />} actionIconOnly action={() => {}} footer={<div data-testid="rows" />} />,
    );
    const card = container.firstElementChild!;
    expect(card.querySelector('[data-testid="rows"]')).not.toBeNull();
    const edit = screen.getByLabelText('ویرایش');
    expect(edit.textContent).toBe('');
    expect(edit.querySelector('[data-testid="pencil"]')).not.toBeNull();
  });

  it('the preview bar stays under the site\'s modals (edit user form)', () => {
    const src = fs.readFileSync(path.join(__dirname, 'visitPricePreview.tsx'), 'utf8');
    const z = Number(src.match(/position: 'fixed', bottom: 72, right: 12, zIndex: (\d+)/)![1]);
    // the mobile edit form is a bottom sheet (DsDrawer, z from 900); desktop is a modal (999)
    expect(z).toBeLessThan(900);
  });

  it('time and patient steps no longer carry the price, payment or cancellation box', () => {
    const src = fs.readFileSync(path.join(__dirname, '../booking/views/index.tsx'), 'utf8');
    expect(src).not.toMatch(/BookingPriceSummary|FactorPricePreview/);
  });

  it('factor: full price, payment method, «nothing more at the office», cancellation rules, no deposit wording', async () => {
    const slug = Array.from({ length: 80 }, (_, i) => `dr-${i}`).find(s => sampleVisitPrice(s)!.places.length > 1)!;
    setSelectedPatient('u-1', slug);
    render(<FactorPricePreview slug={slug} />);
    await act(async () => {});
    const box = screen.getByTestId('visit-price-factor');
    expect(box.textContent).toMatch(/روش پرداخت \(تعیین‌شده توسط پزشک\)/);
    expect(box.textContent).toMatch(/در مطب برای این ویزیت هیچ مبلغ دیگری نمی‌پردازید/);
    expect(box.textContent).toMatch(/قوانین لغو این پزشک/);
    expect(box.textContent).not.toMatch(/بیعانه|پیش.?پرداخت/);
    fireEvent.click(screen.getByLabelText('پرداخت در مطب'));
    expect(box.textContent).toMatch(/الان هیچ مبلغی نمی‌پردازید/);
  });

  it('search page shows the active insurance and changing it reprices with strike-through', async () => {
    const slug = Array.from({ length: 80 }, (_, i) => `dr-${i}`).find(s => sampleVisitPrice(s)!.base.includes('tamin'))!;
    render(
      <>
        <SearchInsuranceBar />
      </>,
    );
    await act(async () => {});
    expect(screen.getByTestId('search-insurance-bar').textContent).toMatch(/بیمهٔ شما: بیمه آزاد/);
    fireEvent.click(screen.getByText('تغییر بیمه'));
    fireEvent.click(screen.getByText('تامین اجتماعی'));
    expect(screen.getByTestId('search-insurance-bar').textContent).toMatch(/بیمهٔ شما: تامین اجتماعی/);
    const stored = JSON.parse(window.localStorage.getItem('visit_price_preview_ins') || '{}');
    expect(stored.self.base).toBe('tamin');
    const { container } = render(<PriceTag p={sampleVisitPrice(slug)!} ins={stored.self} />);
    expect(container.querySelector('s')).not.toBeNull();
  });

  it('factor: another doctor\'s patient insurance is never used, and no doctor means no preview', async () => {
    const slugs = Array.from({ length: 120 }, (_, i) => `dr-${i}`).filter(s => sampleVisitPrice(s)!.base.includes('tamin'));
    const [a, b] = slugs;
    window.localStorage.setItem('visit_price_preview_ins', JSON.stringify({ kid: { base: 'tamin', supp: 'none' } }));
    setSelectedPatient('kid', a);
    let amount: number | null = -1;
    const Probe = ({ slug }: { slug?: string }) => {
      amount = useFactorPreviewAmount(slug);
      return null;
    };
    const r = render(<Probe slug={b} />);
    await act(async () => {});
    expect(amount).toBe(sampleVisitPrice(b)!.price); // priced as «بیمه آزاد», not the kid's Tamin at doctor A
    r.rerender(<Probe />);
    await act(async () => {});
    expect(amount).toBeNull();
  });

  it('factor: choosing «پرداخت در مطب» makes the amount paid now 0', async () => {
    const slug = Array.from({ length: 120 }, (_, i) => `dr-${i}`).find(s => sampleVisitPrice(s)!.places.length > 1)!;
    let amount: number | null = -1;
    const Probe = () => {
      amount = useFactorPreviewAmount(slug);
      return null;
    };
    render(
      <>
        <FactorPricePreview slug={slug} />
        <Probe />
      </>,
    );
    await act(async () => {});
    fireEvent.click(screen.getByLabelText('پرداخت آنلاین'));
    expect(amount).toBeGreaterThan(0);
    fireEvent.click(screen.getByLabelText('پرداخت در مطب'));
    expect(amount).toBe(0);
  });

  it('factor wrapper: the pay button is disabled while the preview invoice shows', () => {
    const src = fs.readFileSync(path.join(__dirname, '../booking/views/factor/wrapper.tsx'), 'utf8');
    expect(src).toMatch(/disabled=\{disabled \|\| previewAmount !== null/);
  });
});

