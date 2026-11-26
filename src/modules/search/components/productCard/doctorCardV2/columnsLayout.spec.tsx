import React from 'react';
import { fireEvent, render } from '@testing-library/react';
import { DESKTOP_LAYOUT_QUERY, DoctorCardV2, deskAddress, deskAddressTitle } from './doctorCardV2';

jest.mock('next/dynamic', () => ({
  __esModule: true,
  default: (_loader: unknown, opts?: { loading?: () => unknown }) => opts?.loading ?? (() => null),
}));

/**
 * Desktop layout of «زیرِ هم» (stack), owner 2026-11-23 (replaces design «و»): profile on the right, a 1px line, the phone
 * card's own boxes in a 340px column on the left. Drawn by CSS: `desk:` classes (tailwind.config.js — a real desktop only,
 * inside a card marked `data-dcard-cols`), already in the server HTML. jsdom applies no CSS, so these tests read the classes:
 * a phone never matches `desk:`, and every class without the prefix is the phone card's own.
 */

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
  address: 'تهران، تهران، بلوار مرزداران، از غرب به شرق',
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
const column = (c: HTMLElement) => c.querySelector('[data-card-box-column]') as HTMLElement;
const boxes = (c: HTMLElement) => Array.from(column(c).querySelectorAll('a')) as HTMLElement[];
const ONLINE_BLUE = 'bg-[#E8F0FF]';
const tokens = (el: Element) => (el.getAttribute('class') ?? '').split(/\s+/).filter(Boolean);
/** the classes a real desktop adds (prefix stripped) */
const desk = (el: Element) => tokens(el).filter(t => t.startsWith('desk:')).map(t => t.slice(5));
/** the phone's own classes */
const phone = (el: Element) => tokens(el).filter(t => !t.startsWith('desk:'));

