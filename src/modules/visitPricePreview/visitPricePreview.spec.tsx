import React from 'react';
/**
 * The visit-price preview must stay invisible to every visitor who did not opt in, on production too.
 */
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import {
  cardActionPrice,
  cardPreviewProps,
  fa,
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
  previewPaysOnline,
  sampleVisitPrice,
  SearchInsuranceChip,
  setSelectedPatient,
  sortByInPersonPrice,
  useFactorPreviewAmount,
  usePresenceBoxPreview,
  VisitPaidNote,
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

  it('card boxes: header, badge, price and payment terms, right-aligned in each box; the other buttons keep only their badge', () => {
    const slug = Array.from({ length: 80 }, (_, i) => `dr-${i}`).find(s => sampleVisitPrice(s)!.places[0] === 'office')!;
    const fn = cardActionPrice(
      <>
        ویزیت آنلاین: <span>۶۰۰٬۰۰۰</span>
      </>,
      slug,
      true,
    )!;
    const online = render(<div>{fn({ title: 'ویزیت آنلاین', url: '/x', top_title: 'آنلاین: <b>یک ربع پیش</b>' })}</div>);
    expect(online.container.querySelector('[data-vpp-box-header]')!.textContent).toBe('ویزیت آنلاین');
    expect(online.container.querySelector('[data-vpp-badge]')!.textContent).toBe('آنلاین: یک ربع پیش');
    expect(online.container.querySelector('[data-vpp-badge] b')!.className).toBe('');
    // the online visit is always paid online: its box carries no payment line (owner 2026-11-08)
    expect(online.container.textContent).toMatch(/۶۰۰٬۰۰۰$/);
    const booking = render(<div>{fn({ title: 'نوبت‌دهی', url: '/booking/x', top_title: 'نوبت: <b>فردا</b>' })}</div>);
    expect(booking.container.querySelector('[data-vpp-box-header]')!.textContent).toBe('ویزیت حضوری');
    expect(booking.container.textContent).toMatch(/نوبت: فردا/);
    // no payment label on either box: the in-person «i» says how and when it is paid (owner 2026-11-08)
    expect(booking.container.textContent).not.toMatch(/پرداخت (در مطب|آنلاین)/);
    expect(booking.container.textContent).toMatch(/[۰-۹]{3}/);
    expect(render(<div>{fn({ title: 'تماس', url: 'tel:1' })}</div>).container.textContent).toBe('');
    expect(render(<div>{fn({ title: 'تماس', url: 'tel:1', top_title: 'پاسخ: <b>سریع</b>' })}</div>).container.textContent).toBe(
      'پاسخ: سریع',
    );
  });

  it('card boxes: a missing badge or online price keeps its row, so both boxes stay level', () => {
    const fn = cardActionPrice(undefined, 'dr-1', true)!;
    const online = render(<div>{fn({ title: 'ویزیت آنلاین', url: '/x' })}</div>);
    expect(online.container.querySelector('[data-vpp-box-header]')).not.toBeNull();
    const badgeRow = online.container.querySelector('[data-vpp-badge]')!;
    expect(badgeRow.textContent).toBe('');
    expect(badgeRow.className).toMatch(/h-\[22px\]/);
    expect(online.container.querySelector('[data-vpp-action-price] > span:last-child')!.className).toMatch(/min-h-\[36px\]/);
  });

  it('card boxes, older card stack: the card draws its own badge, the preview never draws a second one', () => {
    const fn = cardActionPrice('ویزیت آنلاین: ۱۰۰ تومان', 'dr-1', true)!;
    const r = render(<div>{fn({ title: 'نوبت‌دهی', url: '/b', top_title: 'نوبت: <b>فردا</b>' }, 'legacy')}</div>);
    expect(r.container.querySelector('[data-vpp-badge]')).toBeNull();
    expect(r.container.textContent).not.toMatch(/فردا/);
    expect(r.container.querySelector('[data-vpp-box-header]')!.className).toMatch(/order-first/);
  });

  it('in-person price: an «i» explains a struck price in one tap, then how the fee is paid', async () => {
    const slug = Array.from({ length: 120 }, (_, i) => `dr-${i}`).find(s => sampleVisitPrice(s)!.base.includes('tamin'))!;
    const p = sampleVisitPrice(slug)!;
    const fn = cardActionPrice(undefined, slug, true, { base: 'tamin', supp: 'none' })!;
    const r = render(<div>{fn({ title: 'نوبت‌دهی', url: '/b' })}</div>);
    fireEvent.click(r.getByLabelText('توضیح مبلغ ویزیت'));
    const parts = Array.from(r.getByRole('tooltip').children).map(c => c.textContent);
    expect(parts[0]).toMatch(/^ویزیت آزاد [۰-۹٬]+ تومان است که [۰-۹٬]+ تومان آن را بیمه تامین اجتماعی پوشش می‌دهد\.$/);
    expect(parts[1]).toMatch(p.places[0] === 'office' ? /روز ویزیت در مطب می‌پردازید/ : /موقع گرفتن نوبت آنلاین می‌پردازید/);
    expect(r.getByRole('tooltip').textContent).not.toMatch(/قیمت پزشک/);
    expect(r.getByRole('tooltip').textContent).toContain(fa(p.price));
  });

  it('in-person box on search: without an insurance the «i» still says how and when the fee is paid (the card keeps one short line)', () => {
    const slugs = Array.from({ length: 200 }, (_, i) => `dr-pay-${i}`);
    const office = slugs.find(s => sampleVisitPrice(s)!.places[0] === 'office')!;
    const online = slugs.find(s => sampleVisitPrice(s)!.places[0] === 'online')!;
    const tip = (slug: string) => {
      const r = render(<div>{cardActionPrice(undefined, slug, true)!({ title: 'نوبت‌دهی', url: '/b' })}</div>);
      fireEvent.click(within(r.container).getByLabelText('توضیح مبلغ ویزیت'));
      const t = within(r.container).getByRole('tooltip').textContent;
      r.unmount();
      return t;
    };
    expect(tip(office)).toBe('مبلغ ویزیت را روز ویزیت در مطب می‌پردازید؛ موقع گرفتن نوبت پرداختی ندارید.');
    expect(tip(online)).toMatch(
      /^مبلغ ویزیت را موقع گرفتن نوبت آنلاین می‌پردازید و در مطب پرداختی ندارید\.اگر نوبت را تا [۰-۹]+ ساعت قبل لغو کنید، کل مبلغ برمی‌گردد\.$/,
    );
  });

  it('online amount comes out of both line shapes, without the «ویزیت آنلاین:» label', () => {
    const fromString = render(<div>{onlinePriceAmount('ویزیت آنلاین: ۱۲۰,۰۰۰ تومان')}</div>);
    expect(fromString.container.textContent).toMatch(/۱۲۰,۰۰۰/);
    expect(fromString.container.textContent).not.toMatch(/ویزیت/);
    expect(onlinePriceAmount('')).toBeNull();
  });

  it('Plasmic card: each action column renders its box before its button, in both button branches; the current stack hides its own badge only while the preview is on', () => {
    const src = fs.readFileSync(path.join(__dirname, '../../../.plasmic/plasmic/paziresh_24_search/PlasmicProductCard.tsx'), 'utf8');
    expect(src.match(/\{\$props\.actionPrice\?\.\(actionButton\) \?\? null\}\s*<Button/g)).toHaveLength(1);
    expect(src.match(/\{\$props\.actionPrice\?\.\(actionButton, "legacy"\) \?\? null\}\s*<Button/g)).toHaveLength(1);
    expect(src.match(/\$props\.actionPrice\s*\?\s*"vpp-box/g)).toHaveLength(2);
    expect(src).toMatch(/return !\$props\.actionPrice && compactTopTitle\(actionButton\.top_title\)/);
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
    expect(
      cardPreviewProps(
        { price: 'ویزیت آنلاین: ۱۰۰ تومان', actionButtons: [{ title: 'گفتگو با پزشک' }, { title: 'نوبت‌دهی' }] },
        'dr-1',
        true,
      ).price,
    ).toBe('ویزیت آنلاین: ۱۰۰ تومان');
    // one outline button without a badge (the card may show its «risman» button instead) → no boxes, row stays
    const risman = cardPreviewProps(
      { price: 'ویزیت آنلاین: ۱۰۰ تومان', actionButtons: [{ title: 'ویزیت آنلاین', outline: true }] },
      'dr-1',
      true,
    );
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

  it('the doctor sets one payment place; the patient never gets a choice', () => {
    const all = Array.from({ length: 200 }, (_, i) => sampleVisitPrice(`dr-${i}`)!);
    expect(all.every(p => p.places.length === 1)).toBe(true);
    expect(all.some(p => p.places[0] === 'online') && all.some(p => p.places[0] === 'office')).toBe(true);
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

  it('patient card, selected: one row of ✓/✕ insurance tags with the change link, a short price label, no name repeated', async () => {
    const slug = Array.from({ length: 120 }, (_, i) => `dr-${i}`).find(
      s => sampleVisitPrice(s)!.base.includes('tamin') && !sampleVisitPrice(s)!.supp.includes('dey'),
    )!;
    const { container } = render(<PatientInsuranceLine slug={slug} userId="u-sel" nationalCode="0012345678" selected />);
    await act(async () => {});
    fireEvent.click(screen.getByText('ثبت بیمه'));
    fireEvent.click(screen.getByText('تامین اجتماعی'));
    fireEvent.click(screen.getByText('بیمه دی'));
    fireEvent.click(screen.getByText('تأیید'));
    const text = container.textContent ?? '';
    const tags = Array.from(container.querySelectorAll('[data-testid="patient-insurance"] span.rounded-full'));
    expect(tags.map(t => t.hasAttribute('data-accepted'))).toEqual([true, false]);
    expect(tags[0].textContent).toMatch(/^✓تامین اجتماعی/);
    expect(tags[1].textContent).toMatch(/^✕بیمه دی/);
    // the tags and the change link share one row
    expect(screen.getByText('تغییر بیمه').parentElement).toBe(tags[0].parentElement!.parentElement);
    expect(text).toMatch(/مبلغ قابل پرداخت:/);
    expect(text).not.toMatch(/مراجعه‌کننده|سهم/);
    // national code line: no insurance name on the selected card
    expect(container.querySelector('[data-testid="patient-insurance"] > div')!.textContent).not.toMatch(/تامین/);
    expect(container.querySelector('s')).not.toBeNull();
    fireEvent.click(screen.getByText('تغییر بیمه'));
    expect(screen.getByText('تکمیلی:')).toBeTruthy();
  });

  it('one card per person: the rows sit inside the card; edit can be a pencil only', () => {
    const Select = require('../booking/components/select/select').default;
    const { container } = render(
      <Select
        selected={false}
        onSelect={() => {}}
        title="مریم قانع"
        actionText="ویرایش"
        actionIcon={<i data-testid="pencil" />}
        actionIconOnly
        action={() => {}}
        footer={<div data-testid="rows" />}
      />,
    );
    const card = container.firstElementChild!;
    expect(card.querySelector('[data-testid="rows"]')).not.toBeNull();
    const edit = screen.getByLabelText('ویرایش');
    expect(edit.textContent).toBe('');
    expect(edit.querySelector('[data-testid="pencil"]')).not.toBeNull();
  });

  it("the preview bar stays under the site's modals (edit user form)", () => {
    const src = fs.readFileSync(path.join(__dirname, 'visitPricePreview.tsx'), 'utf8');
    const z = Number(src.match(/position: 'fixed',\s*bottom: 72,\s*right: 12,\s*zIndex: (\d+)/)![1]);
    // the mobile edit form is a bottom sheet (DsDrawer, z from 900); desktop is a modal (999)
    expect(z).toBeLessThan(900);
  });

  it('time and patient steps no longer carry the price, payment or cancellation box', () => {
    const src = fs.readFileSync(path.join(__dirname, '../booking/views/index.tsx'), 'utf8');
    expect(src).not.toMatch(/BookingPriceSummary|FactorPricePreview/);
  });

  it('factor: one price line without insurance; notes in one grey box, one short line each; long texts behind «جزئیات»', async () => {
    const slug = Array.from({ length: 120 }, (_, i) => `dr-${i}`).find(s => sampleVisitPrice(s)!.places[0] === 'online')!;
    window.localStorage.setItem('visit_price_preview_ins', '{}');
    render(<FactorPricePreview slug={slug} rules={['<b>همراه داشتن مدارک قبلی الزامی است</b>', 'قانون دوم مطب']} />);
    await act(async () => {});
    const box = screen.getByTestId('visit-price-factor');
    expect(box.textContent).toMatch(/هزینهٔ ویزیت/);
    expect(box.textContent).not.toMatch(/مبلغ قابل پرداخت/);
    const notes = screen.getByTestId('visit-price-notes');
    const lines = Array.from(notes.querySelectorAll('li')).map(li => (li.querySelector('span.flex-1')!.textContent ?? '').trim());
    expect(lines[0]).toBe('تسویه کامل (بدون پرداخت در مطب)');
    expect(lines[1]).toMatch(/^شرایط لغو: بازگشت وجه تا [۰-۹]+ ساعت قبل از نوبت$/);
    expect(notes.querySelectorAll('li')[1].querySelector('b')!.textContent).toMatch(/^بازگشت وجه تا/);
    expect(lines[2]).toBe('همراه داشتن مدارک قبلی الزامی است');
    // short lines: the owner's two examples (six words each, «۲۴» counted) set the bar
    expect(lines[0].split(/\s+/).length <= 6).toBe(true);
    expect(box.textContent).not.toMatch(/بیعانه|پیش.?پرداخت|به انتخاب شما|قانون دوم مطب/);
    expect(box.querySelectorAll('input[type="radio"]')).toHaveLength(0);
    fireEvent.click(screen.getAllByText('جزئیات')[1]);
    await act(async () => {});
    expect(document.body.textContent).toMatch(/قانون دوم مطب/);
  });

  it('factor: with an insurance, the cover and the amount to pay are shown', async () => {
    const slug = Array.from({ length: 120 }, (_, i) => `dr-${i}`).find(
      s => sampleVisitPrice(s)!.places[0] === 'online' && sampleVisitPrice(s)!.base.includes('tamin'),
    )!;
    // the patient picked on the booking page, with Tamin, for this same doctor
    render(<PatientInsuranceLine slug={slug} userId="k" nationalCode="0012345678" selected />);
    await act(async () => {});
    fireEvent.click(screen.getByText('ثبت بیمه'));
    fireEvent.click(screen.getByText('تامین اجتماعی'));
    fireEvent.click(screen.getByText('تأیید'));
    setSelectedPatient('k', slug);
    render(<FactorPricePreview slug={slug} />);
    await act(async () => {});
    const box = screen.getByTestId('visit-price-factor');
    expect(box.textContent).toMatch(/پوشش تامین اجتماعی/);
    expect(box.textContent).toMatch(/مبلغ قابل پرداخت/);
  });

  it('search: a compact insurance chip (no row of its own); changing it reprices with strike-through', async () => {
    const slug = Array.from({ length: 80 }, (_, i) => `dr-${i}`).find(s => sampleVisitPrice(s)!.base.includes('tamin'))!;
    render(<SearchInsuranceChip />);
    await act(async () => {});
    const chip = screen.getByTestId('search-insurance-chip');
    expect(chip.tagName).toBe('BUTTON');
    expect(chip.textContent).toBe('بیمهٔ شما؟');
    expect(chip.className).toMatch(/border-dashed/);
    fireEvent.click(chip);
    await act(async () => {});
    fireEvent.click(screen.getByText('تامین اجتماعی'));
    expect(screen.getByTestId('search-insurance-chip').textContent).toBe('تامین');
    const stored = JSON.parse(window.localStorage.getItem('visit_price_preview_ins') || '{}');
    expect(stored.self.base).toBe('tamin');
    const { container } = render(<PriceTag p={sampleVisitPrice(slug)!} ins={stored.self} />);
    expect(container.querySelector('s')).not.toBeNull();
    // the site's own button, and a way to clear the setting
    fireEvent.click(screen.getByTestId('search-insurance-chip'));
    await act(async () => {});
    expect(screen.getByText('تأیید').closest('button')!.className).toMatch(/rounded/);
    fireEvent.click(screen.getByText('حذف بیمه'));
    await act(async () => {});
    expect(screen.getByTestId('search-insurance-chip').textContent).toBe('بیمهٔ شما؟');
    expect(JSON.parse(window.localStorage.getItem('visit_price_preview_ins') || '{}').self).toBeUndefined();
  });

  it('search page: no insurance row under the filters any more', () => {
    const src = fs.readFileSync(path.join(__dirname, '../../pages/s/[[...params]].tsx'), 'utf8');
    expect(src).not.toMatch(/SearchInsuranceBar/);
    for (const f of ['../search/components/filters/rowFilter/index.tsx', '../search/components/filters/mobileToolbar/index.tsx'])
      expect(fs.readFileSync(path.join(__dirname, f), 'utf8')).toMatch(/<SearchInsuranceChip \/>/);
  });

  it("factor: another doctor's patient insurance is never used, and no doctor means no preview", async () => {
    const slugs = Array.from({ length: 120 }, (_, i) => `dr-${i}`).filter(
      s => sampleVisitPrice(s)!.places[0] === 'online' && sampleVisitPrice(s)!.base.includes('tamin'),
    );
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

  it("factor: the patient's accepted insurance shows as a cover row and lowers the amount to pay", async () => {
    const slug = Array.from({ length: 200 }, (_, i) => `dr-cover-${i}`).find(
      s => sampleVisitPrice(s)!.places[0] === 'online' && sampleVisitPrice(s)!.base.includes('tamin'),
    )!;
    const p = sampleVisitPrice(slug)!;
    const { container } = render(<PatientInsuranceLine slug={slug} userId="u-cover" selected />);
    await act(async () => {});
    fireEvent.click(screen.getByText('ثبت بیمه'));
    fireEvent.click(screen.getAllByText('تامین اجتماعی').slice(-1)[0]);
    setSelectedPatient('u-cover', slug);
    container.remove();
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
    const box = screen.getByTestId('visit-price-factor');
    expect(box.textContent).toMatch(/پوشش تامین اجتماعی/);
    expect(amount).toBe(p.price - p.baseCover);
  });

  it('factor: a doctor paid in the office still reaches the factor in the real flow — the new invoice says nothing is paid here', async () => {
    const slug = Array.from({ length: 200 }, (_, i) => `dr-office-${i}`).find(s => sampleVisitPrice(s)!.places[0] === 'office')!;
    let amount: number | null = -1;
    const Probe = () => {
      amount = useFactorPreviewAmount(slug);
      return null;
    };
    render(<Probe />);
    render(<FactorPricePreview slug={slug} />);
    await act(async () => {});
    expect(amount).toBe(0);
    const box = screen.getByTestId('visit-price-factor');
    expect(box.textContent).toMatch(/پرداخت در مطب \(اینجا پرداختی ندارید\)/);
    expect(box.textContent).not.toMatch(/تسویه کامل|شرایط لغو/);
  });

  it('profile box: the payment place in a full sentence and, with an insurance, what it does to the price', async () => {
    const slug = Array.from({ length: 200 }, (_, i) => `dr-pr-${i}`).find(
      s => sampleVisitPrice(s)!.places[0] === 'online' && sampleVisitPrice(s)!.base.includes('tamin'),
    )!;
    let out: { lines: string[] } | null = null;
    const Probe = () => {
      out = usePresenceBoxPreview(slug);
      return null;
    };
    render(<Probe />);
    await act(async () => {});
    expect(out!.lines[0]).toMatch(/پرداخت: <strong>آنلاین، هنگام گرفتن نوبت<\/strong>/);
    expect(out!.lines[1]).toMatch(/^شرایط لغو: <strong>بازگشت وجه تا [۰-۹]+ ساعت قبل از نوبت<\/strong>$/);
    expect(out!.lines.join(' ')).not.toMatch(/تامین/);
    render(<SearchInsuranceChip />);
    await act(async () => {});
    fireEvent.click(screen.getByTestId('search-insurance-chip'));
    await act(async () => {});
    fireEvent.click(screen.getByText('تامین اجتماعی'));
    await act(async () => {});
    // the insurance sentence moved into the price's «i»: no body line
    expect(out!.lines.join(' ')).not.toMatch(/پوشش می‌دهد|قرارداد ندارد/);
  });

  it('the «i» also sits on the profile price and on the patient card price', async () => {
    const slug = Array.from({ length: 200 }, (_, i) => `dr-tip-${i}`).find(s => sampleVisitPrice(s)!.base.includes('tamin'))!;
    let out: { hint?: React.ReactNode } | null = null;
    const Probe = () => {
      out = usePresenceBoxPreview(slug);
      return null;
    };
    render(<Probe />);
    render(<PatientInsuranceLine slug={slug} userId="u-tip" nationalCode="0012345678" isHolder selected />);
    await act(async () => {});
    // the holder may already carry an insurance from the search page
    fireEvent.click(screen.getByText(/^(ثبت بیمه|تغییر بیمه)$/));
    fireEvent.click(screen.getByRole('button', { name: 'تامین اجتماعی' }));
    fireEvent.click(screen.getByText('تأیید'));
    await act(async () => {});
    // patient card price
    expect(screen.getAllByLabelText('توضیح مبلغ ویزیت').length).toBeGreaterThanOrEqual(1);
    // profile price (the holder's insurance prices the profile too)
    const prof = render(<div>{out!.hint}</div>);
    fireEvent.click(within(prof.container).getByLabelText('توضیح مبلغ ویزیت'));
    expect(within(prof.container).getByRole('tooltip').textContent).toMatch(/پوشش می‌دهد/);
    // the profile box already has its payment line: the «i» there does not repeat it
    expect(within(prof.container).getByRole('tooltip').textContent).not.toMatch(/می‌پردازید/);
  });

  it('?vpp_place=online|office forces the sample payment place for this tab; ?vpp_place=0 drops it', () => {
    const slug = Array.from({ length: 200 }, (_, i) => `dr-pl-${i}`).find(s => sampleVisitPrice(s)!.places[0] === 'office')!;
    setUrl('?visit_price_preview=1&vpp_place=online');
    expect(sampleVisitPrice(slug)!.places[0]).toBe('online');
    setUrl('');
    expect(sampleVisitPrice(slug)!.places[0]).toBe('online');
    setUrl('?vpp_place=0');
    expect(sampleVisitPrice(slug)!.places[0]).toBe('office');
    setUrl('');
  });

  it('factor wrapper: the pay button is disabled while the preview invoice shows', () => {
    const src = fs.readFileSync(path.join(__dirname, '../booking/views/factor/wrapper.tsx'), 'utf8');
    expect(src).toMatch(/disabled=\{disabled \|\| previewAmount !== null/);
  });

  it('receipt and «نوبت‌های من»: one quiet line says whether anything is left to pay in the office', async () => {
    setUrl('?visit_price_preview=1');
    const slugs = Array.from({ length: 200 }, (_, i) => `dr-rc-${i}`);
    const office = slugs.find(s => sampleVisitPrice(s)!.places[0] === 'office')!;
    const online = slugs.find(s => sampleVisitPrice(s)!.places[0] === 'online')!;
    const on = render(<VisitPaidNote slug={online} />);
    const full = render(<VisitPaidNote slug={online} full />);
    const off = render(<VisitPaidNote slug={office} full />);
    await act(async () => {});
    const note = (r: ReturnType<typeof render>) => within(r.container).getByTestId('visit-paid-note').textContent;
    // the toman sign is an icon (aria-label «تومان»), so the text has the digits only
    expect(note(on)).toMatch(/^✓ [۰-۹٬]+ پرداخت شد؛ در مطب پرداختی ندارید$/);
    expect(note(full)).toMatch(/شرایط لغو: بازگشت وجه تا [۰-۹]+ ساعت قبل از نوبت$/);
    expect(note(off)).toBe(`پرداخت در مطب، روز ویزیت: ${fa(sampleVisitPrice(office)!.price)}`);
  });

  it('receipt and «نوبت‌های من»: nothing for a visitor who did not opt in', async () => {
    setUrl('?visit_price_preview=0');
    const r = render(<VisitPaidNote slug="dr-rc-1" full />);
    await act(async () => {});
    expect(r.container.innerHTML).toBe('');
    setUrl('');
  });

  it('receipt and turn card render the note only for an in-person, live booking', () => {
    const receipt = fs.readFileSync(path.join(__dirname, '../receipt/views/bookInfo/bookInfo.tsx'), 'utf8');
    expect(receipt).toMatch(/!isConsultReceipt && !turnData\?\.is_online_visit && !turnData\?\.is_deleted && \(\s*<VisitPaidNote/);
    const turn = fs.readFileSync(path.join(__dirname, '../myTurn/components/turn/turn.tsx'), 'utf8');
    expect(turn).toMatch(/centerType !== CenterType\.consult && !isDelete && status === BookStatus\.notVisited && <VisitPaidNote/);
  });

  it("factor: today's generic refund and «paid online» lines never sit under the doctor's own cancellation terms", async () => {
    const slug = Array.from({ length: 120 }, (_, i) => `dr-${i}`).find(s => sampleVisitPrice(s)!.places[0] === 'online')!;
    render(
      <FactorPricePreview
        slug={slug}
        rules={[
          'تنها در صورت لغو نوبت تا <b> 5 ساعت</b> قبل از زمان ویزیت، امکان استرداد وجه شما ممکن می باشد.',
          'این مبلغ هزینه ویزیت شما است که به‌صورت آنلاین پرداخت می‌شود.',
          'درصورتی‌که خدمات اضافی در مطب ارائه شود، ممکن است هزینه‌های دیگری نیز توسط پزشک تعیین و دریافت شود.',
        ]}
      />,
    );
    await act(async () => {});
    const notes = screen.getByTestId('visit-price-notes').textContent ?? '';
    expect(notes).not.toMatch(/5 ساعت|استرداد|به‌صورت آنلاین پرداخت/);
    expect(notes).toMatch(/خدمات اضافی/);
  });

  it('factor wrapper: in the preview a deleted book still shows the sample invoice (payment stays disabled)', () => {
    const src = fs.readFileSync(path.join(__dirname, '../booking/views/factor/wrapper.tsx'), 'utf8');
    expect(src).toMatch(/const previewOverDeleted = isBookDeleted && previewAmount !== null;/);
    expect(src).toMatch(/\(isBookDeleted && !previewOverDeleted\)/);
  });

  it('booking flow: in the preview an online-paid sample goes on to the factor; office-paid and opted-out visitors keep the receipt', () => {
    const slugs = Array.from({ length: 200 }, (_, i) => `dr-flow-${i}`);
    const online = slugs.find(s => sampleVisitPrice(s)!.places[0] === 'online')!;
    const office = slugs.find(s => sampleVisitPrice(s)!.places[0] === 'office')!;
    setUrl('?visit_price_preview=1');
    expect(previewPaysOnline(online)).toBe(true);
    expect(previewPaysOnline(office)).toBe(false);
    setUrl('?visit_price_preview=0');
    expect(previewPaysOnline(online)).toBe(false);
    setUrl('');
    const flow = fs.readFileSync(path.join(__dirname, '../booking/views/index.tsx'), 'utf8');
    expect(flow).toMatch(
      /if \(center\.server_id === 1 && center\.id !== CENTERS\.CONSULT && previewPaysOnline\(slug\)\) \{\s*return router\.replace\(`\/factor\/\$\{center\.id\}\/\$\{data\.book_info\.id\}`\);\s*\}\s*router\.replace\(`\/receipt\//,
    );
    const wrapper = fs.readFileSync(path.join(__dirname, '../booking/views/factor/wrapper.tsx'), 'utf8');
    expect(wrapper).toMatch(/previewAmount !== null && !isBookDeleted && bookId && \(/);
  });
});
