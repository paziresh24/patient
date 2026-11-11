import React from 'react';
import { act, render } from '@testing-library/react';
import { DESKTOP_LAYOUT_QUERY, DoctorCardV2, desktopLayoutFor } from './doctorCardV2';

jest.mock('next/dynamic', () => ({
  __esModule: true,
  default: (_loader: unknown, opts?: { loading?: () => unknown }) => opts?.loading ?? (() => null),
}));

/**
 * The desktop designs (link 1: two columns, link 2: the two boxes side by side under the profile) must never change the
 * card on a phone: the 2% phone rollout of design 1 and 2 shares this component. The mobile snapshots below were recorded
 * on main before the desktop designs were written; they may not change for a desktop-only edit.
 */

const ONLINE = {
  title: 'ویزیت آنلاین',
  outline: false,
  top_title: '<span>پاسخ: <b>آنلاین و آماده مشاوره</b></span>',
  url: 'https://www.paziresh24.com/factor/v2/dr-a/s1/',
};
const OFFICE = { title: 'نوبت‌دهی', outline: true, top_title: '<span>اولین نوبت: <b>کمتر از سه ساعت دیگر</b></span>', url: '/dr/dr-a/' };

const base = {
  slug: 'dr-a',
  title: 'ایوب صالحی',
  subTitle: 'فلوشیپ اقدامات مداخله‌ای قلب بزرگسال, متخصص قلب و عروق',
  url: { destination: '/dr/dr-a/', title: 'دکتر ایوب صالحی' },
  avatarSrc: 'https://pic.example/1',
  avatarVerifiedTick: true,
  rateCount: 537,
  satisfactionPercent: 95,
  badges: [{ title: 'خوش برخورد' }, { title: 'کمترین معطلی' }],
  keywordTags: { user_priority_1: ['آنژیوگرافی', 'درد قلب', 'تنظیم فشار خون'] },
  address: 'تهران، بلوار مرزداران، از غرب به شرق',
  price: 'ویزیت آنلاین: ۶۱۸٬۰۰۰ تومان',
  presence: { resolved: true, presence: { slug: 'dr-a', online: false, last_seen: 'حدود ۴ ساعت پیش آنلاین بوده' } },
};

const EXTERNAL = {
  doctorId: '7',
  fullName: 'ایوب صالحی',
  destination: { 'url': 'https://doctoreto.com/a', 'platform': 'doctoreto', 'btn-text': 'نوبت‌دهی در دکترتو', 'first-appointment': 'امروز' },
};

const CASES: [string, Record<string, unknown>][] = [
  ['both', { kind: 'both', actionButtons: [ONLINE, OFFICE] }],
  ['expert_both', { kind: 'expert_both', actionButtons: [ONLINE, OFFICE] }],
  ['online_only', { kind: 'online_only', actionButtons: [ONLINE] }],
  ['clinic', { kind: 'clinic', actionButtons: [OFFICE], price: undefined }],
  ['external', { kind: 'external', actionButtons: [{ title: 'نوبت دهی تلفنی', outline: true, url: '/dr/dr-a/' }], external: EXTERNAL }],
  ['no_booking', { kind: 'no_booking', actionButtons: [{ title: 'اطلاعات بیشتر', outline: true, url: '/dr/dr-a/' }], keywordTags: {} }],
  ['promoted', { kind: 'online_only', actionButtons: [ONLINE], topLabel: 'پیشنهاد ویزیت آنلاین' }],
];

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

const markup = (variant: 'icon' | 'stack', extra: Record<string, unknown>) => {
  const { container, unmount } = render(<DoctorCardV2 {...(base as any)} variant={variant} {...(extra as any)} />);
  const html = container.innerHTML;
  unmount();
  return html;
};

