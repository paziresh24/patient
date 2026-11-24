import React from 'react';
/**
 * The visit-price preview must stay invisible to every visitor who did not opt in, on production too.
 */
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import {
  BookingTapMark,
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
  previewOpensFactor,
  SelectStepPayable,
  sampleVisitPrice,
  SearchInsuranceChip,
  setSelectedPatient,
  sortByInPersonPrice,
  useFactorPreviewAmount,
  usePresenceBoxPreview,
  VisitPaidNote,
  useReceiptPreviewRules,
  inquiredIns,
  BASE_LABEL,
} from './visitPricePreview';
import * as fs from 'fs';
import * as path from 'path';

const mockCenters = jest.fn();
const mockServices = jest.fn();
jest.mock('@/common/apis/services/doctor/getDoctorCenters', () => ({ getDoctorCenters: (...a: unknown[]) => mockCenters(...a) }));
jest.mock('@/common/apis/services/doctor/getDoctorCenterServices', () => ({
  getDoctorCenterServices: (...a: unknown[]) => mockServices(...a),
}));

const mockSaman = jest.fn();
jest.mock('@/common/apis/services/booking/samanDoctorAvailabilityStatus', () => ({
  samanDoctorAvailabilityStatus: (...a: unknown[]) => mockSaman(...a),
}));
const samanOf = (open: Record<string, boolean>) => ({
  in_person_availability: { booking_available: true, nearest_time_slot: null, nearest_available_time: null },
  online_visit_availability: { booking_available: true, nearest_time_slot: null, nearest_available_time: null },
  centers: Object.entries(open).map(([id, ok]) => ({
    id,
    availability_status: { booking_available: ok, nearest_time_slot: null, nearest_available_time: null },
  })),
});

const setUrl = (search: string) => window.history.replaceState({}, '', `/s/tehran/${search}`);

