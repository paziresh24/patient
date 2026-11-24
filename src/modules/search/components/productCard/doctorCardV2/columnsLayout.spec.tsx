import React from 'react';
import { fireEvent, render } from '@testing-library/react';
import { DESKTOP_LAYOUT_QUERY, DoctorCardV2, deskAddress, deskAddressTitle } from './doctorCardV2';

jest.mock('next/dynamic', () => ({
  __esModule: true,
  default: (_loader: unknown, opts?: { loading?: () => unknown }) => opts?.loading ?? (() => null),
}));

/**
 * Desktop layout of «زیرِ هم» (stack), owner 2026-11-23 (replaces design «و»): profile on the right, a 1px line, the phone
 * card's own boxes in a 340px column on the left. Only on a real desktop (matchMedia, after mount); the phone card is untouched.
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

describe('desktop columns layout of «زیرِ هم»', () => {
  afterEach(() => {
    delete (window as any).matchMedia;
  });

  it('card frame: white, 16px padding, profile | 1px #eef2f6 line | 340px column centred', () => {
    const { container } = draw({ kind: 'both', actionButtons: [ONLINE, OFFICE] });
    const root = container.querySelector('[data-doctor-card-v2]') as HTMLElement;
    expect(root.getAttribute('data-doctor-card-v2-desk')).toBe('columns');
    expect(root.className).toContain('p-4');
    expect(root.className).not.toContain('p-3.5');
    expect(root.className).toContain('bg-white');
    expect(root.className).toContain('border-[#e2e8f0e6]');
    expect(root.className).toContain('rounded-lg');
    // the 14→16px padding of the switch must not animate after the reveal
    expect(root.className).not.toContain('transition');
    const cols = container.querySelector('[data-card-columns]') as HTMLElement;
    expect(cols.className).toContain('gap-4');
    const [profile, line, right] = Array.from(cols.children) as HTMLElement[];
    expect(profile.className).toContain('flex-1');
    expect(profile.className).toContain('self-start');
    expect(line.className).toContain('w-px');
    expect(line.className).toContain('self-stretch');
    expect(line.className).toContain('bg-[#eef2f6]');
    expect(right.className).toContain('w-[340px]');
    expect(right.className).toContain('self-center');
    expect(right).toBe(column(container));
  });

  it('profile: 72px avatar, 14px gap, h3 16/24 bold #0f172b one line, specialties 12.5px one line', () => {
    const { container } = draw({ kind: 'both', actionButtons: [ONLINE, OFFICE] });
    const avatar = container.querySelector('a > div.rounded-full') as HTMLElement;
    expect(avatar.className).toContain('w-[72px] h-[72px]');
    expect(avatar.className).not.toContain('md:w-[76px]');
    expect(container.querySelector('.gap-\\[14px\\]')).not.toBeNull();
    const h3 = container.querySelector('h3')!;
    for (const c of ['text-[16px]', 'leading-6', "'wght'_700", 'font-bold', 'text-[#0f172b]', 'truncate', 'pl-14'])
      expect(h3.className).toContain(c);
    expect(h3.className).not.toMatch(/text-\[#(2563EB|1D4ED8)\]/i);
    const spec = h3.closest('a')!.nextElementSibling as HTMLElement;
    expect(spec.tagName).toBe('P');
    expect(spec.className).toContain('text-[12.5px]');
    expect(spec.className).toContain('text-[#45556c]');
    expect(spec.className).toContain('truncate');
    expect(spec.textContent).toBe('فلوشیپ قلب • متخصص قلب و عروق');
  });

  it('rating: yellow star, bold #1d293d number and #62748e count at 12px; tags mt-2', () => {
    const { container } = draw({ kind: 'both', actionButtons: [ONLINE, OFFICE] });
    const row = container.querySelector('[data-trait-row]') as HTMLElement;
    expect(row.className).toContain('mt-1');
    expect(row.querySelector('svg.text-\\[\\#EAB308\\]')).not.toBeNull();
    const num = Array.from(row.querySelectorAll('span')).find(
      s => s.textContent?.trim() === '۴.۷' || s.textContent?.trim() === '۴٫۷' || /^[۰-۹.]+$/.test(s.textContent?.trim() ?? ''),
    ) as HTMLElement;
    expect(num.className).toContain('text-[#1d293d]');
    expect(num.className).toContain('font-bold');
    expect(num.className).toContain('text-[12px]');
    const count = Array.from(row.querySelectorAll('span')).find(s => s.textContent?.includes('نظر')) as HTMLElement;
    expect(count.className).toContain('text-[#62748e]');
    expect(count.className).toContain('text-[12px]');
    const tag = Array.from(container.querySelectorAll('span')).find(s => s.textContent === 'آنژیوگرافی') as HTMLElement;
    expect(tag.className).toContain('bg-[#f1f5f9]');
    expect(tag.className).toContain('rounded-md');
    expect(tag.closest('.mt-2')).not.toBeNull();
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
    expect(inPerson.textContent).not.toContain('مرزداران');
    expect(inPerson.querySelector('[data-address-more]')).toBeNull();
    expect((container.textContent!.match(/۶۱۸٬۰۰۰/g) ?? []).length).toBe(1);
    // nothing solid blue
    expect(container.querySelector('a.bg-\\[\\#2563EB\\]')).toBeNull();
    // the address once, in the profile column, «تهران، تهران» once
    const line = container.querySelector('[data-card-address-line]') as HTMLElement;
    expect(line.textContent).toBe('تهران، بلوار مرزداران، از غرب به شرق');
    expect(line.getAttribute('title')).toBe('تهران، تهران، بلوار مرزداران، از غرب به شرق');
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

  it('loading: a fixed-height placeholder in the box column, card still pending', () => {
    const { container } = draw({ kind: 'both', actionButtons: [ONLINE, OFFICE], boxesLoading: true });
    const ph = column(container).querySelectorAll('[data-card-boxes-loading] > .h-\\[66px\\].animate-pulse');
    expect(ph).toHaveLength(2);
    expect(container.querySelector('[data-dcard-pending]')).not.toBeNull();
  });

  it('verified doctor: ring and tick are blue #4b92ff whatever the ring split says', () => {
    const { container } = draw({ kind: 'both', actionButtons: [ONLINE, OFFICE], ringTone: 'grey' });
    expect(container.querySelector('.border-\\[\\#4b92ff\\]')).not.toBeNull();
    expect(container.querySelector('.bg-\\[\\#4b92ff\\]')).not.toBeNull();
    expect(container.querySelector('.border-\\[\\#94a3b8\\]')).toBeNull();
  });

  it('save and share stay in the top-left corner of the profile column', () => {
    const { container } = draw({ kind: 'both', actionButtons: [ONLINE, OFFICE] });
    const corner = container.querySelector('[data-card-columns] > div:first-child .absolute.top-0.left-0');
    expect(corner).not.toBeNull();
  });

  it('links and the h3 are unchanged: same hrefs, one h3, no heading added, same profile link', () => {
    for (const extra of [
      { kind: 'both', actionButtons: [ONLINE, OFFICE] },
      { kind: 'online_only', actionButtons: [ONLINE] },
      { kind: 'clinic', actionButtons: [OFFICE], price: undefined },
    ]) {
      const phone = draw(extra, false);
      const phoneHrefs = Array.from(phone.container.querySelectorAll('a'))
        .map(a => a.getAttribute('href'))
        .sort();
      const phoneH3 = phone.container.querySelector('h3')!;
      const phoneH3Text = phoneH3.textContent;
      const phoneH3Href = phoneH3.closest('a')!.getAttribute('href');
      expect(phone.container.querySelectorAll('h1,h2,h3,h4,h5,h6')).toHaveLength(1);
      phone.unmount();
      const desk = draw(extra, true);
      const deskHrefs = Array.from(desk.container.querySelectorAll('a'))
        .map(a => a.getAttribute('href'))
        .sort();
      expect(deskHrefs).toEqual(phoneHrefs);
      expect(desk.container.querySelectorAll('h1,h2,h3,h4,h5,h6')).toHaveLength(1);
      const h3 = desk.container.querySelector('h3')!;
      expect(h3.textContent).toBe(phoneH3Text);
      expect(h3.closest('a')!.getAttribute('href')).toBe(phoneH3Href);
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
    fireEvent.click(container.querySelector('h3')!);
    expect(events).toEqual([
      ['action-button', 'ویزیت آنلاین'],
      ['action-button', 'نوبت‌دهی'],
      ['title', 'ایوب صالحی'],
    ]);
  });

  it('phone: no columns, no desk attribute, no address line, 750 name weight', () => {
    const { container } = draw({ kind: 'both', actionButtons: [ONLINE, OFFICE] }, false);
    expect(container.querySelector('[data-card-columns]')).toBeNull();
    expect(container.querySelector('[data-doctor-card-v2-desk]')).toBeNull();
    expect(container.querySelector('[data-card-address-line]')).toBeNull();
    expect(container.querySelector('h3')!.className).toContain("'wght'_750");
    expect((container.querySelector('[data-doctor-card-v2]') as HTMLElement).className).toContain('p-3.5');
    expect((container.querySelector('[data-doctor-card-v2]') as HTMLElement).className).toContain('transition-all');
  });

  it('the icon design and the DR-56 landing are untouched on desktop', () => {
    setWidth(true);
    const icon = render(<DoctorCardV2 {...(base as any)} variant="text" kind="both" actionButtons={[ONLINE, OFFICE]} />);
    expect(icon.container.querySelector('[data-doctor-card-v2-desk]')).toBeNull();
    expect(icon.container.querySelector('[data-card-columns]')).toBeNull();
    icon.unmount();
    const landing = render(
      <DoctorCardV2 {...(base as any)} variant="stack" cardDesign="stack" kind="both" actionButtons={[ONLINE, OFFICE]} />,
    );
    expect(landing.container.querySelector('[data-doctor-card-v2-desk]')).toBeNull();
    expect(landing.container.querySelector('[data-card-columns]')).toBeNull();
  });
});
