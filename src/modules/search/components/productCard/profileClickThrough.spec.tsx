/**
 * Mohammad 2026-11-23: «روی امتیاز و تگ‌ها و این‌ها وقتی کلیک می‌کنیم نمی‌رود توی پروفایل … باید برود توی پروفایل».
 * Every plain part of both cards opens the profile through the name link (same address, same analytics call); every
 * button and link keeps doing exactly what it did.
 */
import ProductCard from '.plasmic/ProductCard';
import { fireEvent, render, waitFor, within } from '@testing-library/react';
import React from 'react';
import { DoctorCardV2, ratingText } from './doctorCardV2/doctorCardV2';
import { isForwardedProfileClick, OWN_CLICK, shouldOpenProfile } from './profileClickThrough';

jest.mock('next/router', () => ({ useRouter: () => ({ query: {}, push: jest.fn(), prefetch: jest.fn(() => Promise.resolve()) }) }));
jest.mock('next/dynamic', () => ({
  __esModule: true,
  default: (_loader: unknown, opts?: { loading?: () => unknown }) => opts?.loading ?? (() => null),
}));

/** the anchor clicks (jsdom has no navigation): which link was followed, in order */
let followed: string[] = [];
beforeEach(() => {
  followed = [];
  jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    followed.push(this.getAttribute('href') ?? '');
    // the real click also runs the link's own handler (the analytics call): dispatch it without navigating
    const event = new MouseEvent('click', { bubbles: true, cancelable: true });
    this.addEventListener('click', e => e.preventDefault(), { once: true });
    this.dispatchEvent(event);
  });
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => false,
      onchange: null,
    }),
  });
  (global as unknown as { fetch: unknown }).fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => [] });
  (global as unknown as { IntersectionObserver: unknown }).IntersectionObserver = class {
    observe() {}
    disconnect() {}
    unobserve() {}
  };
});
afterEach(() => jest.restoreAllMocks());

describe('shouldOpenProfile', () => {
  const card = () => {
    const root = document.createElement('div');
    root.innerHTML =
      '<span id="plain">۹۵٪</span><a href="/dr/x/" id="link">x</a><button id="btn"><i id="icon"></i></button><div data-card-own-click><span id="box">b</span></div><div class="actionButtonsContainer"><span id="row">r</span></div>';
    document.body.appendChild(root);
    return root;
  };
  const ev = (root: Element, target: Element, extra: Partial<MouseEvent> = {}) =>
    ({ button: 0, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, defaultPrevented: false, target, currentTarget: root, ...extra }) as MouseEvent;

  it('a plain left click on a plain part: yes', () => {
    const root = card();
    expect(shouldOpenProfile(ev(root, root.querySelector('#plain')!))).toBe(true);
    expect(shouldOpenProfile(ev(root, root.querySelector('#plain')!.firstChild as unknown as Element))).toBe(true);
  });

  it('links, buttons (and their insides), own-click parts: no', () => {
    const root = card();
    for (const id of ['link', 'btn', 'icon', 'box']) expect(shouldOpenProfile(ev(root, root.querySelector(`#${id}`)!))).toBe(false);
    expect(shouldOpenProfile(ev(root, root.querySelector('#row')!))).toBe(true);
    expect(shouldOpenProfile(ev(root, root.querySelector('#row')!), '[class~="actionButtonsContainer"]')).toBe(false);
  });

  it('modifier keys, another button, an already handled click, a text selection: no', () => {
    const root = card();
    const plain = root.querySelector('#plain')!;
    for (const extra of [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 }, { defaultPrevented: true }])
      expect(shouldOpenProfile(ev(root, plain, extra as Partial<MouseEvent>))).toBe(false);
    const range = document.createRange();
    range.selectNodeContents(plain);
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(range);
    expect(shouldOpenProfile(ev(root, plain))).toBe(false);
    window.getSelection()!.removeAllRanges();
  });

  it('the selector names every interactive kind', () => {
    for (const k of ['a[href]', 'button', 'input', '[role="button"]', '[role="dialog"]', '[data-card-tip]', '[data-card-own-click]'])
      expect(OWN_CLICK).toContain(k);
  });
});

