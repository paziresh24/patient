import React from 'react';
import { render } from '@testing-library/react';
import { DESKTOP_LAYOUT_QUERY, DoctorCardV2 } from './doctorCardV2';

jest.mock('next/dynamic', () => ({
  __esModule: true,
  default: (_loader: unknown, opts?: { loading?: () => unknown }) => opts?.loading ?? (() => null),
}));

/** Desktop design «و» (stack on desktop, owner 2026-11-22): the phone profile, an address line, then 44px buttons. */

const ONLINE = {
  title: 'ویزیت آنلاین',
  outline: false,
  top_title: '<span>اولین نوبت: <b>کمتر از سه ساعت دیگر</b></span>',
  url: 'https://www.paziresh24.com/factor/v2/dr-a/s1/',
};
const OFFICE = { title: 'نوبت‌دهی', outline: true, top_title: '<span>اولین نوبت: <b>امروز ۱۶:۰۰</b></span>', url: '/booking/dr-a/' };

const base = {
  slug: 'dr-a',
  title: 'ایوب صالحی',
  subTitle: 'فلوشیپ قلب, متخصص قلب و عروق',
  url: { destination: '/dr/dr-a/', title: 'دکتر ایوب صالحی' },
  avatarSrc: 'https://pic.example/1',
  avatarVerifiedTick: true,
  rateCount: 537,
  satisfactionPercent: 95,
  badges: [{ title: 'خوش برخورد' }],
  keywordTags: { user_priority_1: ['آنژیوگرافی'] },
  address: 'تهران، بلوار مرزداران، از غرب به شرق',
  price: 'ویزیت آنلاین: ۶۱۸٬۰۰۰ تومان',
  presence: { resolved: true, presence: { slug: 'dr-a', online: false, last_seen: 'حدود ۴ ساعت پیش آنلاین بوده' } },
};

const setWidth = (desktop: boolean) => {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (q: string) => ({
      matches: q === DESKTOP_LAYOUT_QUERY ? desktop : false,
      media: q,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
    }),
  });
};

const draw = (extra: Record<string, unknown>, desktop = true) => {
  setWidth(desktop);
  return render(<DoctorCardV2 {...(base as any)} variant="stack" {...(extra as any)} />);
};
const row = (c: HTMLElement) => c.querySelector('.mt-3\\.5.grid') as HTMLElement;
const buttons = (c: HTMLElement) => Array.from(row(c).querySelectorAll(':scope > a, :scope > div > a')) as HTMLElement[];

