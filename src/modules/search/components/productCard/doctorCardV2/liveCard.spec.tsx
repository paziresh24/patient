import { fireEvent, render, screen } from '@testing-library/react';
import { readDoctorCardLiveFlag } from './config';
import { DoctorCardV2 } from './doctorCardV2';

jest.mock('next/dynamic', () => ({
  __esModule: true,
  default: (_loader: unknown, opts?: { loading?: () => unknown }) => opts?.loading ?? (() => null),
}));

const online = { title: 'ویزیت آنلاین', outline: false, top_title: '', url: 'https://www.paziresh24.com/factor/v2/dr-a/s1/' };
const office = (top_title: string) => ({ title: 'نوبت‌دهی', outline: true, top_title, url: '/dr/dr-a/' });
const base = {
  variant: 'text' as const,
  kind: 'both' as const,
  slug: 'dr-a',
  title: 'ایوب صالحی',
  subTitle: 'متخصص قلب و عروق',
  url: { destination: '/dr/dr-a/', title: 'دکتر ایوب صالحی' },
  avatarSrc: 'https://pic.example/1',
  rateCount: 10,
  satisfactionPercent: 90,
  badges: [],
  address: 'تهران، ولیعصر',
  price: 'ویزیت آنلاین: ۶۱۸٬۰۰۰ تومان',
  presence: { resolved: true, presence: null },
  live: true,
};