const BOTH = [
  { title: 'ویزیت آنلاین', outline: false, top_title: '<span>پاسخ: <b>آنلاین</b></span>', url: 'https://www.paziresh24.com/factor/v2/dr-a/s1/' },
  { title: 'نوبت‌دهی', outline: true, top_title: '<span>اولین نوبت: <b>فردا</b></span>', url: '/dr/dr-a/?booking=1' },
];
const v2Props = {
  firstTurn: true,
  kind: 'both' as const,
  slug: 'dr-a',
  title: 'ایوب صالحی',
  subTitle: 'متخصص قلب و عروق',
  url: { destination: '/dr/dr-a/?ref=search', title: 'دکتر ایوب صالحی' },
  avatarSrc: 'https://pic.example/1',
  avatarVerifiedTick: true,
  rateCount: 537,
  satisfactionPercent: 95,
  badges: [{ title: 'خوش برخورد' }, { title: 'کمترین معطلی' }],
  keywordTags: { user_priority_1: ['آنژیوگرافی', 'درد قلب'] },
  address: 'تهران، بلوار مرزداران',
  price: 'ویزیت آنلاین: ۶۱۸٬۰۰۰ تومان',
  actionButtons: BOTH,
  presence: { resolved: true, presence: { slug: 'dr-a', online: false, last_seen: '' } },
};

describe.each(['stack', 'text'] as const)('the new card (%s): plain parts open the profile', variant => {
  const draw = () => {
    const eventTrigger = jest.fn();
    const view = render(<DoctorCardV2 {...(v2Props as any)} variant={variant} eventTrigger={eventTrigger} />);
    const nameHref = view.container.querySelector('h2')!.closest('a')!.getAttribute('href');
    return { ...view, eventTrigger, nameHref };
  };

  it.each([
    ['the rating', ratingText(95)],
    ['the review count', 'نظر)'],
  ])('%s → the name link (same address, same analytics call)', (_part, text) => {
    const { container, eventTrigger, nameHref } = draw();
    expect(nameHref).toMatch(/^\/dr\/dr-a\/?\?ref=search$/);
    const el = within(container).getAllByText((_c, node) => !!node && node.children.length === 0 && (node.textContent ?? '').includes(text))[0];
    fireEvent.click(el);
    expect(followed).toEqual([nameHref]);
    expect(eventTrigger).toHaveBeenCalledWith('title', 'ایوب صالحی');
  });

  /** محمد ۲۰۲۵-۱۱-۲۵: «این دوتا … خیلی مهمه؛ قبلاً آدرسش چی بوده الانم به نظرم همون باید باشه» — on today's card the specialty
   *  and its tags are links to the doctor's own profile (`linkSubtitle` / `linkTagsOfExpertise`, event `subTitle`). In the new card they
   *  used to be plain text that borrowed the name link. They are links again: the SAME address as the name link (so a `?ref=` on the
   *  profile address is kept — the click still counts as «from search») and the SAME event as the current card; one click, one event. */
  it.each([
    ['the specialty', 'متخصص قلب و عروق'],
    ['a tag', 'درد قلب'],
  ])('%s is its own link: the name link’s address, the current card’s event, exactly once', (_part, text) => {
    const { container, eventTrigger, nameHref } = draw();
    expect(nameHref).toMatch(/^\/dr\/dr-a\/?\?ref=search$/);
    const el = within(container).getAllByText((_c, node) => !!node && node.children.length === 0 && (node.textContent ?? '').includes(text))[0];
    expect(el.tagName).toBe('A');
    expect(el.getAttribute('href')).toMatch(/^\/dr\/dr-a\/?\?ref=search$/);
    fireEvent.click(el);
    // it does not borrow the name link any more: nothing is re-dispatched, the event goes out once under the old name
    expect(followed).toEqual([]);
    expect(eventTrigger.mock.calls).toEqual([['subTitle', text]]);
    expect(eventTrigger).not.toHaveBeenCalledWith('title', 'ایوب صالحی');
  });

  it('the empty space of the profile part too', () => {
    const { container, nameHref } = draw();
    // the column of name, specialty and rating: a plain part of the profile area
    const area = container.querySelector('h2')!.closest('.min-w-0') as HTMLElement;
    fireEvent.click(area);
    expect(followed).toEqual([nameHref]);
  });

  it('the visit buttons do only what they did: their own address, never the profile', () => {
    const { container } = draw();
    const links = Array.from(container.querySelectorAll('a[href*="factor"], a[href*="booking"]'));
    expect(links.length).toBeGreaterThan(0);
    for (const a of links) fireEvent.click(a);
    expect(followed).toEqual([]);
  });

  it('the bookmark / share buttons do not open the profile', () => {
    const { container } = draw();
    const buttons = Array.from(container.querySelectorAll('button')).filter(b => !b.hasAttribute('data-card-tip'));
    for (const b of buttons) fireEvent.click(b);
    expect(followed).toEqual([]);
  });
});