describe('desktop design «و» (buttons)', () => {
  afterEach(() => {
    delete (window as any).matchMedia;
  });

  it('both services: two equal columns, online solid blue, in-person white with a border', () => {
    const { container } = draw({ kind: 'both', actionButtons: [ONLINE, OFFICE], firstTurn: true });
    expect(row(container).className).toContain('grid-cols-2');
    expect(row(container).className).toContain('gap-2.5');
    const [online, inPerson] = buttons(container);
    expect(online.className).toContain('bg-[#2563EB]');
    expect(online.className).toContain('h-11');
    expect(online.className).toContain('px-3.5');
    expect(online.textContent).toContain('ویزیت آنلاین');
    expect(online.textContent).toMatch(/اولین نوبت: .*ساعت دیگر/);
    expect(online.textContent).toContain('۶۱۸٬۰۰۰');
    expect(online.querySelector('.toman-sign')).not.toBeNull();
    // no text/phone channels in the button
    expect(online.textContent).not.toContain('متنی');
    expect(inPerson.className).toContain('bg-white');
    expect(inPerson.className).toContain('border-[#E2E8F0]');
    expect(inPerson.className).toContain('h-11');
    expect(inPerson.textContent).toContain('نوبت حضوری');
    expect(inPerson.textContent).toContain('امروز ۱۶:۰۰');
  });

  it('online only: one full-width button, no address line', () => {
    const { container } = draw({ kind: 'online_only', actionButtons: [ONLINE] });
    expect(row(container).className).toContain('grid-cols-1');
    expect(buttons(container)).toHaveLength(1);
    expect(buttons(container)[0].className).toContain('bg-[#2563EB]');
    expect(container.querySelector('[data-card-address-line]')).toBeNull();
  });

  it('in-person only: one full-width white button and the address line', () => {
    const { container } = draw({ kind: 'clinic', actionButtons: [OFFICE], price: undefined });
    expect(row(container).className).toContain('grid-cols-1');
    expect(buttons(container)).toHaveLength(1);
    expect(buttons(container)[0].textContent).toContain('نوبت حضوری');
    const line = container.querySelector('[data-card-address-line]') as HTMLElement;
    expect(line.getAttribute('title')).toBe('تهران، بلوار مرزداران، از غرب به شرق');
    expect(line.className).toContain('text-[12px]');
    expect(line.className).toContain('text-[#62748e]');
    expect(line.querySelector('.truncate')).not.toBeNull();
  });

  it('hospital: the line shows the hospital name search sends', () => {
    const { container } = draw({ kind: 'hospital', actionButtons: [OFFICE], address: 'بیمارستان میلاد', price: undefined });
    expect(container.querySelector('[data-card-address-line]')!.textContent).toBe('بیمارستان میلاد');
  });

  it('address line sits under the tags, after rating and tags in the profile', () => {
    const { container } = draw({ kind: 'both', actionButtons: [ONLINE, OFFICE] });
    const text = container.textContent!;
    expect(text.indexOf('آنژیوگرافی')).toBeLessThan(text.indexOf('بلوار مرزداران'));
    expect(text.indexOf('(۵۳۷ نظر)')).toBeLessThan(text.indexOf('آنژیوگرافی'));
    expect(container.querySelector('[data-card-address-line] svg')).not.toBeNull();
  });

  it('noSlot (live card, in-person without a slot): full-width info box, no in-person button, no address line', () => {
    const noSlotOffice = { title: 'نوبت‌دهی', outline: true, top_title: '', url: '/dr/dr-a/' };
    const { container } = draw({ kind: 'clinic', actionButtons: [noSlotOffice], live: true, price: undefined });
    expect(row(container).className).toContain('grid-cols-1');
    expect(container.querySelector('[data-testid="card-info-box"]')).not.toBeNull();
    expect(container.querySelector('[data-card-address-line]')).toBeNull();
    // online + in-person without a slot: only the online button, full width
    const both = draw({ kind: 'both', actionButtons: [ONLINE, noSlotOffice], live: true });
    expect(both.container.querySelector('[data-card-address-line]')).toBeNull();
    const rows = Array.from(both.container.querySelectorAll('.mt-3\\.5.grid-cols-1'));
    expect(rows).toHaveLength(1);
    expect(rows[0].textContent).toContain('ویزیت آنلاین');
  });

  it('loading: two h-11 placeholders side by side', () => {
    const { container } = draw({ kind: 'both', actionButtons: [ONLINE, OFFICE], boxesLoading: true });
    const ph = container.querySelectorAll('.grid-cols-2 > .h-11.animate-pulse');
    expect(ph).toHaveLength(2);
    expect(container.querySelector('[data-dcard-pending]')).not.toBeNull();
  });

  it('verified doctor: ring and tick are blue #4b92ff', () => {
    const { container } = draw({ kind: 'both', actionButtons: [ONLINE, OFFICE], ringTone: 'grey' });
    expect(container.querySelector('.border-\\[\\#4b92ff\\]')).not.toBeNull();
    expect(container.querySelector('.bg-\\[\\#4b92ff\\]')).not.toBeNull();
    expect(container.querySelector('.border-\\[\\#94a3b8\\]')).toBeNull();
  });

  it('name weight is 600 on desktop only', () => {
    const d = draw({ kind: 'both', actionButtons: [ONLINE, OFFICE] });
    expect(d.container.querySelector('h3')!.className).toContain("[font-variation-settings:'wght'_600]");
    d.unmount();
    const m = draw({ kind: 'both', actionButtons: [ONLINE, OFFICE] }, false);
    expect(m.container.querySelector('h3')!.className).toContain("'wght'_750");
    expect(m.container.querySelector('[data-card-address-line]')).toBeNull();
    expect(m.container.querySelector('[data-doctor-card-v2-desk]')).toBeNull();
  });

  it('links and the h3 are unchanged: same hrefs, one h3, no heading added, same profile link', () => {
    const extra = { kind: 'both', actionButtons: [ONLINE, OFFICE] };
    const phone = draw(extra, false);
    const phoneHrefs = Array.from(phone.container.querySelectorAll('a')).map(a => a.getAttribute('href')).sort();
    const phoneH3Text = phone.container.querySelector('h3')!.textContent;
    const phoneH3Href = phone.container.querySelector('h3')!.closest('a')!.getAttribute('href');
    expect(phone.container.querySelectorAll('h1,h2,h3,h4,h5,h6')).toHaveLength(1);
    phone.unmount();
    const desk = draw(extra, true);
    const deskHrefs = Array.from(desk.container.querySelectorAll('a')).map(a => a.getAttribute('href')).sort();
    expect(deskHrefs).toEqual(phoneHrefs);
    expect(desk.container.querySelectorAll('h1,h2,h3,h4,h5,h6')).toHaveLength(1);
    const h3 = desk.container.querySelector('h3')!;
    expect(h3.textContent).toBe(phoneH3Text);
    expect(h3.closest('a')!.getAttribute('href')).toBe(phoneH3Href);
    expect(deskHrefs).toContain('/booking/dr-a');
    expect(deskHrefs).toContain('https://www.paziresh24.com/factor/v2/dr-a/s1/');
  });

  it('the icon design is untouched on desktop (no desk attribute, no buttons)', () => {
    setWidth(true);
    const { container } = render(<DoctorCardV2 {...(base as any)} variant="icon" kind="both" actionButtons={[ONLINE, OFFICE]} />);
    expect(container.querySelector('[data-doctor-card-v2-desk]')).toBeNull();
    expect(container.textContent).not.toContain('نوبت حضوری');
    expect(container.querySelector('[data-card-address-line]')).toBeNull();
  });
});