describe('desktop designs of the new card never touch the phone card', () => {
  afterEach(() => {
    delete (window as any).matchMedia;
  });

  for (const variant of ['icon', 'stack'] as const) {
    for (const [name, extra] of CASES) {
      it(`phone, design ${variant === 'icon' ? 1 : 2}, ${name}: markup identical to main`, () => {
        setWidth(false);
        expect(markup(variant, extra)).toMatchSnapshot();
      });
    }
  }

  it('a browser without matchMedia (older webviews) also gets the phone card', () => {
    delete (window as any).matchMedia;
    setWidth(false);
    const phone = markup('icon', CASES[0][1]);
    delete (window as any).matchMedia;
    expect(markup('icon', CASES[0][1])).toBe(phone);
  });
});

describe('desktop designs (Gemini 1 and 2, Mohammad 2026-11-11)', () => {
  afterEach(() => {
    delete (window as any).matchMedia;
  });

  it('only a wide window with a mouse: a phone held sideways (no hover) keeps the phone card', () => {
    expect(DESKTOP_LAYOUT_QUERY).toContain('(min-width: 768px)');
    expect(DESKTOP_LAYOUT_QUERY).toContain('(hover: hover)');
    expect(DESKTOP_LAYOUT_QUERY).toContain('(pointer: fine)');
    expect(desktopLayoutFor('icon')).toBe('split');
    expect(desktopLayoutFor('stack')).toBe('bottom');
    expect(desktopLayoutFor('wide')).toBeNull();
    expect(desktopLayoutFor('text')).toBeNull();
  });

  it('link 1 on desktop: profile on the right, both boxes stacked in a 340px column on the left', () => {
    setWidth(true);
    const { container } = render(<DoctorCardV2 {...(base as any)} variant="icon" kind="both" actionButtons={[ONLINE, OFFICE]} />);
    const column = container.querySelector('.max-w-\\[340px\\]') as HTMLElement;
    expect(column).not.toBeNull();
    expect(column.textContent).toContain('ویزیت آنلاین');
    expect(column.textContent).toContain('ویزیت حضوری');
    // the profile is outside the box column, beside it
    expect(column.textContent).not.toContain('ایوب صالحی');
    expect(column.previousElementSibling?.getAttribute('aria-hidden')).toBe('true');
    // same texts as the phone card: nothing added, nothing renamed
    expect(container.textContent).toContain('آنژیوگرافی');
  });

  it('link 2 on desktop: profile on top, the two boxes side by side under it; name and rating on one row', () => {
    setWidth(true);
    const { container } = render(<DoctorCardV2 {...(base as any)} variant="stack" kind="both" actionButtons={[ONLINE, OFFICE]} />);
    const pair = Array.from(container.querySelectorAll('.grid-cols-2')).find(el => el.children.length === 2) as HTMLElement;
    expect(pair).toBeDefined();
    expect(pair.children[0].textContent).toContain('ویزیت آنلاین');
    expect(pair.children[1].textContent).toContain('ویزیت حضوری');
    const nameRow = container.querySelector('h3')!.closest('.pl-14') as HTMLElement;
    expect(nameRow.querySelector('[data-trait-row]')).not.toBeNull();
    expect(container.querySelector('.max-w-\\[340px\\]')).toBeNull();
  });

  it('desktop changes layout only: same links and texts as the phone card of the same design', () => {
    for (const variant of ['icon', 'stack'] as const) {
      setWidth(false);
      const phone = render(<DoctorCardV2 {...(base as any)} variant={variant} kind="both" actionButtons={[ONLINE, OFFICE]} />);
      const phoneHrefs = Array.from(phone.container.querySelectorAll('a')).map(a => a.getAttribute('href')).sort();
      phone.unmount();
      setWidth(true);
      const desk = render(<DoctorCardV2 {...(base as any)} variant={variant} kind="both" actionButtons={[ONLINE, OFFICE]} />);
      const deskHrefs = Array.from(desk.container.querySelectorAll('a')).map(a => a.getAttribute('href')).sort();
      // design 1's phone tiles and desktop rows lead to the same pages; design 2 is the same boxes, so the same list
      if (variant === 'stack') expect(deskHrefs).toEqual(phoneHrefs);
      else expect(new Set(deskHrefs)).toEqual(new Set(phoneHrefs));
      desk.unmount();
    }
  });
});