describe('the new card, promoted («پیشنهاد ویزیت آنلاین پذیرش۲۴»): its label row', () => {
  const draw = () => {
    const eventTrigger = jest.fn();
    const view = render(<DoctorCardV2 {...(v2Props as any)} kind="online_only" topLabel="پیشنهاد ویزیت آنلاین پذیرش۲۴" variant="stack" eventTrigger={eventTrigger} />);
    const nameHref = view.container.querySelector('h2')!.closest('a')!.getAttribute('href');
    return { ...view, eventTrigger, nameHref };
  };

  it('a tap on the green label → the name link (same address, same analytics call)', () => {
    const { container, eventTrigger, nameHref } = draw();
    const label = within(container).getByText('پیشنهاد ویزیت آنلاین پذیرش۲۴');
    fireEvent.click(label);
    expect(followed).toEqual([nameHref]);
    expect(eventTrigger).toHaveBeenCalledWith('title', 'ایوب صالحی');
  });

  it('a button in that row (bookmark / share, client-only here) keeps its own click', () => {
    const { container } = draw();
    const row = within(container).getByText('پیشنهاد ویزیت آنلاین پذیرش۲۴').closest('span')!.parentElement!;
    const button = document.createElement('button');
    button.innerHTML = '<svg><path d=""/></svg>';
    row.appendChild(button);
    fireEvent.click(button.querySelector('path')!);
    fireEvent.click(button);
    expect(followed).toEqual([]);
    row.removeChild(button);
  });
});

describe('the new card: a badge keeps its explanation', () => {
  it('a badge icon opens its tooltip, not the profile; the tap that closes it does not open the profile either', () => {
    const { container } = render(<DoctorCardV2 {...(v2Props as any)} variant="stack" />);
    const badge = container.querySelector('button[data-card-tip]') as HTMLElement;
    expect(badge).not.toBeNull();
    fireEvent.click(badge);
    expect(badge.getAttribute('aria-expanded')).toBe('true');
    expect(followed).toEqual([]);
    const rating = within(container).getAllByText((_c, n) => !!n && n.children.length === 0 && (n.textContent ?? '').includes(ratingText(95)))[0];
    fireEvent.pointerDown(rating);
    fireEvent.click(rating);
    expect(followed).toEqual([]);
    // the next tap does
    fireEvent.pointerDown(rating);
    fireEvent.click(rating);
    expect(followed).toEqual([container.querySelector('h2')!.closest('a')!.getAttribute('href')]);
  });
});