beforeEach(() => {
  window.localStorage.clear();
  document.cookie = 'visit_price_preview=; path=/; max-age=0';
  delete process.env.NEXT_PUBLIC_VISIT_PRICE_PREVIEW;
  setUrl('');
  mockSaman.mockReset();
  mockSaman.mockRejectedValue(new Error('saman down'));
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

  it('in-person box on search: without an insurance the «i» says how and when the fee is paid — no cancellation terms this early', () => {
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
    expect(tip(online)).toBe('مبلغ ویزیت را موقع گرفتن نوبت آنلاین می‌پردازید و در مطب پرداختی ندارید.');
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

  it('insurance line (by «ادامه»): the chosen person’s inquired insurance by name — no national code or price', async () => {
    const { container } = render(<PatientInsuranceLine slug="dr-1" userId="u-new" nationalCode="0012345678" />);
    await act(async () => {});
    const text = container.textContent ?? '';
    const inq = inquiredIns('u-new');
    // no «بیمه:» label before «بیمه سلامت» (owner 2026-11-18: the word twice) — a shield icon says what the line is
    expect(text).toMatch(new RegExp(`^${inq.base === 'none' ? 'بدون بیمه' : BASE_LABEL[inq.base]}`));
    expect(text).not.toMatch(/بیمه:|کد ملی|678|مبلغ|بیمه آزاد/);
    const line = container.querySelector('[data-testid="patient-insurance"]')!;
    expect(line.querySelector('svg[aria-hidden]')).not.toBeNull();
  });

  it('insurance line: each insurer is a quiet capsule, noticed but not loud (owner 2026-11-18)', async () => {
    const { container } = render(<PatientInsuranceLine slug="dr-1" userId="u-cap" nationalCode="0012345678" />);
    await act(async () => {});
    fireEvent.click(screen.getByRole('button', { name: /بیمه/ }));
    fireEvent.click(screen.getByText('تامین اجتماعی'));
    fireEvent.click(screen.getByText('بیمه دی'));
    fireEvent.click(screen.getByText('تأیید'));
    const tags = Array.from(container.querySelectorAll('[data-testid="patient-insurance"] [data-insurer]'));
    expect(tags).toHaveLength(2);
    tags.forEach(t => {
      expect(t.className).toMatch(/\brounded-full\b/);
      expect(t.className).toMatch(/\bbg-/);
      expect(t.className).not.toMatch(/\bbg-primary\b|\bfont-bold\b/);
    });
    // no «+» between capsules, no label word
    expect(container.textContent).not.toMatch(/ \+ |بیمه:/);
  });

  it('patient step: the automatic inquiry already filled most people (sample), the patient choice wins', () => {
    const people = Array.from({ length: 200 }, (_, i) => inquiredIns(`p-${i}`));
    expect(people.filter(p => p.base !== 'none').length / people.length).toBeGreaterThan(0.8);
    expect(inquiredIns('same')).toEqual(inquiredIns('same'));
  });
  it('insurance line: each insurer says whether the doctor takes it (in words, no ✓/✕), one text button to change, no price', async () => {
    const slug = Array.from({ length: 120 }, (_, i) => `dr-${i}`).find(s => !sampleVisitPrice(s)!.supp.includes('day'))!;
    // a doctor takes the base insurers (owner 2026-11-08)
    expect(sampleVisitPrice(slug)!.base).toEqual(expect.arrayContaining(['tamin', 'salamat']));
    const { container } = render(<PatientInsuranceLine slug={slug} userId="u-sel" nationalCode="0012345678" />);
    await act(async () => {});
    fireEvent.click(screen.getByRole('button', { name: 'تغییر بیمه' }));
    fireEvent.click(screen.getByText('تامین اجتماعی'));
    fireEvent.click(screen.getByText('بیمه دی'));
    fireEvent.click(screen.getByText('تأیید'));
    const text = container.textContent ?? '';
    const tags = Array.from(container.querySelectorAll('[data-testid="patient-insurance"] [data-insurer]'));
    expect(tags.map(t => t.hasAttribute('data-accepted'))).toEqual([true, false]);
    expect(tags[0].textContent).toBe('تامین اجتماعی');
    expect(tags[1].textContent).toMatch(/^بیمه دی/);
    expect(tags[1].textContent).toMatch(/طرف قرارداد نیست$/);
    expect(text).not.toMatch(/✓|✕/);
    const change = screen.getByRole('button', { name: 'تغییر بیمه' });
    expect(change.querySelector('svg')).toBeNull();
    expect(text).not.toMatch(/وضعیت پوشش|مبلغ قابل پرداخت|کد ملی/);
    fireEvent.click(change);
    expect(screen.getByText('بیمهٔ تکمیلی')).toBeTruthy();
  });

  it('insurance picker: the whole supplementary catalog with logos and a search box; the merged base insurer is one tile', async () => {
    render(<PatientInsuranceLine slug="dr-pick" userId="u-pick" />);
    await act(async () => {});
    fireEvent.click(screen.getByRole('button', { name: 'تغییر بیمه' }));
    const picker = screen.getByTestId('insurance-picker');
    const options = within(picker).getAllByRole('option');
    // «ندارم» + 43 insurers
    expect(options).toHaveLength(44);
    expect(within(picker).queryByText('خدمات درمانی')).toBeNull();
    expect(within(picker).getByText('بیمه سلامت')).toBeTruthy();
    const logo = within(picker).getByText('بیمه پارسیان').parentElement!.querySelector('img')!;
    expect(logo.getAttribute('src')).toBe('https://bimehnama.s3.ir-thr-at1.arvanstorage.ir/insurances%2Fparsian-insurance.svg');
    fireEvent.change(within(picker).getByLabelText('جست‌وجوی بیمهٔ تکمیلی'), { target: { value: 'ملت' } });
    expect(
      within(picker)
        .getAllByRole('option')
        .map(o => o.textContent),
    ).toEqual(['بیمه بانک ملت', 'بیمه ملت']);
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

  it('factor: one amount; everything else behind one «جزئیات» — breakdown, cancellation (doctor-cancels first), small print', async () => {
    const slug = Array.from({ length: 120 }, (_, i) => `dr-${i}`).find(s => sampleVisitPrice(s)!.places[0] === 'online')!;
    const p = sampleVisitPrice(slug)!;
    window.localStorage.setItem('visit_price_preview_ins', '{}');
    render(<FactorPricePreview slug={slug} rules={['<b>همراه داشتن مدارک قبلی الزامی است</b>']} />);
    await act(async () => {});
    const box = screen.getByTestId('visit-price-factor');
    expect(box.textContent).toMatch(/^مبلغ قابل پرداخت/);
    expect(box.textContent).toContain(fa(p.price));
    expect(box.textContent).not.toMatch(/لغو کنید|مبلغ نمونه|غیرفعال|مدارک/);
    expect(screen.queryByTestId('visit-price-notes')).toBeNull();
    fireEvent.click(screen.getByTestId('visit-price-more'));
    const notes = screen.getByTestId('visit-price-notes');
    expect(notes.textContent).toMatch(/ویزیت آزاد/);
    const cancel = within(screen.getByTestId('visit-price-cancel'))
      .getAllByRole('listitem')
      .map(li => li.textContent);
    expect(cancel[0]).toBe('• بازگشت کل وجه در صورت لغو نوبت توسط پزشک یا عدم حضور وی.');
    expect(cancel[1]).toMatch(/^• بازگشت کل وجه پرداختی در صورت لغو نوبت توسط شما تا [۰-۹]+ ساعت قبل از زمان نوبت\.$/);
    expect(cancel).toHaveLength(2);
    expect(notes.textContent).not.toMatch(/اگر نوبت را لغو کنید/);
    expect(screen.getByTestId('visit-price-more').textContent).toMatch(/^جزئیات/);
    expect(notes.textContent).toMatch(/خدمات اضافه ارائه شده در مطب، هزینهٔ جداگانه دارد\./);
    expect(notes.textContent).toMatch(/همراه داشتن مدارک قبلی الزامی است/);
  });

  it("factor: with an insurance, the details show its share and the patient's own share", async () => {
    const slug = Array.from({ length: 120 }, (_, i) => `dr-${i}`).find(s => sampleVisitPrice(s)!.places[0] === 'online')!;
    render(<PatientInsuranceLine slug={slug} userId="k" nationalCode="0012345678" />);
    await act(async () => {});
    fireEvent.click(screen.getByRole('button', { name: 'تغییر بیمه' }));
    fireEvent.click(screen.getByText('تامین اجتماعی'));
    fireEvent.click(screen.getByText('تأیید'));
    setSelectedPatient('k', slug);
    render(<FactorPricePreview slug={slug} />);
    await act(async () => {});
    fireEvent.click(screen.getByTestId('visit-price-more'));
    const notes = screen.getByTestId('visit-price-notes');
    expect(notes.textContent).toMatch(/سهم تامین اجتماعی/);
    expect(notes.textContent).toMatch(/سهم شما/);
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

  it('redesigned filters: no insurance chip unless the visit-price preview is on (it changes nothing else)', async () => {
    setUrl('');
    window.localStorage.removeItem('visit_price_preview');
    document.cookie = 'visit_price_preview=; path=/; max-age=0';
    const off = render(<SearchInsuranceChip modern />);
    await act(async () => {});
    expect(screen.queryByTestId('search-insurance-chip')).toBeNull();
    off.unmount();
    window.localStorage.setItem('visit_price_preview', 'on');
    render(<SearchInsuranceChip modern />);
    await act(async () => {});
    expect(screen.getByTestId('search-insurance-chip').getAttribute('role')).toBe('button');
  });

  it('search page: no insurance row under the filters any more', () => {
    const src = fs.readFileSync(path.join(__dirname, '../../pages/s/[[...params]].tsx'), 'utf8');
    expect(src).not.toMatch(/SearchInsuranceBar/);
    for (const f of ['../search/components/filters/rowFilter/index.tsx', '../search/components/filters/mobileToolbar/index.tsx'])
      expect(fs.readFileSync(path.join(__dirname, f), 'utf8')).toMatch(/<SearchInsuranceChip(\s+modern=\{newFilterSheet\}[^>]*?)? \/>|<SearchInsuranceChip\s+modern=\{newFilterSheet\}[\s\S]*?\/>/);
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

  it("factor: the patient's accepted insurance lowers the amount to pay", async () => {
    const slug = Array.from({ length: 200 }, (_, i) => `dr-cover-${i}`).find(s => sampleVisitPrice(s)!.places[0] === 'online')!;
    const p = sampleVisitPrice(slug)!;
    const { container } = render(<PatientInsuranceLine slug={slug} userId="u-cover" />);
    await act(async () => {});
    fireEvent.click(screen.getByRole('button', { name: 'تغییر بیمه' }));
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
    // Tamin picked; the supplementary insurer is still the one the inquiry found
    const want = personShare(p, { base: 'tamin', supp: inquiredIns('u-cover').supp }).share;
    expect(want).toBeLessThan(p.price);
    expect(screen.getByTestId('visit-price-factor').textContent).toContain(fa(want));
    expect(amount).toBe(want);
  });

  it('factor, paid in the office: the amount is paid there; no payment methods, the button only books', async () => {
    const slug = Array.from({ length: 200 }, (_, i) => `dr-office-${i}`).find(s => sampleVisitPrice(s)!.places[0] === 'office')!;
    let amount: number | null = -1;
    const Probe = () => {
      amount = useFactorPreviewAmount(slug);
      return null;
    };
    render(<Probe />);
    render(<FactorPricePreview slug={slug} />);
    await act(async () => {});
    expect(amount).toBe(sampleVisitPrice(slug)!.price);
    const box = screen.getByTestId('visit-price-factor');
    expect(box.textContent).toMatch(/^پرداخت در مطب، روز ویزیت/);
    fireEvent.click(screen.getByTestId('visit-price-more'));
    expect(screen.getByTestId('visit-price-notes').textContent).toMatch(/اینجا پرداختی ندارید/);
    expect(screen.queryByTestId('visit-price-cancel')).toBeNull();
    const factor = fs.readFileSync(path.join(__dirname, '../booking/views/factor/factor.tsx'), 'utf8');
    expect(factor).toMatch(/\{!previewOffice && \(\s*<PaymentMethods/);
    const wrapper = fs.readFileSync(path.join(__dirname, '../booking/views/factor/wrapper.tsx'), 'utf8');
    expect(wrapper).toMatch(/previewOffice\s*\?\s*'ثبت نوبت'/);
    expect(wrapper).toMatch(/if \(previewOffice\) return void \(window\.location\.href = `\/receipt\//);
  });

  it('profile box: no payment or cancellation line (both come on the factor)', async () => {
    const slug = 'dr-pr-1';
    let out: { lines: string[] } | null = null;
    const Probe = () => {
      out = usePresenceBoxPreview(slug);
      return null;
    };
    render(<Probe />);
    await act(async () => {});
    expect(out!.lines).toEqual([]);
    const presence = fs.readFileSync(path.join(__dirname, '../profile/views/services/presence.tsx'), 'utf8');
    expect(presence).toMatch(/`میانگین زمان انتظار مراجعین قبلی: <strong/);
    expect(presence).not.toMatch(/طبق نظر مراجعین قبلی/);
  });

  it('the «i» sits on the profile price and on the amount next to «ادامه»', async () => {
    const slug = Array.from({ length: 200 }, (_, i) => `dr-tip-${i}`).find(s => sampleVisitPrice(s)!.places[0] === 'online')!;
    let out: { hint?: React.ReactNode } | null = null;
    const Probe = () => {
      out = usePresenceBoxPreview(slug);
      return null;
    };
    render(<Probe />);
    render(<PatientInsuranceLine slug={slug} userId="u-tip" nationalCode="0012345678" isHolder />);
    await act(async () => {});
    fireEvent.click(screen.getByRole('button', { name: 'تغییر بیمه' }));
    fireEvent.click(screen.getByRole('button', { name: 'تامین اجتماعی' }));
    fireEvent.click(screen.getByText('تأیید'));
    setSelectedPatient('u-tip', slug, true);
    const bar = render(<SelectStepPayable slug={slug} />);
    await act(async () => {});
    expect(within(bar.container).getByTestId('select-step-payable').textContent).toMatch(/^مبلغ قابل پرداخت/);
    expect(within(bar.container).getByLabelText('توضیح مبلغ ویزیت')).toBeTruthy();
    const prof = render(<div>{out!.hint}</div>);
    fireEvent.click(within(prof.container).getByLabelText('توضیح مبلغ ویزیت'));
    expect(within(prof.container).getByRole('tooltip').textContent).toMatch(/پوشش می‌دهد/);
    expect(within(prof.container).getByRole('tooltip').textContent).not.toMatch(/می‌پردازید/);
  });

  it('select step: the amount waits until someone is chosen, for this doctor', async () => {
    setSelectedPatient(undefined, 'dr-other');
    const r = render(<SelectStepPayable slug="dr-bar" />);
    await act(async () => {});
    expect(r.container.innerHTML).toBe('');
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

  it('factor wrapper: the pay button is disabled while the online preview invoice shows', () => {
    const src = fs.readFileSync(path.join(__dirname, '../booking/views/factor/wrapper.tsx'), 'utf8');
    // sample invoice: never payable; only the prepaid test doctor's real booking (visitFeeV2) pays, through Katibe
    expect(src).toMatch(/visitFeeV2\.active\s*\?\s*!visitFeeV2\.ready\s*:\s*disabled \|\| \(previewAmount !== null && !previewOffice\)/);
    expect(src).toMatch(/if \(visitFeeV2\.active\) return visitFeeV2\.pay\(selectedPaymentMethod\);/);
  });

  it('receipt and «نوبت‌های من»: one quiet line; the receipt adds the full-refund deadline as a date and a way to report a second payment', async () => {
    setUrl('?visit_price_preview=1');
    const slugs = Array.from({ length: 200 }, (_, i) => `dr-rc-${i}`);
    const office = slugs.find(s => sampleVisitPrice(s)!.places[0] === 'office')!;
    const online = slugs.find(s => sampleVisitPrice(s)!.places[0] === 'online')!;
    const on = render(<VisitPaidNote slug={online} />);
    const full = render(<VisitPaidNote slug={online} full bookTime={1794147300} bookId="fb02fd9f-db58" />);
    const off = render(<VisitPaidNote slug={office} full />);
    await act(async () => {});
    const note = (r: ReturnType<typeof render>) => within(r.container).getByTestId('visit-paid-note').textContent;
    // the toman sign is an icon (aria-label «تومان»), so the text has the digits only
    expect(note(on)).toMatch(/^✓ [۰-۹٬]+ آنلاین پرداخت شد؛ در مطب چیزی برای ویزیت پرداخت نمی‌کنید\.$/);
    expect(within(full.container).getByTestId('visit-paid-deadline').textContent).toMatch(
      /^تا [۰-۹]+ آبان، ساعت [۰-۹]{2}:[۰-۹]{2} لغو کنید، کل پولتان برمی‌گردد\.$/,
    );
    expect(note(off)).toBe(`پرداخت در مطب، روز ویزیت: ${fa(sampleVisitPrice(office)!.price)}`);
  });

  it('receipt: «در مطب پرداخت جداگانه‌ای…» sends an urgent support conversation with the visit details, as support.paziresh24.com does', async () => {
    setUrl('?visit_price_preview=1');
    const online = Array.from({ length: 200 }, (_, i) => `dr-tk-${i}`).find(s => sampleVisitPrice(s)!.places[0] === 'online')!;
    const fetchMock = jest.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve({ status: 'CREATED', data: { id: 4711 } }) });
    (global as any).fetch = fetchMock;
    const r = render(
      <VisitPaidNote
        slug={online}
        full
        bookTime={1794147300}
        bookId="fb02fd9f-db58"
        refCode="1406131116"
        doctorName="دکتر دکتر نمونه"
        visitTime="۱۴۰۵/۰۸/۱۷ ۱۷:۴۵"
      />,
    );
    await act(async () => {});
    fireEvent.click(within(r.container).getByText('در مطب پرداخت جداگانه‌ای برای حق ویزیت داشتید؟'));
    await act(async () => {
      fireEvent.click(screen.getByText('ارسال فوری به پشتیبانی'));
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://support-back.paziresh24.com/api/external/tickets');
    expect(init.method).toBe('POST');
    expect(init.credentials).toBe('include');
    const fd = init.body as FormData;
    expect(fd.get('title')).toBe('فوری: پرداخت دوبارهٔ ویزیت در مطب (دکتر نمونه)');
    expect(String(fd.get('content'))).toMatch(/کد پیگیری: 1406131116/);
    expect(String(fd.get('content'))).toMatch(/شناسهٔ نوبت: fb02fd9f-db58/);
    expect(String(fd.get('content'))).toMatch(/مبلغ پرداخت‌شدهٔ آنلاین: [۰-۹٬]+ تومان/);
    expect(fd.get('to_department')).toBe('3');
    expect(fd.get('custom_fields')).toBe(JSON.stringify([{ id: 12, value: '1406131116' }]));
    const done = within(r.container).getByTestId('visit-paid-reported');
    expect(done.querySelector('a')!.getAttribute('href')).toBe('/_/support/chats/4711/');
  });

  it('receipt: a failed support call keeps the sheet open with the reason', async () => {
    setUrl('?visit_price_preview=1');
    const online = Array.from({ length: 200 }, (_, i) => `dr-tk-${i}`).find(s => sampleVisitPrice(s)!.places[0] === 'online')!;
    (global as any).fetch = jest.fn().mockResolvedValue({ ok: false, json: () => Promise.resolve({ message: 'ابتدا وارد شوید' }) });
    const r = render(<VisitPaidNote slug={online} full />);
    await act(async () => {});
    fireEvent.click(within(r.container).getByText('در مطب پرداخت جداگانه‌ای برای حق ویزیت داشتید؟'));
    await act(async () => {
      fireEvent.click(screen.getByText('ارسال فوری به پشتیبانی'));
    });
    expect(screen.getByRole('alert').textContent).toBe('ابتدا وارد شوید');
    expect(within(r.container).queryByTestId('visit-paid-reported')).toBeNull();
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

  it("factor: today's generic refund, «paid online» and extra-services lines are replaced by the plain ones", async () => {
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
    fireEvent.click(screen.getByTestId('visit-price-more'));
    const notes = screen.getByTestId('visit-price-notes').textContent ?? '';
    expect(notes).not.toMatch(/5 ساعت|استرداد|به‌صورت آنلاین پرداخت|درصورتی‌که/);
    expect(notes).toMatch(/هزینهٔ جداگانه دارد/);
  });

  it('factor wrapper: in the preview a deleted book still shows the sample invoice (payment stays disabled)', () => {
    const src = fs.readFileSync(path.join(__dirname, '../booking/views/factor/wrapper.tsx'), 'utf8');
    expect(src).toMatch(/const previewOverDeleted = isBookDeleted && previewAmount !== null;/);
    expect(src).toMatch(/\(isBookDeleted && !previewOverDeleted\)/);
  });

  it('booking flow: in the preview every in-person sample goes on to its factor; opted-out visitors keep the receipt', () => {
    const slugs = Array.from({ length: 200 }, (_, i) => `dr-flow-${i}`);
    const online = slugs.find(s => sampleVisitPrice(s)!.places[0] === 'online')!;
    const office = slugs.find(s => sampleVisitPrice(s)!.places[0] === 'office')!;
    setUrl('?visit_price_preview=1');
    expect(previewOpensFactor(online)).toBe(true);
    expect(previewOpensFactor(office)).toBe(true);
    setUrl('?visit_price_preview=0');
    expect(previewOpensFactor(online)).toBe(false);
    setUrl('');
    const flow = fs.readFileSync(path.join(__dirname, '../booking/views/index.tsx'), 'utf8');
    expect(flow).toMatch(
      /if \(center\.server_id === 1 && center\.id !== CENTERS\.CONSULT && previewOpensFactor\(slug\)\) \{\s*return router\.replace\(`\/factor\/\$\{center\.id\}\/\$\{data\.book_info\.id\}`\);\s*\}\s*router\.replace\(`\/receipt\//,
    );
  });

  it('search card: one in-person centre (online-visit centre ignored) goes straight to its booking step, with its only service', async () => {
    mockCenters.mockResolvedValue([
      { id: '5532', name: 'ویزیت آنلاین' },
      { id: 'c1', name: 'مطب', user_center_id: 'uc1' },
    ]);
    mockServices.mockResolvedValue([
      { id: 'c1|1', service: { id: 's1', title: 'ویزیت' }, can_booking: true, can_request: false },
      { id: 'c1|2', service: { id: 's2', title: 'قدیمی' }, can_booking: false, can_request: false },
    ]);
    const push = jest.spyOn(require('next/router').default, 'push').mockImplementation(() => Promise.resolve(true));
    const fn = cardActionPrice(undefined, 'دکتر-نمونه', true)!;
    const r = render(
      <div className="vpp-box">
        {fn({ title: 'نوبت‌دهی', url: '/dr/دکتر-نمونه/' })}
        <a href="/dr/دکتر-نمونه/">نوبت‌دهی</a>
      </div>,
    );
    await act(async () => {});
    await act(async () => {
      fireEvent.click(within(r.container).getByRole('link'));
    });
    await act(async () => {});
    expect(push).toHaveBeenCalledWith(`/booking/${encodeURIComponent('دکتر-نمونه')}?centerId=c1&serviceId=s1`);
    push.mockRestore();
  });

  it('search card: several in-person centres open «انتخاب مرکز درمانی» first, like the profile', async () => {
    mockCenters.mockResolvedValue([
      { id: 'c1', name: 'مطب یک', address: 'خیابان الف' },
      { id: 'c2', name: 'بیمارستان دو' },
      { id: 'c3', name: 'غیرفعال', active_booking: false },
    ]);
    mockServices.mockResolvedValue([]);
    const push = jest.spyOn(require('next/router').default, 'push').mockImplementation(() => Promise.resolve(true));
    const fn = cardActionPrice(undefined, 'دکتر-چندمرکزی', true)!;
    const r = render(
      <div className="vpp-box">
        {fn({ title: 'نوبت‌دهی', url: '/dr/x/' })}
        <a href="/dr/x/">نوبت‌دهی</a>
      </div>,
    );
    await act(async () => {});
    await act(async () => {
      fireEvent.click(within(r.container).getByRole('link'));
    });
    const sheet = screen.getByTestId('vpp-centers');
    expect(within(sheet).getAllByRole('button').map(b => b.querySelector('span')!.textContent)).toEqual(['مطب یک', 'بیمارستان دو']);
    expect(push).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(within(sheet).getByText('بیمارستان دو'));
    });
    expect(push).toHaveBeenCalledWith(`/booking/${encodeURIComponent('دکتر-چندمرکزی')}?centerId=c2`);
    push.mockRestore();
  });

  describe('search card: only centres Saman calls open (owner 2026-11-19)', () => {
    // our rollout card (doctorCardV2 `live`) asks Saman; Mr. Ghane's price preview does not (owner 2026-11-19)
    const tapCard = async (slug: string) => {
      const r = render(
        <div className="vpp-box">
          <BookingTapMark slug={slug} openOnly />
          <a href="/dr/x/">نوبت‌دهی</a>
        </div>,
      );
      await act(async () => {});
      await act(async () => {
        fireEvent.click(within(r.container).getByRole('link'));
      });
      await act(async () => {});
      return r;
    };

    it('price preview (Mr. Ghane, not our card) ⇒ never asks Saman, the old list stays', async () => {
      mockCenters.mockResolvedValue([
        { id: 'a', name: 'مطب' },
        { id: 'b', name: 'بیمارستان بسته' },
      ]);
      mockSaman.mockReset();
      mockSaman.mockResolvedValue(samanOf({ a: true, b: false }));
      const push = jest.spyOn(require('next/router').default, 'push').mockImplementation(() => Promise.resolve(true));
      const fn = cardActionPrice(undefined, 'dr-preview-path', true)!;
      const r = render(
        <div className="vpp-box">
          {fn({ title: 'نوبت‌دهی', url: '/dr/x/' })}
          <a href="/dr/x/">نوبت‌دهی</a>
        </div>,
      );
      await act(async () => {});
      await act(async () => {
        fireEvent.click(within(r.container).getByRole('link'));
      });
      await act(async () => {});
      expect(mockSaman).not.toHaveBeenCalled();
      expect(within(screen.getByTestId('vpp-centers')).getAllByRole('button')).toHaveLength(2);
      push.mockRestore();
    });

    it('Ghane: 543 open, همدست closed, online centre ignored ⇒ straight to 543', async () => {
      mockCenters.mockResolvedValue([
        { id: 'c543', name: 'اتاق ۵۴۳', user_center_id: 'u543' },
        { id: '5532', name: 'ویزیت آنلاین' },
        { id: 'chamdast', name: 'همدست', user_center_id: 'uh' },
      ]);
      mockSaman.mockResolvedValue(samanOf({ c543: true, '5532': true, chamdast: false }));
      mockServices.mockResolvedValue([]);
      const push = jest.spyOn(require('next/router').default, 'push').mockImplementation(() => Promise.resolve(true));
      await tapCard('ebrahimghane');
      expect(screen.queryByTestId('vpp-centers')).toBeNull();
      expect(push).toHaveBeenCalledWith('/booking/ebrahimghane?centerId=c543');
      push.mockRestore();
    });

    it('two open + one closed ⇒ the sheet lists only the two open', async () => {
      mockCenters.mockResolvedValue([
        { id: 'a', name: 'مطب' },
        { id: 'b', name: 'بیمارستان بسته' },
        { id: 'c', name: 'درمانگاه' },
      ]);
      mockSaman.mockResolvedValue(samanOf({ a: true, b: false, c: true }));
      const push = jest.spyOn(require('next/router').default, 'push').mockImplementation(() => Promise.resolve(true));
      await tapCard('dr-two-open');
      const sheet = screen.getByTestId('vpp-centers');
      expect(within(sheet).getAllByRole('button').map(b => b.querySelector('span')!.textContent)).toEqual(['مطب', 'درمانگاه']);
      expect(push).not.toHaveBeenCalled();
      push.mockRestore();
    });

    it('all closed (or unknown to Saman) ⇒ the booking page decides', async () => {
      mockCenters.mockResolvedValue([
        { id: 'a', name: 'مطب' },
        { id: 'b', name: 'بیمارستان' },
      ]);
      mockSaman.mockResolvedValue(samanOf({ a: false }));
      const push = jest.spyOn(require('next/router').default, 'push').mockImplementation(() => Promise.resolve(true));
      await tapCard('dr-all-closed');
      expect(screen.queryByTestId('vpp-centers')).toBeNull();
      expect(push).toHaveBeenCalledWith('/booking/dr-all-closed');
      push.mockRestore();
    });

    it('Saman fails ⇒ exactly the old list (drprofile only)', async () => {
      mockCenters.mockResolvedValue([
        { id: 'a', name: 'مطب' },
        { id: 'b', name: 'بیمارستان' },
      ]);
      mockSaman.mockRejectedValue(new Error('down'));
      const push = jest.spyOn(require('next/router').default, 'push').mockImplementation(() => Promise.resolve(true));
      await tapCard('dr-saman-down');
      const sheet = screen.getByTestId('vpp-centers');
      expect(within(sheet).getAllByRole('button')).toHaveLength(2);
      push.mockRestore();
    });

    it('Saman never answers ⇒ after 3s exactly the old list', async () => {
      jest.useFakeTimers();
      try {
        mockCenters.mockResolvedValue([
          { id: 'a', name: 'مطب' },
          { id: 'b', name: 'بیمارستان' },
        ]);
        mockSaman.mockImplementation(() => new Promise(() => {}));
        const push = jest.spyOn(require('next/router').default, 'push').mockImplementation(() => Promise.resolve(true));
        await tapCard('dr-saman-slow');
        expect(screen.queryByTestId('vpp-centers')).toBeNull();
        await act(async () => {
          jest.advanceTimersByTime(3000);
        });
        await act(async () => {});
        const sheet = screen.getByTestId('vpp-centers');
        expect(within(sheet).getAllByRole('button')).toHaveLength(2);
        push.mockRestore();
      } finally {
        jest.useRealTimers();
      }
    });

    it('Saman answers without a centres array ⇒ exactly the old list', async () => {
      mockCenters.mockResolvedValue([
        { id: 'a', name: 'مطب' },
        { id: 'b', name: 'بیمارستان' },
      ]);
      mockSaman.mockResolvedValue({ in_person_availability: { booking_available: true } });
      const push = jest.spyOn(require('next/router').default, 'push').mockImplementation(() => Promise.resolve(true));
      await tapCard('dr-saman-partial');
      const sheet = screen.getByTestId('vpp-centers');
      expect(within(sheet).getAllByRole('button')).toHaveLength(2);
      push.mockRestore();
    });

    it('numeric drprofile ids match Saman string ids', async () => {
      mockCenters.mockResolvedValue([
        { id: 101, name: 'مطب' },
        { id: 202, name: 'بیمارستان بسته' },
        { id: 303, name: 'درمانگاه' },
      ]);
      mockSaman.mockResolvedValue(samanOf({ '101': true, '202': false, '303': true }));
      const push = jest.spyOn(require('next/router').default, 'push').mockImplementation(() => Promise.resolve(true));
      await tapCard('dr-numeric-ids');
      const sheet = screen.getByTestId('vpp-centers');
      expect(within(sheet).getAllByRole('button').map(b => b.querySelector('span')!.textContent)).toEqual(['مطب', 'درمانگاه']);
      push.mockRestore();
    });

    it('Saman open but drprofile booking off ⇒ still excluded', async () => {
      mockCenters.mockResolvedValue([
        { id: 'a', name: 'مطب', user_center_id: 'ua' },
        { id: 'b', name: 'بیمارستان', active_booking: false },
      ]);
      mockSaman.mockResolvedValue(samanOf({ a: true, b: true }));
      mockServices.mockResolvedValue([]);
      const push = jest.spyOn(require('next/router').default, 'push').mockImplementation(() => Promise.resolve(true));
      await tapCard('dr-off-in-profile');
      expect(screen.queryByTestId('vpp-centers')).toBeNull();
      expect(push).toHaveBeenCalledWith('/booking/dr-off-in-profile?centerId=a');
      push.mockRestore();
    });
  });

  it('receipt «قوانین»: the factor refund lines lead the list for an online-paid sample; office-paid gets only the extra-services line', async () => {
    setUrl('?visit_price_preview=1');
    const slugs = Array.from({ length: 200 }, (_, i) => `dr-rr-${i}`);
    const online = slugs.find(s => sampleVisitPrice(s)!.places[0] === 'online')!;
    const office = slugs.find(s => sampleVisitPrice(s)!.places[0] === 'office')!;
    let a: string[] | undefined, b: string[] | undefined, c: string[] | undefined;
    const Probe = () => {
      a = useReceiptPreviewRules(online, ['قانون مطب']);
      b = useReceiptPreviewRules(office, ['قانون مطب']);
      c = useReceiptPreviewRules(undefined, ['قانون مطب']);
      return null;
    };
    render(<Probe />);
    await act(async () => {});
    expect(a![0]).toBe('بازگشت کل وجه در صورت لغو نوبت توسط پزشک یا عدم حضور وی.');
    expect(a![1]).toMatch(/^بازگشت کل وجه پرداختی در صورت لغو نوبت توسط شما تا [۰-۹]+ ساعت قبل از زمان نوبت\.$/);
    expect(a!.slice(2)).toEqual(['خدمات اضافه ارائه شده در مطب، هزینهٔ جداگانه دارد.', 'قانون مطب']);
    expect(b).toEqual(['خدمات اضافه ارائه شده در مطب، هزینهٔ جداگانه دارد.', 'قانون مطب']);
    expect(c).toEqual(['قانون مطب']);
  });
});

describe('rolled-out office (visitFeeV2, Luthuli rollout key): the same screens with the real price', () => {
  const { setVisitFeeV2Price } = require('@/modules/visitFeeV2/visitFeeV2');
  const { __resetRealPrice, setRealService, registerVisitFeeV2Doctor } = require('@/modules/visitFeeV2/realPrice');
  const { sampleVisitPrice: realOrSample, personShare: share } = require('./visitPricePreview');
  const slug = 'دکتر-آیدا-اردانی-0';
  const UC = '3c7bfc72-a09a-4882-af1e-594e7961ae10';
  const flush = () => new Promise(r => setTimeout(r, 0));
  beforeEach(() => {
    sessionStorage.clear();
    __resetRealPrice();
    global.fetch = jest.fn((url: any) =>
      Promise.resolve({
        ok: true,
        json: () =>
          Promise.resolve(
            String(url).includes('/price-list')
              ? {
                  centers: [
                    {
                      user_center_id: UC,
                      rollout: true,
                      services: [
                        { service_id: 'visit', list_price: { amount: 100010 }, category: 'in_person_visit', payment_method: 'online', pricing_rules: [] },
                        {
                          service_id: 'office',
                          list_price: { amount: 5000000 },
                          category: 'treatment',
                          payment_method: 'at_clinic',
                          pricing_rules: [{ status: 'active', conditions: [{ attribute: 'primary_coverage', operator: 'eq', value: { payer: 'tamin' } }] }],
                        },
                      ],
                    },
                  ],
                }
              : { centers: [{ user_center_id: UC, services: [{ service_id: 'office', patient_responsibility: { amount: 3500000 } }] }] },
          ),
      }),
    ) as any;
    registerVisitFeeV2Doctor(slug, '330782db-15c6-11eb-9a32-005056b09c11', 1);
  });
  it('a doctor no page registered: no request at all', () => {
    (global.fetch as jest.Mock).mockClear();
    realOrSample('دکتر-ثبت-نشده');
    expect(global.fetch).not.toHaveBeenCalled();
  });
  it('no sample price for it: nothing until Luthuli’s price list answers (no preview flag needed)', () => {
    expect(localStorage.getItem('visit_price_preview')).toBeNull();
    __resetRealPrice();
    registerVisitFeeV2Doctor(slug, '330782db-15c6-11eb-9a32-005056b09c11', 1);
    expect(realOrSample(slug)).toBeNull();
  });
  it('the price list: the doctor’s cheapest in-person visit, online-paid, refund hours from the quote', async () => {
    realOrSample(slug);
    await flush();
    expect(realOrSample(`/dr/${encodeURIComponent(slug)}/`)).toMatchObject({ price: 10001, places: ['online'], cancel: { hours: 5 } });
    setVisitFeeV2Price(slug, { price_toman: 10001, cancel_hours: 3 });
    expect(realOrSample(slug).cancel.self).toBe('بازگشت کل وجه پرداختی در صورت لغو نوبت توسط شما تا ۳ ساعت قبل از زمان نوبت.');
  });
  it('the chosen service: paid in the office, its insurers, and the share Luthuli estimates for this patient', async () => {
    window.history.pushState({}, '', '/booking/x/');
    setRealService(slug, 'office', UC);
    realOrSample(slug);
    await flush();
    const p = realOrSample(slug);
    expect(p).toMatchObject({ price: 500000, places: ['office'], base: ['tamin'] });
    expect(share(p, { base: 'tamin', supp: 'none' }).share).toBe(500000); // estimate still on its way: the list price
    await flush();
    expect(share(p, { base: 'tamin', supp: 'none' })).toEqual({ share: 350000, used: ['تامین اجتماعی'] });
  });
  it('other doctors keep their sample', () => {
    expect(realOrSample('دکتر-نمونه')).not.toBeNull();
  });
  describe('patient step: the chosen person’s insurance sits by the amount, never guessed while the inquiry runs (owner 2026-11-18)', () => {
    const withInquiry = (answer: 'never' | 'fail' | Record<string, unknown>) => {
      const base = (global.fetch as jest.Mock).getMockImplementation()!;
      (global.fetch as jest.Mock).mockImplementation((url: any, init: any) => {
        if (!String(url).includes('/insurance-inquiries')) return base(url, init);
        if (answer === 'never') return new Promise(() => {});
        if (answer === 'fail') return Promise.reject(new Error('down'));
        return Promise.resolve({ ok: true, json: () => Promise.resolve(answer) });
      });
    };
    const bookOffice = async (person: string) => {
      window.history.pushState({}, '', '/booking/x/');
      setRealService(slug, 'office', UC); // tamin only, 500,000 toman
      realOrSample(slug);
      await flush();
      setSelectedPatient(person, slug);
    };
    it('inquiry still running: a waiting line instead of «بیمه آزاد», and no amount that would change a moment later', async () => {
      withInquiry('never');
      await bookOffice('u-wait');
      render(
        <>
          <PatientInsuranceLine slug={slug} userId="u-wait" nationalCode="0099887766" />
          <SelectStepPayable slug={slug} nationalCode="0099887766" />
        </>,
      );
      await act(async () => {});
      await act(flush);
      expect(screen.getByTestId('patient-insurance').textContent).toMatch(/در حال استعلام بیمه/);
      expect(document.body.textContent).not.toMatch(/بیمه آزاد/);
      expect(screen.getByTestId('select-step-payable').textContent).not.toMatch(/[۰-۹]/);
    });
    it('inquiry failed: the patient is asked to enter it — never told «بیمه آزاد»; the amount is the list price', async () => {
      withInquiry('fail');
      await bookOffice('u-fail');
      render(
        <>
          <PatientInsuranceLine slug={slug} userId="u-fail" nationalCode="0099887755" />
          <SelectStepPayable slug={slug} nationalCode="0099887755" />
        </>,
      );
      await act(async () => {});
      await act(flush);
      await act(flush);
      const line = screen.getByTestId('patient-insurance');
      expect(line.textContent).not.toMatch(/بیمه آزاد/);
      expect(within(line).getByRole('button', { name: 'ثبت بیمه' })).toBeTruthy();
      expect(screen.getByTestId('select-step-payable').textContent).toMatch(/۵۰۰٬۰۰۰/);
    });
    it('inquiry that never answers: after 8 s it is «not entered», not an endless wait (review of !950)', async () => {
      withInquiry('never');
      await bookOffice('u-hang');
      jest.useFakeTimers();
      try {
        render(<PatientInsuranceLine slug={slug} userId="u-hang" nationalCode="0099887733" />);
        await act(async () => {});
        expect(screen.getByTestId('patient-insurance').textContent).toMatch(/در حال استعلام بیمه/);
        await act(async () => {
          jest.advanceTimersByTime(8000);
        });
        await act(async () => {});
        await act(async () => {});
        expect(within(screen.getByTestId('patient-insurance')).getByRole('button', { name: 'ثبت بیمه' })).toBeTruthy();
      } finally {
        jest.useRealTimers();
      }
    });
    it('inquiry answered: the insurer by name, whether the doctor takes it, and one text button to change it (no pencil, no ✕)', async () => {
      withInquiry({ Insurance: 'تامین اجتماعی', insurername: 'یافت نشد' });
      await bookOffice('u-ok');
      render(<PatientInsuranceLine slug={slug} userId="u-ok" nationalCode="0099887744" />);
      await act(async () => {});
      await act(flush);
      await act(flush);
      const line = screen.getByTestId('patient-insurance');
      expect(line.textContent).toMatch(/تامین اجتماعی/);
      expect(line.textContent).not.toMatch(/✕|بیمه آزاد/);
      const buttons = within(line).getAllByRole('button');
      expect(buttons).toHaveLength(1);
      expect(buttons[0].textContent).toBe('تغییر بیمه');
      expect(buttons[0].querySelector('svg')).toBeNull();
    });
  });
  describe('patient step: a chosen service that accepts no insurance at all', () => {
    const inquiryCalls = () => (global.fetch as jest.Mock).mock.calls.filter(([u]) => String(u).includes('/insurance-inquiries'));
    const bookAt = async (serviceId: string) => {
      window.history.pushState({}, '', '/booking/x/');
      setRealService(slug, serviceId, UC);
      realOrSample(slug);
      await flush();
    };
    it('no insurance line, chips, pencil or «بیمه آزاد», and no insurance inquiry — selected or not', async () => {
      await bookAt('visit'); // pricing_rules: [] ⇒ base [] and supp []
      expect(realOrSample(slug)).toMatchObject({ base: [], supp: [], real: { serviceId: 'visit' } });
      const { container } = render(
        <>
          <PatientInsuranceLine slug={slug} userId="u-none-sel" nationalCode="0012345678" />
          <PatientInsuranceLine slug={slug} userId="u-none-other" nationalCode="0087654321" />
        </>,
      );
      await act(async () => {});
      await act(flush);
      expect(container.querySelector('[data-testid="patient-insurance"]')).toBeNull();
      expect(screen.queryByRole('button', { name: 'تغییر بیمه' })).toBeNull();
      expect(container.textContent).not.toMatch(/بیمه آزاد|ثبت بیمه|ندارد/);
      expect(inquiryCalls()).toHaveLength(0);
      // the amount next to «ادامه» stays the list price
      const { SelectStepPayable } = require('./visitPricePreview');
      setSelectedPatient('u-none-sel', slug);
      render(<SelectStepPayable slug={slug} />);
      await act(async () => {});
      expect(screen.getByTestId('select-step-payable').textContent).toMatch(/۱۰٬۰۰۱/);
    });
    it('switching to it after an insurance was entered: the line goes, and the amount by «ادامه» says nothing about insurance', async () => {
      const { SelectStepPayable } = require('./visitPricePreview');
      await bookAt('office'); // tamin
      render(<PatientInsuranceLine slug={slug} userId="u-switch" />);
      await act(async () => {});
      // no national code ⇒ no inquiry ⇒ «ثبت بیمه», never a guessed «بیمه آزاد»
      fireEvent.click(screen.getByRole('button', { name: 'ثبت بیمه' }));
      fireEvent.click(screen.getByText('تامین اجتماعی'));
      fireEvent.click(screen.getByText('تأیید'));
      await act(async () => {
        setSelectedPatient('u-switch', slug);
        setRealService(slug, 'visit', UC);
      });
      await act(flush);
      expect(screen.queryByTestId('patient-insurance')).toBeNull();
      render(<SelectStepPayable slug={slug} />);
      await act(async () => {});
      const payable = screen.getByTestId('select-step-payable');
      expect(payable.textContent).toMatch(/۱۰٬۰۰۱/);
      expect(within(payable).queryByLabelText('توضیح مبلغ ویزیت')).toBeNull();
    });
    it('a service with an insurer keeps the line and inquires the selected person', async () => {
      await bookAt('office'); // tamin only
      const { container } = render(<PatientInsuranceLine slug={slug} userId="u-ins-sel" nationalCode="0011223344" />);
      await act(async () => {});
      expect(container.querySelector('[data-testid="patient-insurance"]')).not.toBeNull();
      expect(screen.getByRole('button', { name: 'تغییر بیمه' })).toBeTruthy();
      expect(inquiryCalls()).toHaveLength(1);
    });
    it('only «any supplementary» accepted: still an insurance service, the line stays', async () => {
      const base = (global.fetch as jest.Mock).getMockImplementation()!;
      (global.fetch as jest.Mock).mockImplementation((url: any, init: any) =>
        String(url).includes('/price-list')
          ? Promise.resolve({
              ok: true,
              json: () =>
                Promise.resolve({
                  centers: [
                    {
                      user_center_id: UC,
                      rollout: true,
                      services: [
                        {
                          service_id: 'anysupp',
                          list_price: { amount: 200000 },
                          category: 'in_person_visit',
                          payment_method: 'online',
                          pricing_rules: [{ status: 'active', conditions: [{ attribute: 'secondary_coverage', operator: 'exists', value: true }] }],
                        },
                      ],
                    },
                  ],
                }),
            })
          : base(url, init),
      );
      __resetRealPrice();
      registerVisitFeeV2Doctor(slug, '330782db-15c6-11eb-9a32-005056b09c11', 1);
      await bookAt('anysupp');
      const { container } = render(<PatientInsuranceLine slug={slug} userId="u-any-sel" nationalCode="0055667788" />);
      await act(async () => {});
      expect(container.querySelector('[data-testid="patient-insurance"]')).not.toBeNull();
      expect(inquiryCalls()).toHaveLength(1);
    });
    it('price list not known yet (preview on): no line yet — nothing that would flip once the price arrives (owner 2026-11-18)', async () => {
      localStorage.setItem('visit_price_preview', 'on');
      (global.fetch as jest.Mock).mockImplementation(() => new Promise(() => {})); // Luthuli never answers
      __resetRealPrice();
      registerVisitFeeV2Doctor(slug, '330782db-15c6-11eb-9a32-005056b09c11', 1);
      window.history.pushState({}, '', '/booking/x/');
      setRealService(slug, 'visit', UC);
      const { container } = render(<PatientInsuranceLine slug={slug} userId="u-unknown" nationalCode="0012345678" />);
      await act(async () => {});
      expect(container.querySelector('[data-testid="patient-insurance"]')).toBeNull();
    });
  });
  describe('«ثبت نوبت»: Luthuli’s quote prices with the insurance on the selected person’s card (owner 2026-11-17)', () => {
    const { insToCoverage } = require('@/modules/visitFeeV2/realPrice');
    const vpp = require('./visitPricePreview');
    const quoteIns = (id: unknown) => (typeof vpp.bookingInsurance === 'function' ? vpp.bookingInsurance(slug, id) : 'no shared helper');
    const estimateCalls = () => (global.fetch as jest.Mock).mock.calls.map(([u]) => String(u)).filter(u => u.includes('/price-estimates'));
    const withInquiry = (insurance: string) => {
      const base = (global.fetch as jest.Mock).getMockImplementation()!;
      (global.fetch as jest.Mock).mockImplementation((url: any, init: any) =>
        String(url).includes('/insurance-inquiries') ? Promise.resolve({ ok: true, json: () => Promise.resolve({ Insurance: insurance }) }) : base(url, init),
      );
    };
    const bookAt = async (serviceId: string) => {
      window.history.pushState({}, '', '/booking/x/');
      setRealService(slug, serviceId, UC);
      realOrSample(slug);
      await flush();
    };
    const pick = (label: string) => {
      fireEvent.click(screen.getByRole('button', { name: 'تغییر بیمه' }));
      const picker = within(screen.getByTestId('insurance-picker'));
      fireEvent.click(picker.getByText(label));
      fireEvent.click(screen.getByText('تأیید'));
    };

    it('a family member whose national code is edited (same person id) is inquired again: the quote follows the new code', async () => {
      const base = (global.fetch as jest.Mock).getMockImplementation()!;
      (global.fetch as jest.Mock).mockImplementation((url: any, init: any) => {
        if (!String(url).includes('/insurance-inquiries')) return base(url, init);
        const nc = JSON.parse(String(init?.body)).national_code;
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ Insurance: nc === '0011112222' ? 'تامین اجتماعی' : 'مسلح' }) });
      });
      await bookAt('office');
      const { rerender } = render(<PatientInsuranceLine slug={slug} userId="u-nc-edit" nationalCode="0011112222" />);
      await act(async () => {});
      await act(flush);
      expect(quoteIns('u-nc-edit')).toEqual({ base: 'tamin', supp: 'none' });
      rerender(<PatientInsuranceLine slug={slug} userId="u-nc-edit" nationalCode="0033334444" />);
      await act(async () => {});
      await act(flush);
      expect(quoteIns('u-nc-edit')).toEqual({ base: 'mosalah', supp: 'none' });
    });

    it('the patient corrected the inquired insurance with the pencil: the quote carries the correction, not the inquiry', async () => {
      withInquiry('تامین اجتماعی');
      await bookAt('office');
      render(<PatientInsuranceLine slug={slug} userId="u-q-fix" nationalCode="0011112222" />);
      await act(async () => {});
      await act(flush);
      expect(quoteIns('u-q-fix')).toEqual({ base: 'tamin', supp: 'none' }); // the inquiry, until the patient says otherwise
      pick(BASE_LABEL.salamat);
      expect(quoteIns('u-q-fix')).toEqual({ base: 'salamat', supp: 'none' });
      expect(insToCoverage(quoteIns('u-q-fix'))).toEqual({ primary_coverage: { payer: 'salamat' } });
    });

    it('the amount next to «ادامه» and the quote come from the same insurance (inquiry found nothing, the patient picked one)', async () => {
      withInquiry('');
      await bookAt('office'); // tamin: list 500,000, estimate 350,000
      render(<PatientInsuranceLine slug={slug} userId="u-q-same" nationalCode="0033334444" />);
      await act(async () => {});
      await act(flush);
      pick(BASE_LABEL.tamin);
      await act(async () => setSelectedPatient('u-q-same', slug));
      render(<SelectStepPayable slug={slug} />);
      await act(async () => {});
      await act(flush);
      expect(screen.getByTestId('select-step-payable').textContent).toMatch(/۳۵۰٬۰۰۰/);
      expect(estimateCalls().some(u => u.includes('patient.primary_coverage.payer=tamin'))).toBe(true);
      expect(insToCoverage(quoteIns('u-q-same'))).toEqual({ primary_coverage: { payer: 'tamin' } });
    });

    it('a service that accepts no insurance: the quote carries no coverage, like the amount shown', async () => {
      withInquiry('تامین اجتماعی');
      await bookAt('office');
      render(<PatientInsuranceLine slug={slug} userId="u-q-none" nationalCode="0055556666" />);
      await act(async () => {});
      await act(flush);
      await act(async () => setRealService(slug, 'visit', UC)); // pricing_rules: [] ⇒ no insurance
      await act(flush);
      expect(quoteIns('u-q-none')).toBeUndefined();
      expect(insToCoverage(quoteIns('u-q-none'))).toEqual({});
    });

    it('the account holder: their own insurance (also the search choice) is copied to their card and carried by the quote', async () => {
      await bookAt('office');
      render(<PatientInsuranceLine slug={slug} userId="u-q-holder-a" isHolder />);
      await act(async () => {});
      pick(BASE_LABEL.tamin); // the holder's pick is also their search-page insurance
      // the same holder seen under another card id (e.g. the list reloaded): selecting copies it, the quote reads it
      await act(async () => setSelectedPatient('u-q-holder-b', slug, true));
      expect(quoteIns('u-q-holder-b')).toMatchObject({ base: 'tamin' });
      expect(quoteIns('u-q-holder-b')).toEqual(quoteIns('u-q-holder-a'));
      // a family member selected after the holder keeps their own (empty) card: no coverage from the holder
      expect(insToCoverage(quoteIns('u-q-holder-family'))).toEqual({});
    });

    it('the account holder with only a search-page insurance: the quote carries the insurance the line shows (review of !950)', async () => {
      await bookAt('office');
      render(<PatientInsuranceLine slug={slug} userId="u-q-self-a" isHolder />);
      await act(async () => {});
      pick(BASE_LABEL.tamin); // also the holder's search-page insurance
      // the holder under another card id, never passed through setSelectedPatient (auto-select ran before the price was known)
      render(<PatientInsuranceLine slug={slug} userId="u-q-self-b" nationalCode="0011220099" isHolder />);
      await act(async () => {});
      await act(flush);
      expect(screen.getAllByTestId('patient-insurance')[1].textContent).toMatch(/تامین اجتماعی/);
      expect(quoteIns('u-q-self-b')).toMatchObject({ base: 'tamin' });
    });

    it('nothing on the card and the price list no longer real: no made-up (sample) insurance is sent', () => {
      const id = ['u-s1', 'u-s2', 'u-s3', 'u-s4', 'u-s5', 'u-s6'].find(i => inquiredIns(i).base !== 'none')!;
      expect(typeof vpp.bookingInsurance).toBe('function');
      expect(insToCoverage(vpp.bookingInsurance('دکتر-نمونه', id))).toEqual({});
    });

    it('the booking page builds the quote from that helper, for the selected person (sub-user id), never the inquiry alone', () => {
      const src = fs.readFileSync(path.join(__dirname, '../booking/views/index.tsx'), 'utf8');
      expect(src).toMatch(/coverage:\s*insToCoverage\(bookingInsurance\(slug,\s*user\?\.id\)\)/);
      expect(src).not.toMatch(/verifiedIns/);
      const vppSrc = fs.readFileSync(path.join(__dirname, 'visitPricePreview.tsx'), 'utf8');
      const payable = vppSrc.slice(vppSrc.indexOf('export function SelectStepPayable'), vppSrc.indexOf('/* ---------- floating switch'));
      expect(payable).toMatch(/bookingIns/);
    });
  });
  it('factor in today’s look: the visit fee, the amount paid and the refund rule first (owner 2026-11-16)', async () => {
    const { useFactorPreviewBreakdown } = require('./visitPricePreview');
    const { rememberVisitFeeV2Book } = require('@/modules/visitFeeV2/realPrice');
    rememberVisitFeeV2Book('bk', { slug, owner_server: '330782db-15c6-11eb-9a32-005056b09c11_1', user_center_id: UC, service_id: 'visit' });
    window.history.pushState({}, '', '/factor/c/bk/');
    realOrSample(slug);
    await flush();
    setVisitFeeV2Price(slug, { price_toman: 10001, cancel_hours: 3 });
    let got: any;
    const Probe = () => {
      got = useFactorPreviewBreakdown(slug, ['<b>تنها در صورت لغو نوبت تا ۵ ساعت…</b>', 'لطفاً ۱۰ دقیقه زودتر حاضر شوید']);
      return null;
    };
    render(<Probe />);
    await act(async () => {});
    expect(got).toMatchObject({ priceToman: 10001, shareToman: 10001, vatToman: 0, used: [] });
    // the refund rule of this booking first; today’s generic deposit/refund lines are replaced, the doctor’s own rule stays
    // the same lines, in the same order, as the latest preview's «جزئیات»
    expect(got.lines.slice(0, 3)).toEqual([
      'بازگشت کل وجه در صورت لغو نوبت توسط پزشک یا عدم حضور وی.',
      'بازگشت کل وجه پرداختی در صورت لغو نوبت توسط شما تا ۳ ساعت قبل از زمان نوبت.',
      'خدمات اضافه ارائه شده در مطب، هزینهٔ جداگانه دارد.',
    ]);
    expect(got.lines).toContain('لطفاً ۱۰ دقیقه زودتر حاضر شوید');
    expect(got.lines.join(' ')).not.toMatch(/لغو نوبت تا ۵ ساعت/);
  });
  it('factor: Katibe’s tax is its own row and the insurer’s cut stays price − share (no tax folded into the insurer row)', async () => {
    const { useFactorPreviewBreakdown } = require('./visitPricePreview');
    const { rememberVisitFeeV2Book } = require('@/modules/visitFeeV2/realPrice');
    rememberVisitFeeV2Book('bk', { slug, owner_server: '330782db-15c6-11eb-9a32-005056b09c11_1', user_center_id: UC, service_id: 'visit' });
    window.history.pushState({}, '', '/factor/c/bk/');
    realOrSample(slug);
    await flush();
    // Katibe total 5,100 toman = 5,000 patient share + 100 tax; list price 10,001
    setVisitFeeV2Price(slug, { price_toman: 5100, vat_toman: 100, cancel_hours: 3 });
    let got: any;
    const Probe = () => {
      got = useFactorPreviewBreakdown(slug, []);
      return null;
    };
    render(<Probe />);
    await act(async () => {});
    expect(got).toMatchObject({ priceToman: 10001, shareToman: 5000, vatToman: 100 });
    expect(got.shareToman + got.vatToman).toBe(5100);
  });
  it('factor in today’s look: the factor file renders today’s invoice card and rules box for this doctor', () => {
    const src = require('fs').readFileSync(require('path').join(__dirname, '../booking/views/factor/factor.tsx'), 'utf8');
    expect(src).toMatch(/visitPricePreview && !v2Invoice && <FactorPricePreview/);
    expect(src).toMatch(/priceText="حق ویزیت"/);
    // the refund lines are the card's small print (folded on mobile), not a yellow box; the wallet row as today
    expect(src).toMatch(/notes=\{v2Invoice\.lines\}/);
    expect(src).toMatch(/walletAmount=\{balance\?\.data\?\.data\?\.balance\}/);
    expect(src).not.toMatch(/v2Invoice\.lines\.map/);
  });
});