describe('desktop columns layout of «زیرِ هم»', () => {
  afterEach(() => {
    delete (window as any).matchMedia;
  });

  it('card frame: white, 16px padding, profile | 1px #eef2f6 line | 340px column centred — desktop classes only', () => {
    const { container } = draw({ kind: 'both', actionButtons: [ONLINE, OFFICE] });
    const root = container.querySelector('[data-doctor-card-v2]') as HTMLElement;
    expect(root.hasAttribute('data-dcard-cols')).toBe(true);
    expect(desk(root)).toEqual(expect.arrayContaining(['p-4', 'transition-none']));
    // the phone's own frame is untouched
    expect(phone(root)).toEqual(expect.arrayContaining(['p-3.5', 'transition-all', 'bg-white', 'border-[#e2e8f0e6]', 'rounded-lg']));
    const cols = container.querySelector('[data-card-columns]') as HTMLElement;
    expect(phone(cols)).toEqual(['contents']);
    expect(desk(cols)).toEqual(['flex', 'items-stretch', 'gap-4', 'min-w-0']);
    const [profile, line, right] = Array.from(cols.children) as HTMLElement[];
    expect(desk(profile)).toEqual(['flex-1', 'self-start']);
    expect(phone(line)).toEqual(expect.arrayContaining(['hidden', 'w-px', 'self-stretch', 'bg-[#eef2f6]']));
    expect(desk(line)).toEqual(['block']);
    expect(desk(right)).toEqual(['mt-0', 'w-[340px]', 'max-w-[48%]', 'shrink-0', 'self-center']);
    expect(right).toBe(column(container));
  });

  it('profile: 72px avatar, 14px gap, h2 16/24 bold one line, specialties #45556c one line', () => {
    const { container } = draw({ kind: 'both', actionButtons: [ONLINE, OFFICE] });
    const avatar = container.querySelector('a > div.rounded-full') as HTMLElement;
    expect(desk(avatar)).toEqual(expect.arrayContaining(['w-[72px]', 'h-[72px]']));
    expect(container.querySelector('[class~="desk:gap-[14px]"]')).not.toBeNull();
    const h2 = container.querySelector('h2')!;
    expect(desk(h2)).toEqual(['leading-6', 'mt-0', 'font-bold', "[font-variation-settings:'wght'_700]"]);
    expect(phone(h2)).toEqual(expect.arrayContaining(['md:text-[16px]', 'text-[#0f172b]', 'truncate', 'pl-14']));
    expect(h2.className).not.toMatch(/text-\[#(2563EB|1D4ED8)\]/i);
    // one line (a sideways row, as on the phone), every specialty in #45556c on desktop
    const row = h2.closest('a')!.nextElementSibling as HTMLElement;
    expect(row.textContent).toContain('فلوشیپ قلب');
    expect(row.textContent).toContain('متخصص قلب و عروق');
    // محمد ۲۰۲۵-۱۱-۲۵: the specialty texts are links now (`a`), same classes as before
    const second = Array.from(row.querySelectorAll('span, a')).find(e => e.textContent === 'متخصص قلب و عروق') as HTMLElement;
    expect(second.tagName).toBe('A');
    expect(desk(second)).toEqual(['text-[#45556c]']);
    expect(row.querySelector('[class~="md:text-[12.5px]"]') ?? row.matches('[class~="md:text-[12.5px]"]') ?? null).toBeTruthy();
  });

  it('rating: bold #1d293d number and #62748e count at 12px; tags mt-2', () => {
    const { container } = draw({ kind: 'both', actionButtons: [ONLINE, OFFICE] });
    const row = container.querySelector('[data-trait-row]') as HTMLElement;
    expect(desk(row)).toEqual(['mt-1']);
    expect(row.querySelector('svg.text-\\[\\#EAB308\\]')).not.toBeNull();
    const num = Array.from(row.querySelectorAll('span')).find(e => /^[۰-۹.٫]+$/.test(e.textContent?.trim() ?? '')) as HTMLElement;
    expect(desk(num)).toEqual(['text-[#1d293d]', 'font-bold', "[font-variation-settings:'wght'_700]"]);
    expect(phone(num)).toContain('md:text-[12px]');
    const count = Array.from(row.querySelectorAll('span')).find(e => e.textContent?.includes('نظر')) as HTMLElement;
    expect(phone(count)).toContain('text-[#62748e]');
    expect(desk(count)).toEqual(['text-[12px]']);
    // محمد ۲۰۲۵-۱۱-۲۵: the tags are links now (`a`), same classes as before
    const tag = Array.from(container.querySelectorAll('span, a')).find(e => e.textContent === 'آنژیوگرافی') as HTMLElement;
    expect(tag.tagName).toBe('A');
    expect(tag.className).toContain('bg-[#f1f5f9]');
    expect(tag.className).toContain('rounded-md');
    expect(desk(tag.closest('.mt-2\\.5') as HTMLElement)).toEqual(['mt-2']);
  });

  it('both services: the phone boxes (online light blue border-2, in-person white), price once, no address in the box', () => {
    const { container } = draw({ kind: 'both', actionButtons: [ONLINE, OFFICE], firstTurn: true });
    const [online, inPerson] = boxes(container);
    expect(boxes(container)).toHaveLength(2);
    expect(online.className).toContain(ONLINE_BLUE);
    expect(online.className).toContain('border-2');
    expect(online.className).toContain('border-[#7DB0FA]');
    expect(online.textContent).toContain('ویزیت آنلاین');
    expect(online.textContent).toMatch(/اولین نوبت: .*ساعت دیگر/);
    expect(online.textContent).toContain('متنی');
    expect(online.querySelector('.toman-sign')).not.toBeNull();
    expect(inPerson.className).not.toContain(ONLINE_BLUE);
    expect(inPerson.className).toContain('border-[#e2e8f0e6]');
    expect(inPerson.textContent).toContain('ویزیت حضوری');
    expect(inPerson.textContent).toContain('امروز ۱۶:۰۰');
    // the box's own short address is the phone's; on desktop it is hidden (the profile column has the line)
    const boxAddr = inPerson.querySelector('[data-address-more]')?.closest('.relative.min-w-0') ?? Array.from(inPerson.querySelectorAll('.relative.min-w-0')).find(e => e.textContent?.includes('مرزداران'));
    expect(boxAddr && desk(boxAddr)).toEqual(['hidden']);
    expect((container.textContent!.match(/۶۱۸٬۰۰۰/g) ?? []).length).toBe(1);
    // nothing solid blue
    expect(container.querySelector('a.bg-\\[\\#2563EB\\]')).toBeNull();
    // the address once, in the profile column, «تهران، تهران» once
    const line = container.querySelector('[data-card-address-line]') as HTMLElement;
    expect(line.textContent).toBe('تهران، بلوار مرزداران، از غرب به شرق');
    expect(line.getAttribute('title')).toBe('تهران، تهران، بلوار مرزداران، از غرب به شرق');
    expect(phone(line)).toContain('hidden');
    expect(desk(line)).toEqual(['flex']);
    expect(line.className).toContain('text-[12px]');
    expect(line.className).toContain('text-[#62748e]');
    expect(line.querySelector('svg')!.getAttribute('class')).toContain('text-[#90a1b9]');
    expect(line.querySelector('.truncate')).not.toBeNull();
    expect(column(container).contains(line)).toBe(false);
  });

  it('online only: the online box alone in the column, no address line', () => {
    const { container } = draw({ kind: 'online_only', actionButtons: [ONLINE] });
    expect(boxes(container)).toHaveLength(1);
    expect(boxes(container)[0].className).toContain(ONLINE_BLUE);
    expect(container.querySelector('[data-card-address-line]')).toBeNull();
  });

  it('phone call only when the doctor has it', () => {
    const a = draw({ kind: 'online_only', actionButtons: [ONLINE], phoneCall: false });
    expect(boxes(a.container)[0].textContent).not.toContain('تلفنی');
    a.unmount();
    const b = draw({ kind: 'online_only', actionButtons: [ONLINE], phoneCall: true });
    expect(boxes(b.container)[0].textContent).toContain('تلفنی');
  });

  it('in-person only: the white box (not blue) and the address line', () => {
    const { container } = draw({ kind: 'clinic', actionButtons: [OFFICE], price: undefined });
    expect(boxes(container)).toHaveLength(1);
    const box = boxes(container)[0];
    expect(box.className).not.toContain(ONLINE_BLUE);
    expect(box.className).not.toContain('bg-[#2563EB]');
    expect(box.textContent).toContain('ویزیت حضوری');
    expect(container.querySelector('[data-card-address-line]')).not.toBeNull();
  });

  it('hospital or clinic centre: only its name on the address line', () => {
    const address = 'بیمارستان مفرح تهران|تهران، انتهای اتوبان شهید تندگویان، بیمارستان مفرح';
    const { container } = draw({ kind: 'hospital', actionButtons: [OFFICE], address, price: undefined });
    const line = container.querySelector('[data-card-address-line]') as HTMLElement;
    expect(line.textContent).toBe('بیمارستان مفرح تهران');
    expect(line.getAttribute('title')).toBe('بیمارستان مفرح تهران، تهران، انتهای اتوبان شهید تندگویان، بیمارستان مفرح');
    expect(boxes(container)[0].className).not.toContain(ONLINE_BLUE);
  });

  it('deskAddress: repeated city once, centre name alone, empty stays empty', () => {
    expect(deskAddress('تهران، تهران, تهران نجات الهی شمالی, بیمارستان یاس')).toBe('تهران، تهران نجات الهی شمالی، بیمارستان یاس');
    expect(deskAddress('تهران، تهران، آزادی')).toBe('تهران، آزادی');
    expect(deskAddress('تهران، خیابان ولیعصر')).toBe('تهران، خیابان ولیعصر');
    expect(deskAddress('مرکز محب مهر|تهران، ونک')).toBe('مرکز محب مهر');
    expect(deskAddress('')).toBe('');
    expect(deskAddress(undefined)).toBe('');
    expect(deskAddressTitle('مرکز محب مهر|تهران، ونک')).toBe('مرکز محب مهر، تهران، ونک');
  });

  it('noSlot (live card): the info box in the column; with online, the online box alone; no address line', () => {
    const noSlotOffice = { title: 'نوبت‌دهی', outline: true, top_title: '', url: '/dr/dr-a/' };
    const a = draw({ kind: 'clinic', actionButtons: [noSlotOffice], live: true, price: undefined });
    expect(column(a.container).querySelector('[data-testid="card-info-box"]')).not.toBeNull();
    expect(a.container.querySelector('[data-card-address-line]')).toBeNull();
    a.unmount();
    const b = draw({ kind: 'both', actionButtons: [ONLINE, noSlotOffice], live: true });
    expect(boxes(b.container)).toHaveLength(1);
    expect(boxes(b.container)[0].className).toContain(ONLINE_BLUE);
    expect(b.container.querySelector('[data-card-address-line]')).toBeNull();
  });

  it('external and no booking: their boxes, inside the 340px column', () => {
    const ext = {
      doctorId: '7',
      fullName: 'ایوب صالحی',
      destination: {
        'url': 'https://doctoreto.com/a',
        'platform': 'doctoreto',
        'btn-text': 'نوبت‌دهی در دکترتو',
        'first-appointment': 'امروز',
      },
    };
    const a = draw({ kind: 'external', actionButtons: [{ title: 'نوبت دهی تلفنی', outline: true, url: '/dr/dr-a/' }], external: ext });
    expect(boxes(a.container)).toHaveLength(2);
    expect(column(a.container).textContent).toContain('نوبت‌دهی در دکترتو');
    a.unmount();
    const b = draw({ kind: 'no_booking', actionButtons: [{ title: 'اطلاعات بیشتر', outline: true, url: '/dr/dr-a/' }] });
    expect(boxes(b.container)).toHaveLength(1);
  });

  it('loading: a fixed-height (140px) placeholder in the box column on desktop, the phone\'s 72px elsewhere; card pending', () => {
    const { container } = draw({ kind: 'both', actionButtons: [ONLINE, OFFICE], boxesLoading: true });
    const ph = column(container).querySelector('[data-card-boxes-loading]') as HTMLElement;
    expect(phone(ph)).toEqual(expect.arrayContaining(['mt-2.5', 'h-[72px]', 'animate-pulse']));
    expect(desk(ph)).toEqual(['mt-0', 'h-[140px]']);
    expect(container.querySelector('[data-dcard-pending]')).not.toBeNull();
  });

  it('verified doctor: ring and tick blue #4b92ff on desktop whatever the ring split says; the phone keeps its split', () => {
    const { container } = draw({ kind: 'both', actionButtons: [ONLINE, OFFICE], ringTone: 'grey' });
    const avatar = container.querySelector('a > div.rounded-full') as HTMLElement;
    expect(phone(avatar)).toContain('border-[#94a3b8]');
    expect(desk(avatar)).toEqual(expect.arrayContaining(['border-[#4b92ff]', 'bg-gradient-to-b', 'from-[#eff6ff]', 'to-[#f1f5f9]']));
    const tick = avatar.parentElement!.querySelector('span.absolute') as HTMLElement;
    expect(phone(tick)).toContain('bg-[#94a3b8]');
    expect(desk(tick)).toEqual(['bg-[#4b92ff]']);
  });

  it('save and share stay in the top-left corner of the profile column', () => {
    const { container } = draw({ kind: 'both', actionButtons: [ONLINE, OFFICE] });
    const corner = container.querySelector('[data-card-columns] > div:first-child .absolute.top-0.left-0');
    expect(corner).not.toBeNull();
  });

  it('links and the h2 are unchanged: same hrefs, one h2, no heading added, same profile link', () => {
    for (const extra of [
      { kind: 'both', actionButtons: [ONLINE, OFFICE] },
      { kind: 'online_only', actionButtons: [ONLINE] },
      { kind: 'clinic', actionButtons: [OFFICE], price: undefined },
    ]) {
      const phone = draw(extra, false);
      const phoneHrefs = Array.from(phone.container.querySelectorAll('a'))
        .map(a => a.getAttribute('href'))
        .sort();
      const phoneH2 = phone.container.querySelector('h2')!;
      const phoneH2Text = phoneH2.textContent;
      const phoneH2Href = phoneH2.closest('a')!.getAttribute('href');
      expect(phone.container.querySelectorAll('h1,h2,h3,h4,h5,h6')).toHaveLength(1);
      phone.unmount();
      const desk = draw(extra, true);
      const deskHrefs = Array.from(desk.container.querySelectorAll('a'))
        .map(a => a.getAttribute('href'))
        .sort();
      expect(deskHrefs).toEqual(phoneHrefs);
      expect(desk.container.querySelectorAll('h1,h2,h3,h4,h5,h6')).toHaveLength(1);
      const h2 = desk.container.querySelector('h2')!;
      expect(h2.textContent).toBe(phoneH2Text);
      expect(h2.closest('a')!.getAttribute('href')).toBe(phoneH2Href);
      desk.unmount();
    }
  });

  it('clicks send the same events as the phone card', () => {
    const events: string[][] = [];
    const { container } = draw({
      kind: 'both',
      actionButtons: [ONLINE, OFFICE],
      eventTrigger: (n: string, c: string) => events.push([n, c]),
    });
    const [online, inPerson] = boxes(container);
    online.addEventListener('click', e => e.preventDefault());
    inPerson.addEventListener('click', e => e.preventDefault());
    fireEvent.click(online);
    fireEvent.click(inPerson);
    fireEvent.click(container.querySelector('h2')!);
    expect(events).toEqual([
      ['action-button', 'ویزیت آنلاین'],
      ['action-button', 'نوبت‌دهی'],
      ['title', 'ایوب صالحی'],
    ]);
  });

  it('phone: every desktop class is behind `desk:` (never matches on a phone); the address line is hidden there', () => {
    const { container } = draw({ kind: 'both', actionButtons: [ONLINE, OFFICE] });
    expect(phone(container.querySelector('[data-card-address-line]')!)).toContain('hidden');
    expect(phone(container.querySelector('[data-card-columns]')!)).toEqual(['contents']);
    expect(container.querySelector('h2')!.className).toContain("'wght'_750");
    // no un-prefixed desktop size leaks onto the phone card
    for (const el of Array.from(container.querySelectorAll('*'))) expect(phone(el)).not.toContain('w-[340px]');
  });

  it('the icon design and the DR-56 landing have no desktop columns (no attribute, no desk: class)', () => {
    const icon = render(<DoctorCardV2 {...(base as any)} variant="text" kind="both" actionButtons={[ONLINE, OFFICE]} />);
    expect(icon.container.querySelector('[data-dcard-cols]')).toBeNull();
    expect(icon.container.innerHTML).not.toContain('desk:');
    icon.unmount();
    const landing = render(<DoctorCardV2 {...(base as any)} variant="stack" cardDesign="stack" kind="both" actionButtons={[ONLINE, OFFICE]} />);
    expect(landing.container.querySelector('[data-dcard-cols]')).toBeNull();
    expect(landing.container.innerHTML).not.toContain('desk:');
  });
});