describe("today's card (desktop, centre pages): plain parts open the profile", () => {
  const draw = async () => {
    const eventTrigger = jest.fn();
    const view = render(
      <ProductCard
        slug="dr-a"
        title="دکتر علی رضایی"
        subTitle="متخصص قلب"
        url={{ destination: '/dr/dr-a/?ref=search', title: 'دکتر علی رضایی' }}
        rateCount={12}
        satisfactionPercent={90}
        address="تهران، خیابان ولیعصر"
        badges={[{ title: 'منتخب' }]}
        keywordTags={{ user_priority_1: ['درد قلب'] }}
        actionButtons={[{ title: 'نوبت‌دهی', top_title: 'اولین نوبت: فردا', url: '/booking/dr-a/' }]}
        eventTrigger={eventTrigger}
      />,
    );
    await waitFor(() => expect(view.container.querySelector('[data-doctor-slug]')).not.toBeNull());
    const nameHref = view.container.querySelector('[class~="cardTitle"]')!.closest('a')!.getAttribute('href');
    expect(nameHref).toMatch(/^\/dr\/dr-a\/?\?ref=search$/);
    return { ...view, eventTrigger, nameHref };
  };

  it('the address line → the name link, with the name\'s analytics call', async () => {
    const { container, eventTrigger, nameHref } = await draw();
    fireEvent.click(container.querySelector('[class~="cardAddressRow"]')!);
    expect(followed).toEqual([nameHref]);
    await waitFor(() => expect(eventTrigger).toHaveBeenCalledWith('title', 'دکتر علی رضایی'));
  });

  it('the card\'s empty space too', async () => {
    const { container, nameHref } = await draw();
    fireEvent.click(container.querySelector('[data-doctor-slug]')!);
    expect(followed).toEqual([nameHref]);
  });

  it('the booking button and the badge chip keep their own click', async () => {
    const { container } = await draw();
    const row = container.querySelector('[class~="actionButtonsContainer"]') as HTMLElement;
    fireEvent.click(row);
    row.querySelectorAll('a,button').forEach(el => fireEvent.click(el));
    container.querySelectorAll('[class~="badgesChip"]').forEach(el => fireEvent.click(el));
    expect(followed).toEqual([]);
  });
});

describe('one tap, one event for a wrapper that counts clicks (DR-56 rows cardClick)', () => {
  // the wrapper is `landingRows.tsx` `cardClick`: an `onClickCapture` that counts every tap on a card, and skips the click a
  // plain part re-dispatches through the name link (`isForwardedProfileClick`), so that a tap is never counted twice.
  const countingWrapper = () => {
    const counted: string[] = [];
    const seenForwarded: boolean[] = [];
    const view = render(
      <div
        onClickCapture={event => {
          seenForwarded.push(isForwardedProfileClick());
          if (isForwardedProfileClick()) return;
          counted.push((event.target as Element).tagName);
        }}
      >
        <DoctorCardV2 {...(v2Props as any)} variant="stack" />
      </div>,
    );
    return { ...view, counted, seenForwarded };
  };

  it('a tap on the rating is re-dispatched through the name link and counted once', () => {
    const { container, counted, seenForwarded } = countingWrapper();
    const rating = within(container).getAllByText((_c, n) => !!n && n.children.length === 0 && (n.textContent ?? '').includes(ratingText(95)))[0];
    fireEvent.click(rating);
    expect(followed).toHaveLength(1);
    expect(seenForwarded).toEqual([false, true]);
    expect(counted).toHaveLength(1);
    expect(isForwardedProfileClick()).toBe(false);
  });

  /** محمد ۲۰۲۵-۱۱-۲۵: the specialty and its tags are real links again (like the current card). A real link is not re-dispatched,
   *  so the wrapper sees ONE click that is not a forwarded one — and counts it once. Exactly the number the current card's own
   *  links give the same wrapper. */
  it.each([
    ['the specialty', 'متخصص قلب و عروق'],
    ['a tag', 'درد قلب'],
  ])('a tap on %s is its own link: the wrapper sees one plain click and counts it once', (_part, text) => {
    const { container, counted, seenForwarded } = countingWrapper();
    const el = within(container).getAllByText((_c, n) => !!n && n.children.length === 0 && (n.textContent ?? '').includes(text))[0];
    fireEvent.click(el);
    expect(seenForwarded).toEqual([false]);
    expect(counted).toEqual(['A']);
    expect(followed).toEqual([]);
    expect(isForwardedProfileClick()).toBe(false);
  });
});