describe('real-data card (?doctor_card_live=)', () => {
  const store = () => {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
  };

  it('own flag from the URL only: on with the param, never kept, a stale stored value is dropped', () => {
    const s = store();
    expect(readDoctorCardLiveFlag('', s)).toBeNull();
    expect(readDoctorCardLiveFlag('?doctor_card_v2=2', s)).toBeNull();
    expect(readDoctorCardLiveFlag('?doctor_card_live=1', s)).toBe('stack');
    expect(readDoctorCardLiveFlag('?x=1&doctor_card_live=2', s)).toBe('stack');
    // Mohammad 2026-11-23: the link must not follow the browser into the rest of search
    expect(s.getItem('doctor_card_live')).toBeNull();
    expect(readDoctorCardLiveFlag('', s)).toBeNull();
    s.setItem('doctor_card_live', 'stack'); // left by the old code
    expect(readDoctorCardLiveFlag('', s)).toBeNull();
    expect(s.getItem('doctor_card_live')).toBeNull();
    expect(readDoctorCardLiveFlag('?doctor_card_live=0', s)).toBeNull();
    expect(readDoctorCardLiveFlag('?doctor_card_live=%', s)).toBeNull();
  });

  it('in-person with a free slot: the search text «اولین نوبت: …»', () => {
    const { container } = render(<DoctorCardV2 {...base} actionButtons={[online, office('<span>اولین نوبت: <b>فردا 9 صبح</b></span>')]} />);
    expect(container.textContent).toContain('نوبت:');
    expect(screen.getByText(/فردا/)).toBeInTheDocument();
  });

  it('in-person without a free slot: no «اولین نوبت» row and never «نامشخص» for in-person', () => {
    for (const variant of ['text', 'stack'] as const) {
      for (const [kind, actions] of [
        ['both', [online, office('')]],
        ['clinic', [office('')]],
        ['hospital', [office('')]],
      ] as const) {
        const { container, unmount } = render(
          <DoctorCardV2 {...base} variant={variant} kind={kind} actionButtons={actions as never} centers={kind === 'hospital' ? [{ id: 'h', center_type: 2 }] : undefined} />,
        );
        expect(container.textContent).not.toContain('اولین نوبت');
        // the only «نامشخص» left is the online box's «آخرین بازدید» (kept on purpose)
        const unknowns = (container.textContent?.match(/نامشخص/g) ?? []).length;
        expect(unknowns).toBe(kind === 'both' ? 1 : 0);
        unmount();
      }
    }
  });

  it('no sample in-person price, no struck-through price, no «i»; the online price is the real one', () => {
    const { container } = render(<DoctorCardV2 {...base} actionButtons={[online, office('اولین نوبت: فردا')]} viewerIns={{ base: 'tamin', supp: 'none' }} />);
    expect(container.querySelector('s')).toBeNull();
    expect(container.querySelector('.line-through')).toBeNull();
    expect(container.textContent).toContain('۶۱۸٬۰۰۰');
    expect(container.textContent).not.toMatch(/۴۵۰|۶۵۰/);
  });

  it('in-person tap follows Mr. Ghane booking steps (his BookingTapMark on the in-person box), in both designs', () => {
    for (const variant of ['text', 'stack'] as const) {
      const { container, unmount } = render(<DoctorCardV2 {...base} variant={variant} actionButtons={[online, office('اولین نوبت: فردا')]} />);
      expect(container.querySelectorAll('.vpp-box')).toHaveLength(1);
      expect(container.querySelector('.vpp-box')?.textContent).toContain('ویزیت حضوری');
      unmount();
    }
  });

  // Mohammad 2026-11-12 then 2026-11-16: no in-person slot in search ⇒ no «ویزیت حضوری» box at all; the «مشاهده صفحه» info box
  // (the doctor page) takes its place, with an online visit only the online box is left.
  it('in-person without a free slot: no in-person box, the «مشاهده صفحه» info box to the doctor page instead', () => {
    for (const variant of ['text', 'stack'] as const) {
      for (const [kind, actions] of [
        ['both', [online, office('')]],
        ['clinic', [office('')]],
        ['hospital', [office('')]],
      ] as const) {
        const { container, unmount } = render(
          <DoctorCardV2 {...base} variant={variant} kind={kind} actionButtons={actions as never} centers={kind === 'hospital' ? [{ id: 'h', center_type: 2 }] : undefined} />,
        );
        const label = `${variant}/${kind}`;
        expect([label, container.textContent?.includes('ویزیت حضوری')]).toEqual([label, false]);
        expect([label, (container.textContent?.match(/نوبت اینترنتی ندارد/g) ?? []).length]).toEqual([label, kind === 'both' ? 0 : 1]);
        expect([label, container.querySelectorAll('.vpp-box').length]).toEqual([label, 0]);
        const info = container.querySelector('[data-testid="card-info-box"]');
        if (kind === 'both') {
          // owner 2026-11-16: online + slot-less in-person ⇒ only the online box
          expect([label, info]).toEqual([label, null]);
          expect([label, Array.from(container.querySelectorAll('a.block.rounded-lg')).map(x => (x.textContent ?? '').includes('ویزیت آنلاین'))]).toEqual([label, [true]]);
          unmount();
          continue;
        }
        expect([label, info?.textContent?.includes('مشاهده صفحه')]).toEqual([label, true]);
        expect([label, info?.getAttribute('href')?.replace(/\/$/, '')]).toEqual([label, '/dr/dr-a']);
        expect([label, info?.getAttribute('target')]).toEqual([label, null]);
        const boxes = Array.from(container.querySelectorAll('a.block.rounded-lg')).map(x => x.textContent ?? '');
        expect([label, boxes.length]).toEqual([label, 1]);
        unmount();
      }
    }
  });

  it('live info box: no background of its own, no phone/hours row, «نوبت اینترنتی ندارد» under the title', () => {
    for (const variant of ['text', 'stack'] as const) {
      for (const [kind, title, phone] of [
        ['no_booking', 'آدرس و اطلاعات بیشتر', false],
        ['phone', 'نوبت دهی تلفنی', true],
      ] as const) {
        const { container, unmount } = render(
          <DoctorCardV2 {...base} variant={variant} kind={kind} actionButtons={[{ title, outline: true, url: '/dr/dr-a/' }] as never} />,
        );
        const label = `${variant}/${kind}`;
        const info = container.querySelector('[data-testid="card-info-box"]')!;
        expect([label, info.textContent?.includes('مشاهده صفحه')]).toEqual([label, true]);
        expect([label, container.textContent?.includes('آدرس و اطلاعات بیشتر')]).toEqual([label, false]);
        expect([label, container.textContent?.includes('ساعت کاری')]).toEqual([label, false]);
        expect([label, /تلفن/.test(info.textContent ?? '')]).toEqual([label, false]);
        expect([label, info.textContent?.includes('نوبت اینترنتی ندارد')]).toEqual([label, true]);
        void phone;
        expect([label, /bg-\[#f8fafc/.test(info.className)]).toEqual([label, false]);
        unmount();
      }
    }
  });

  // owner 2026-11-16: «مشاهده صفحه» of a risman card opened a new tab with no way back. Live card: same tab, the site's path;
  // the DR-56 landing (cardDesign) keeps the old link.
  it('risman card: «مشاهده صفحه» opens the doctor page in the same tab (live); DR-56 landing unchanged', () => {
    const external = { doctorId: '7', fullName: 'x', destination: { url: 'https://doctoreto.com/a', platform: 'doctoreto', 'btn-text': 'نوبت‌دهی در دکترتو', 'first-appointment': 'امروز' } };
    const phone = [{ title: 'نوبت دهی تلفنی', outline: true, url: '/dr/dr-a/' }];
    for (const variant of ['text', 'stack'] as const) {
      const { container, unmount } = render(<DoctorCardV2 {...base} variant={variant} kind="external" external={external as never} actionButtons={phone as never} />);
      const a = Array.from(container.querySelectorAll('a')).find(x => x.textContent?.includes('مشاهده صفحه'))!;
      expect([variant, a.getAttribute('href')?.replace(/\/$/, ''), a.getAttribute('target')]).toEqual([variant, '/dr/dr-a', null]);
      expect([variant, container.textContent?.includes('نوبت اینترنتی ندارد')]).toEqual([variant, false]);
      unmount();
    }
    const { container } = render(<DoctorCardV2 {...base} variant="stack" cardDesign="stack" kind="external" external={external as never} actionButtons={phone as never} />);
    const a = Array.from(container.querySelectorAll('a')).find(x => x.textContent?.includes('مشاهده صفحه'))!;
    expect([a.getAttribute('href'), a.getAttribute('target')]).toEqual(['https://paziresh24.com/dr/dr-a', '_blank']);
  });

  it('DR-56 landing (cardDesign): a slot-less in-person doctor and a no-booking doctor keep the old boxes', () => {
    const { container, unmount } = render(<DoctorCardV2 {...base} variant="stack" cardDesign="stack" actionButtons={[online, office('')]} />);
    expect(container.textContent).toContain('ویزیت حضوری');
    expect(container.querySelector('[data-testid="card-info-box"]')).toBeNull();
    unmount();
    const nb = render(<DoctorCardV2 {...base} variant="stack" cardDesign="stack" kind="no_booking" actionButtons={[{ title: 'آدرس و اطلاعات بیشتر', outline: true, url: '/dr/dr-a/' }] as never} />);
    expect(nb.container.textContent).toContain('آدرس و اطلاعات بیشتر');
    expect(nb.container.textContent).toContain('تلفن و ساعت کاری');
    expect(nb.container.querySelector('[data-testid="card-info-box"]')).toBeNull();
  });

  it('a slot on the in-person action keeps the booking tap and never says «نوبت اینترنتی ندارد»', () => {
    for (const variant of ['text', 'stack'] as const) {
      const { container, unmount } = render(<DoctorCardV2 {...base} variant={variant} actionButtons={[online, office('اولین نوبت: فردا')]} />);
      expect(container.textContent).not.toContain('نوبت اینترنتی ندارد');
      expect(container.querySelectorAll('.vpp-box')).toHaveLength(1);
      unmount();
    }
  });

  it('the DR-56 landing strip (cardDesign) is not changed: booking tap stays, no «نوبت اینترنتی ندارد»', () => {
    const { container } = render(<DoctorCardV2 {...base} variant="stack" cardDesign="stack" actionButtons={[online, office('')]} />);
    expect(container.textContent).not.toContain('نوبت اینترنتی ندارد');
    expect(container.querySelectorAll('.vpp-box')).toHaveLength(1);
  });

  it('a tap on the info box that replaces a slot-less in-person box sends the card click once', () => {
    for (const variant of ['text', 'stack'] as const) {
      const eventTrigger = jest.fn();
      const { container, unmount } = render(<DoctorCardV2 {...base} variant={variant} kind="clinic" eventTrigger={eventTrigger} actionButtons={[office('')]} />);
      fireEvent.click(container.querySelector('[data-testid="card-info-box"]')!);
      expect([variant, eventTrigger.mock.calls]).toEqual([variant, [['action-button', 'مشاهده صفحه']]]);
      unmount();
    }
  });

  it('without live the preview card keeps «اولین نوبت: نامشخص» (nothing removed from the existing designs)', () => {
    const { container } = render(<DoctorCardV2 {...base} live={false} actionButtons={[online, office('')]} />);
    expect(container.textContent).toContain('اولین نوبت');
    expect(container.textContent).not.toContain('نوبت اینترنتی ندارد');
  });
});

// Mohammad 2026-11-14: «نوار دور … با رنگ cta یه جور نباشه … مشکی خیلی کم رنگ»، «کلا تیکه رو بردار فقط اون دایره باشه»
describe('verified doctor avatar', () => {
  it('search card: a soft grey ring and grey tick (only for a verified doctor), never the CTA blue; DR-56 unchanged', () => {
    for (const variant of ['text', 'stack'] as const) {
      const { container, unmount } = render(<DoctorCardV2 {...base} variant={variant} avatarVerifiedTick actionButtons={[online]} />);
      // the phone's classes (the desktop layout's `desk:` classes always draw the blue ring, and never match on a phone)
      const html = container.innerHTML.replace(/ desk:[^\s"]+/g, '');
      expect([variant, html.includes('border-[#94a3b8]'), html.includes('bg-[#94a3b8]'), /2b7fff|4b92ff/.test(html), !!container.querySelector('path[d="M2.5 6.3l2.3 2.2 4.7-4.9"]')]).toEqual([variant, true, true, false, true]);
      unmount();
      const plain = render(<DoctorCardV2 {...base} variant={variant} actionButtons={[online]} />);
      expect([variant, !!plain.container.querySelector('path[d="M2.5 6.3l2.3 2.2 4.7-4.9"]'), plain.container.innerHTML.includes('94a3b8')]).toEqual([variant, false, false]);
      plain.unmount();
    }
    const { container } = render(<DoctorCardV2 {...base} variant="stack" cardDesign="stack" avatarVerifiedTick actionButtons={[online]} />);
    expect(container.querySelector('path[d="M2.5 6.3l2.3 2.2 4.7-4.9"]')).not.toBeNull();
  });
});

// Mohammad 2026-11-14: «یکم ضخامت تیتر ویزیت حضوری کمتر بشه»، «امروز 5 عصر … نازک تر بشه هم وزن اولین نوبت» — both designs, not DR-56
describe('in-person box weights', () => {
  const weightOf = (container: HTMLElement, text: string) => {
    const el = Array.from(container.querySelectorAll('*')).find(e => e.children.length <= 1 && e.textContent?.trim() === text);
    return el?.closest('[class*="font-"]')?.className ?? '';
  };
  it('search card: title medium, first-turn time normal (same as «اولین نوبت»); DR-56 strip unchanged', () => {
    for (const variant of ['text', 'stack'] as const) {
      const { container, unmount } = render(<DoctorCardV2 {...base} variant={variant} actionButtons={[online, office('<span>اولین نوبت: <b>امروز 5 عصر</b></span>')]} />);
      const time = Array.from(container.querySelectorAll('strong')).find(e => e.textContent?.includes('عصر'));
      expect([variant, weightOf(container, 'ویزیت حضوری').includes("[font-variation-settings:'wght'_500]"), time?.className.includes("[font-variation-settings:'wght'_400]")]).toEqual([variant, true, true]);
      unmount();
    }
    const { container } = render(<DoctorCardV2 {...base} variant="stack" cardDesign="stack" actionButtons={[online, office('<span>اولین نوبت: <b>امروز 5 عصر</b></span>')]} />);
    const time = Array.from(container.querySelectorAll('strong')).find(e => e.textContent?.includes('عصر'));
    expect([weightOf(container, 'ویزیت حضوری').includes('font-semibold'), time?.className.includes('font-semibold')]).toEqual([true, true]);
  });
});
