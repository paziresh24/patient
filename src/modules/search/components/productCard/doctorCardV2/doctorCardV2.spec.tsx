import { readFileSync } from 'fs';
import { join } from 'path';
import { fireEvent, render, screen } from '@testing-library/react';
import { DOCTOR_CARD_V2_SLUGS, doctorCardV2Variant, readDoctorCardV2Flag } from './config';
import {
  tooltipShift,
  DoctorCardV2,
  cardKind,
  isExpertName,
  mayBeExternal,
  useRisman,
  platformName,
  rismanBridgeLink,
  displayAddress,
  shortAddress,
  lastSeenValue,
  onlineFirstTurn,
  priceAmount,
  ratingText,
  splitTopTitle,
  traitsFromBadges,
} from './doctorCardV2';

jest.mock('next/dynamic', () => ({
  __esModule: true,
  default: (_loader: unknown, opts?: { loading?: () => unknown }) => opts?.loading ?? (() => null),
}));

const BOTH = [
  {
    title: 'ویزیت آنلاین',
    outline: false,
    top_title: '<span>پاسخ: <b>آنلاین و آماده مشاوره</b></span>',
    url: 'https://www.paziresh24.com/factor/v2/dr-a/s1/',
  },
  { title: 'نوبت‌دهی', outline: true, top_title: '<span>اولین نوبت: <b>کمتر از سه ساعت دیگر</b></span>', url: '/dr/dr-a/' },
];

/** 2026-11-15 10:00 Tehran (06:30 UTC) */
const NOW = Date.UTC(2026, 10, 15, 6, 30);

const baseProps = {
  firstTurn: true,
  variant: 'text' as const,
  kind: 'both' as const,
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
  actionButtons: BOTH,
  presence: { resolved: true, presence: { slug: 'dr-a', online: false, last_seen: 'حدود ۴ ساعت پیش آنلاین بوده' } },
};

describe('doctorCardV2 config', () => {
  it('no doctor is on for everyone (private preview only)', () => {
    expect(DOCTOR_CARD_V2_SLUGS).toEqual({});
    expect(doctorCardV2Variant('دکتر-ایوب-صالحی-0')).toBeUndefined();
    expect(doctorCardV2Variant('/dr/دکتر-سیده-لیلا-عمادیان-رضوی-0/')).toBeUndefined();
    expect(doctorCardV2Variant('toString')).toBeUndefined();
    expect(doctorCardV2Variant(undefined)).toBeUndefined();
  });

  it('design state from the card data; unknown shapes keep the current card', () => {
    const office = { title: 'نوبت‌دهی', outline: true, top_title: 'اولین نوبت: فردا', url: '/dr/x/' };
    const clinic = [{ id: 'c1', center_type: 1 }];
    const hospital = [
      { id: 'h1', center_type: 2, name: 'بیمارستان شهید رجایی', city_name: 'تهران' },
      { id: '5532', center_type: 3 },
    ];
    expect(cardKind(BOTH)).toBe('both');
    // live data: «نوبت‌دهی» is filled (outline false) for many doctors too; the expert state comes from the name
    expect(cardKind([BOTH[0], { ...BOTH[1], outline: false }])).toBe('both');
    expect(isExpertName('کارشناس سارا محمدی تغذیه')).toBe(true);
    expect(isExpertName('دکتر ایوب صالحی قلب', 'کارشناس x')).toBe(false);
    expect(isExpertName(undefined, 'کارشناس سارا محمدی')).toBe(true);
    // live: «کارشناس-محمدمهدی-خاتمی» has no prefix in the search item
    expect(isExpertName(' محمدمهدی خاتمی گفتاردرمانی', undefined, 'کارشناس-محمدمهدی-خاتمی')).toBe(true);
    expect(isExpertName(' محمدمهدی خاتمی', undefined, encodeURIComponent('کارشناس-محمدمهدی-خاتمی'))).toBe(true);
    expect(isExpertName('دکتر علی', undefined, 'دکتر-علی-کارشناس')).toBe(false);
    expect(cardKind([BOTH[0]])).toBe('online_only');
    expect(cardKind([office], clinic)).toBe('clinic');
    expect(cardKind([office], hospital)).toBe('hospital');
    expect(cardKind([{ title: 'آدرس و اطلاعات بیشتر', outline: true, url: '/dr/x/' }])).toBe('no_booking');
    expect(cardKind([{ title: 'مشاهده صفحه', url: '/x' }, BOTH[1]])).toBeNull();
    expect(cardKind([{ ...BOTH[0], url: '' }])).toBeNull();
    expect(cardKind(undefined)).toBeNull();
  });

  it('phone booking (risman does not know the doctor) is its own state', () => {
    expect(cardKind([{ title: 'نوبت دهی تلفنی', outline: true, url: '/dr/x/' }])).toBe('phone');
  });

  it('external booking is asked exactly when the current card asks risman', () => {
    expect(mayBeExternal([{ title: 'نوبت دهی تلفنی', outline: true, url: '/x' }])).toBe(true);
    expect(mayBeExternal([{ title: 'نوبت‌دهی', outline: true, top_title: 'اولین نوبت: فردا', url: '/x' }])).toBe(false);
    expect(mayBeExternal(BOTH)).toBe(false);
    // the current card asks whenever the FIRST button is outlined without text above it, whatever the count
    expect(mayBeExternal([{ title: 'ویزیت آنلاین', outline: true, url: '/x' }, BOTH[1]])).toBe(true);
    expect(platformName('نوبت‌دهی در دکترتو')).toBe('دکترتو');
    expect(
      rismanBridgeLink({ doctorId: '7', fullName: 'الف', destination: { url: 'https://doctoreto.com/a', platform: 'doctoreto' } }),
    ).toBe(
      'https://risman-bridge.paziresh24.com/?source=search&provide=page&display_name=الف&uri=https%3A%2F%2Fdoctoreto.com%2Fa&platform=doctoreto&doctor_id=7',
    );
  });

  it('a broken parameter or a failing storage never throws (off), so no page can be broken by the URL', () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    };
    expect(() => readDoctorCardV2Flag('?doctor_card_v2=%E0', storage)).not.toThrow();
    expect(readDoctorCardV2Flag('?doctor_card_v2=%', storage)).toBeNull();
    const full = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => undefined,
    };
    expect(readDoctorCardV2Flag('?doctor_card_v2=1', full)).toBeNull();
  });

  it('?doctor_card_v2= turns the card on for this browser only, and off', () => {
    const store: Record<string, string> = {};
    const storage = {
      getItem: (k: string) => store[k] ?? null,
      setItem: (k: string, v: string) => void (store[k] = v),
      removeItem: (k: string) => void delete store[k],
    };
    expect(readDoctorCardV2Flag('', storage)).toBeNull();
    // «کنار هم» (`icon`, `text`, `=1`) removed 2026-11-22: those show «زیرِ هم»; «3» is still the third design
    expect(readDoctorCardV2Flag('?doctor_card_v2=icon', storage)).toBe('stack');
    expect(readDoctorCardV2Flag('?q=1', storage)).toBe('stack');
    expect(readDoctorCardV2Flag('?doctor_card_v2=1', storage)).toBe('stack');
    expect(readDoctorCardV2Flag('?doctor_card_v2=2', storage)).toBe('stack');
    expect(readDoctorCardV2Flag('?doctor_card_v2=3', storage)).toBe('wide');
    expect(readDoctorCardV2Flag('?doctor_card_v2=text', storage)).toBe('stack');
    store.doctor_card_v2 = 'icon'; // stored before the removal
    expect(readDoctorCardV2Flag('', storage)).toBe('stack');
    expect(readDoctorCardV2Flag('?doctor_card_v2=0', storage)).toBeNull();
  });
});

describe('doctorCardV2 data helpers', () => {
  it('rating is the same number the current card shows', () => {
    expect(ratingText(95)).toBe('۴.۸');
    expect(ratingText(100)).toBe('۵');
    // same as the current card: reviews without a percent show 0
    expect(ratingText(0)).toBe('۰');
    expect(ratingText(undefined)).toBe('');
  });
  it('traits keep the design order and wording', () => {
    expect(traitsFromBadges([{ title: 'کمترین معطلی' }, { title: 'منتخب پذیرش24' }, { title: 'خوش برخورد' }]).map(t => t.text)).toEqual([
      'منتخب پذیرش۲۴',
      'خوش‌برخورد',
      'کمترین معطلی',
    ]);
    // other Paziresh24 badges are kept, with the icon type search sends (Mohammad 2026-11-09: «اونارم در نظر بگیر»)
    expect(traitsFromBadges([{ title: 'فعال شدن نوبت از فردا', icon: 'forbidden-icon' }])).toEqual([
      { text: 'فعال شدن نوبت از فردا', icon: 'closed', known: false, tone: 'neutral', iconOnly: false },
    ]);
    expect(traitsFromBadges([{ title: 'x', icon: null }, { title: '' }])).toEqual([
      { text: 'x', icon: 'star', known: false, tone: 'neutral', iconOnly: false },
    ]);
    // «قبلاً نوبت …» (personal): soft-blue star with its own words; «منتخب»: its own soft-blue rosette — never the same icon
    const t = traitsFromBadges([{ title: 'منتخب پذیرش24' }, { title: 'قبلاً نوبت گرفته‌اید', icon: 'star-icon' }, { title: 'خوش برخورد' }]);
    // Mohammad 2026-11-10: «قبلاً نوبت گرفتید اول باید نشون بده … نه آخرِ کار»
    expect(t.map(x => [x.text, x.icon, x.tone, x.iconOnly])).toEqual([
      ['قبلاً نوبت گرفته‌اید', 'star', 'blue', false],
      ['منتخب پذیرش۲۴', 'award', 'blue', true], // icon only (Mohammad 2026-11-10: «فقط ایکون باشه»), its words in the tooltip
      ['خوش‌برخورد', 'friendly', 'neutral', true],
    ]);
    const icons = t.map(x => x.icon);
    expect(new Set(icons).size).toBe(icons.length);
  });

  it('the personal «قبلاً نوبت» badge shows a star and its text; unknown badges show their icon and text', () => {
    const { container } = render(
      <DoctorCardV2 {...baseProps} variant="text" badges={[{ title: 'قبلا نوبت گرفته‌اید' }, { title: 'فعال شدن نوبت از فردا', icon: 'forbidden-icon' }]} />,
    );
    const row = container.querySelector('[data-trait-row]')!;
    expect(row.textContent).toContain('قبلا نوبت گرفته‌اید');
    expect(row.textContent).toContain('فعال شدن نوبت از فردا');
    expect(row.querySelectorAll('svg').length).toBeGreaterThanOrEqual(3); // rating star + one icon per badge
  });
  it('first-appointment and last-seen texts are shortened like today', () => {
    expect(splitTopTitle(BOTH[1].top_title)).toEqual({ label: 'اولین نوبت: ', value: 'تا ۳ ساعت دیگر' });
    expect(lastSeenValue('حدود ۴ ساعت پیش آنلاین بوده')).toEqual({ label: 'آخرین بازدید: ', value: '۴ ساعت پیش' });
    expect(lastSeenValue(null)).toBeNull();
  });
  it('address: city comma becomes the Persian comma of the design', () => {
    expect(displayAddress('تهران,بلوار مرزداران، از غرب به شرق')).toBe('تهران، بلوار مرزداران، از غرب به شرق');
    expect(displayAddress('تهران، بلوار مرزداران')).toBe('تهران، بلوار مرزداران');
    expect(displayAddress(undefined)).toBe('');
  });
  it('address: never whole — a short piece at a word boundary, the whole one in the tooltip', () => {
    const long = 'تهران، بلوار مرزداران، از غرب به شرق، بعد از خیابان سرسبز، پلاک ۴۲';
    const s = shortAddress(long);
    expect(s.cut).toBe(true);
    expect(s.text.length).toBeLessThanOrEqual(28);
    expect(long.startsWith(s.text)).toBe(true);
    expect(shortAddress('تهران، بلوار مرزداران')).toEqual({ text: 'تهران، بلوار مرزداران', cut: false });
  });
  it('price keeps only the amount', () => {
    expect(priceAmount('ویزیت آنلاین: ۶۱۸٬۰۰۰ تومان')).toBe('۶۱۸٬۰۰۰');
    expect(
      priceAmount(
        <>
          ویزیت آنلاین: <span>618,000</span>
        </>,
      ),
    ).toBe('۶۱۸,۰۰۰');
    expect(priceAmount('')).toBeNull();
  });
});

describe('DoctorCardV2', () => {
  it('text variant (1-الف): name, both specialties, rating, traits as text, keywords, both boxes', () => {
    render(<DoctorCardV2 {...baseProps} />);
    expect(screen.getByText('ایوب صالحی')).toBeInTheDocument();
    expect(screen.getByText('فلوشیپ اقدامات مداخله‌ای قلب بزرگسال')).toBeInTheDocument();
    expect(screen.getByText('متخصص قلب و عروق')).toBeInTheDocument();
    expect(screen.getByText('۴.۸')).toBeInTheDocument();
    expect(screen.getByText('(۵۳۷ نظر)')).toBeInTheDocument();
    expect(screen.getByText('خوش‌برخورد')).toBeInTheDocument();
    expect(screen.getByText('کمترین معطلی')).toBeInTheDocument();
    expect(screen.getByText('آنژیوگرافی')).toBeInTheDocument();
    expect(screen.getByText('ویزیت آنلاین').closest('a')).toHaveAttribute('href', BOTH[0].url);
    expect(screen.getByText('ویزیت حضوری').closest('a')?.getAttribute('href')).toMatch(/^\/dr\/dr-a\/?$/);
    expect(screen.getByText('آماده شروع ویزیت')).toBeInTheDocument();
    expect(screen.queryByText('۴ ساعت پیش')).toBeNull(); // presence is not shown any more (Mohammad 2026-11-13)
    expect(screen.getByText('تا ۳ ساعت دیگر')).toBeInTheDocument();
    expect(screen.getByText('۶۱۸٬۰۰۰')).toBeInTheDocument();
    // no invented data: the design's in-person price and insurance share are not in search data
    expect(screen.queryByText(/سهم بیمه/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'خوش‌برخورد' })).toBeNull();
  });

  it('traits are icons (every variant but text; «زیرِ هم» here, design 1 removed 2026-11-22); a tap shows the name', () => {
    render(<DoctorCardV2 {...baseProps} variant="stack" />);
    expect(screen.queryByText('خوش‌برخورد')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'خوش‌برخورد' }));
    expect(screen.getByText('خوش‌برخورد')).toBeInTheDocument();
    fireEvent.click(document.body);
    expect(screen.queryByText('خوش‌برخورد')).toBeNull();
  });

  it('missing data hides its row instead of inventing it', () => {
    render(
      <DoctorCardV2
        {...baseProps}
        rateCount={0}
        badges={[]}
        keywordTags={{ user_priority_1: [] }}
        address=""
        price=""
        presence={{ resolved: true, presence: null }}
        avatarVerifiedTick={false}
        avatarSrc={undefined}
      />,
    );
    expect(screen.queryByText(/نظر\)/)).toBeNull();
    expect(screen.queryByText('آنژیوگرافی')).toBeNull();
    expect(screen.queryByLabelText('تومان')).toBeNull();
    expect(screen.queryByText('✓')).toBeNull();
  });

  it('both boxes always say «اولین نوبت: …»: «نامشخص» without data, never «…» (no presence wait)', () => {
    const noTimes = [{ ...BOTH[0], top_title: '' }, { ...BOTH[1], top_title: '' }];
    // a time without search's «پاسخ» (too old, or the site's flag hides it) is not shown either
    const { rerender } = render(<DoctorCardV2 {...baseProps} actionButtons={noTimes} consultFreeturn={NOW / 1000 + 600} drawnAt={NOW} presence={{ resolved: false, presence: null }} />);
    const firstTurns = (document.body.textContent?.match(/اولین\s*نوبت:/g) ?? []).length;
    expect(firstTurns).toBe(2);
    expect(screen.getAllByText('نامشخص')).toHaveLength(2);
    expect(screen.queryByText('…')).toBeNull();
    expect(screen.queryByText(/آخرین بازدید|پاسخ/)).toBeNull();
    rerender(<DoctorCardV2 {...baseProps} actionButtons={noTimes} presence={{ resolved: true, presence: null }} />);
    expect(screen.getAllByText('نامشخص')).toHaveLength(2);
  });

  it('Mohammad 2026-11-15: online «اولین نوبت: تا نیم ساعت / ۱ ساعت / ۲ ساعت دیگر», then the hour', () => {
    const at = (minutes: number) => NOW / 1000 + minutes * 60;
    expect(onlineFirstTurn(at(-30), NOW)).toBe('now'); // bookable now (search's real slots)
    expect(onlineFirstTurn(at(4), NOW)).toBe('now');
    expect(onlineFirstTurn(at(10), NOW)).toBe('now'); // «اگر تا ده دقیقه بعد بود» (محمد 2026-11-24: ۱۵ → ۱۰)
    expect(onlineFirstTurn(at(16), NOW)).toBe('تا نیم ساعت دیگر');
    expect(onlineFirstTurn(at(-5 * 60), NOW)).toBeNull(); // too old for «now»: search's own text decides
    expect(onlineFirstTurn(at(20), NOW)).toBe('تا نیم ساعت دیگر');
    expect(onlineFirstTurn(at(30), NOW)).toBe('تا نیم ساعت دیگر');
    expect(onlineFirstTurn(at(45), NOW)).toBe('تا ۱ ساعت دیگر');
    expect(onlineFirstTurn(at(110), NOW)).toBe('تا ۲ ساعت دیگر');
    // NOW = 2026-11-15 10:00 Tehran
    expect(onlineFirstTurn(at(5 * 60), NOW)).toBe('امروز ساعت ۱۵');
    expect(onlineFirstTurn(at(5 * 60 + 30), NOW)).toBe('امروز ساعت ۱۵:۳۰');
    expect(onlineFirstTurn(at(29 * 60), NOW)).toBe('فردا ساعت ۱۵');
    expect(onlineFirstTurn(at(14 * 60 + 30), NOW)).toBe('فردا ساعت ۰:۳۰');
    expect(onlineFirstTurn(at(53 * 60), NOW)).toBe('۲۶ آبان ساعت ۱۵');
    expect(onlineFirstTurn(null, NOW)).toBeNull();
    expect(onlineFirstTurn('', NOW)).toBeNull();
  });

  it('a server-drawn card draws its first text with the server clock (hydration matches), then with the phone clock', () => {
    // react-dom/server needs TextEncoder, which jsdom does not give
    Object.assign(global, { TextEncoder: require('util').TextEncoder, TextDecoder: require('util').TextDecoder });
    const { renderToString } = require('react-dom/server');
    const html = renderToString(<DoctorCardV2 {...baseProps} consultFreeturn={NOW / 1000 + 20 * 60} drawnAt={NOW} />);
    expect(html).toContain('تا نیم ساعت دیگر');
  });

  it('the online box shows «اولین نوبت: …» from the time, whatever presence says; no time ⇒ search\'s own text', () => {
    const later = [{ ...BOTH[0], top_title: '<span>پاسخ: <b>کمتر از سه ساعت دیگر</b></span>' }, BOTH[1]];
    const presence = { resolved: true, presence: { slug: 'x', online: true, last_seen: 'آنلاین در پیام رسان' } };
    // the clock of this phone after the first draw (a server-drawn page first uses `drawnAt`)
    const { rerender } = render(<DoctorCardV2 {...baseProps} actionButtons={later} consultFreeturn={Date.now() / 1000 + 100 * 60} presence={presence} />);
    expect(screen.getByText('تا ۲ ساعت دیگر')).toBeInTheDocument();
    expect((document.body.textContent?.match(/اولین\s*نوبت:/g) ?? []).length).toBe(2);
    expect(screen.queryByText(/آخرین بازدید|آنلاین در پیام رسان|آنلاین و آماده|پاسخ/)).toBeNull();
    rerender(<DoctorCardV2 {...baseProps} actionButtons={later} presence={presence} />);
    expect(screen.getAllByText('تا ۳ ساعت دیگر')).toHaveLength(2); // search's text (in-person box says the same here)
  });

  it('Mohammad 2026-11-19: DR-56 landing cards (cardDesign) show «اولین نوبت: …» too, not «آخرین بازدید»', () => {
    // the phone's clock (no server `drawnAt` on the landing)
    render(<DoctorCardV2 {...baseProps} variant="stack" cardDesign="stack" consultFreeturn={Date.now() / 1000 + 50 * 60} />);
    expect(screen.queryByText(/آخرین بازدید/)).toBeNull();
    expect(screen.getByText('تا ۱ ساعت دیگر')).toBeInTheDocument();
  });

  it('«پاسخ: آنلاین و آماده مشاوره» without a time: only «آماده شروع ویزیت», no label, even when presence says offline', () => {
    render(<DoctorCardV2 {...baseProps} presence={{ resolved: true, presence: { slug: 'x', online: false, last_seen: 'حدود ۴ ساعت پیش آنلاین بوده' } }} />);
    expect(screen.getByText('آماده شروع ویزیت')).toBeInTheDocument();
    expect(screen.queryByText(/آخرین بازدید/)).toBeNull();
    expect(screen.queryByText('۴ ساعت پیش')).toBeNull();
  });

  it('online visit says «متنی» (every doctor has it); «تلفنی» only when the data says the doctor takes calls', () => {
    const { unmount } = render(<DoctorCardV2 {...baseProps} />);
    expect(screen.getByText('متنی')).toBeInTheDocument();
    // Mohammad 2026-11-10: «همه تلفنی ندارن» — 6 of 45 online doctors have no secure_call; search does not send it
    expect(screen.queryByText('تلفنی')).toBeNull();
    expect(screen.queryByText('چت')).toBeNull();
    expect(screen.queryByText('تماس')).toBeNull();
    unmount();
    render(<DoctorCardV2 {...baseProps} phoneCall />);
    expect(screen.getByText('تلفنی')).toBeInTheDocument();
  });


  it('in-person view hides «پاسخ: …» like the current card', () => {
    render(<DoctorCardV2 {...baseProps} inPersonView />);
    expect(screen.queryByText('آماده شروع ویزیت')).toBeNull();
    expect(screen.queryByText('۴ ساعت پیش')).toBeNull();
  });

  it('clicks report the same events as the current card', () => {
    const eventTrigger = jest.fn();
    render(<DoctorCardV2 {...baseProps} eventTrigger={eventTrigger} />);
    fireEvent.click(screen.getByText('ویزیت آنلاین'));
    fireEvent.click(screen.getByText('ویزیت حضوری'));
    fireEvent.click(screen.getByText('ایوب صالحی'));
    expect(eventTrigger.mock.calls).toEqual([
      ['action-button', 'ویزیت آنلاین'],
      ['action-button', 'نوبت‌دهی'],
      ['title', 'ایوب صالحی'],
    ]);
  });

  /** محمد ۲۰۲۵-۱۱-۲۵: «این دوتا که می‌گی خیلی مهمه؛ قبلاً آدرسش چی بوده الانم به نظرم همون باید باشه» — the two
   *  specialty texts of today's card were links to the doctor's own profile (`subTitle`, `linkTagsOfExpertise`). The new
   *  card drew them as plain text, so the full rollout would have taken those links off the page. They are links again:
   *  the same address the name link carries and the same event (`subTitle`); the text, the chips row and its scroll do not change. */
  describe('Mohammad 2026-11-25: the specialty texts link to the profile again, like the current card', () => {
    // next/link renders the href without the trailing slash (/dr/dr-a/ → /dr/dr-a)
    const PROFILE_HREF = '/dr/dr-a/';
    const profileLinks = (container: HTMLElement) =>
      ([...container.querySelectorAll('a[href]')] as HTMLAnchorElement[]).filter(
        (a) => (a.getAttribute('href') ?? '').replace(/\/+$/, '') === PROFILE_HREF.replace(/\/+$/, ''),
      );
    const linkOf = (container: HTMLElement, text: string) =>
      profileLinks(container).find((a) => (a.textContent ?? '').trim() === text);

    it('every specialty under the name is a link to the doctor profile (no rel, no new tab)', () => {
      const { container } = render(<DoctorCardV2 {...baseProps} />);
      const first = linkOf(container, 'فلوشیپ اقدامات مداخله‌ای قلب بزرگسال');
      const second = linkOf(container, 'متخصص قلب و عروق');
      expect(first).toBeDefined();
      expect(second).toBeDefined();
      for (const a of [first!, second!]) {
        expect(a.getAttribute('href')?.replace(/\/+$/, '')).toBe('/dr/dr-a');
        expect(a.getAttribute('rel')).toBeNull();
        expect(a.getAttribute('target')).toBeNull();
      }
      // the same two texts, once each
      expect(screen.getAllByText('فلوشیپ اقدامات مداخله‌ای قلب بزرگسال')).toHaveLength(1);
      expect(screen.getAllByText('متخصص قلب و عروق')).toHaveLength(1);
    });

    it('a single specialty is a link too', () => {
      const { container } = render(<DoctorCardV2 {...baseProps} subTitle="متخصص قلب و عروق" />);
      const a = linkOf(container, 'متخصص قلب و عروق');
      expect(a).toBeDefined();
      expect(a!.getAttribute('href')?.replace(/\/+$/, '')).toBe('/dr/dr-a');
    });

    it('every keyword chip is a link to the doctor profile, and keeps its chip class', () => {
      const { container } = render(<DoctorCardV2 {...baseProps} />);
      for (const keyword of baseProps.keywordTags.user_priority_1) {
        const a = linkOf(container, keyword);
        expect(a).toBeDefined();
        expect(a!.getAttribute('href')?.replace(/\/+$/, '')).toBe('/dr/dr-a');
        expect(a!.className).toContain('rounded-md');
        expect(a!.className).toContain('shrink-0');
      }
    });

    it('a tap on a specialty or a tag sends ONE click event, named as the current card did', () => {
      const eventTrigger = jest.fn();
      const { container } = render(<DoctorCardV2 {...baseProps} eventTrigger={eventTrigger} />);
      fireEvent.click(linkOf(container, 'متخصص قلب و عروق')!);
      expect(eventTrigger.mock.calls).toEqual([['subTitle', 'متخصص قلب و عروق']]);
      eventTrigger.mockClear();
      fireEvent.click(linkOf(container, 'آنژیوگرافی')!);
      // the current card's tags (`linkTagsOfExpertise`) sent `subTitle` too — same name, so the series does not split
      expect(eventTrigger.mock.calls).toEqual([['subTitle', 'آنژیوگرافی']]);
    });

    it('the specialty row and the chips row keep the same markup (scroll row, separator dot, chip classes)', () => {
      const { container } = render(<DoctorCardV2 {...baseProps} />);
      // the two specialty links sit in the same horizontally scrolling row, in order, with the «•» between them
      const first = linkOf(container, 'فلوشیپ اقدامات مداخله‌ای قلب بزرگسال')!;
      const second = linkOf(container, 'متخصص قلب و عروق')!;
      const row = first.parentElement!;
      expect(row).toBe(second.parentElement);
      expect(row.className).toContain('overflow-x-auto');
      expect([...row.children].map((c) => c.textContent?.trim())).toEqual([
        'فلوشیپ اقدامات مداخله‌ای قلب بزرگسال',
        '•',
        'متخصص قلب و عروق',
      ]);
      // the separator is still a plain span, the row's text size/colour classes are the old ones
      expect(row.children[1].tagName).toBe('SPAN');
      expect(row.className).toContain('text-[11.5px]');
      expect(row.className).toContain('text-[#45556c]');
      // the chips are still separate, non-wrapping chips of the same size
      const chips = baseProps.keywordTags.user_priority_1.map((k) => linkOf(container, k)!);
      expect(new Set(chips.map((c) => c.parentElement)).size).toBe(1);
      for (const c of chips) {
        expect(c.className).toContain('shrink-0');
        expect(c.className).toContain('rounded-md');
        expect(c.className).toContain('text-[10px]');
      }
      // a specialty link inherits nothing that would restyle it (no underline class)
      expect(first.getAttribute('class')).toBeNull(); // the first specialty had no class before either
      expect(second.className).toBe('text-[#62748e] shrink-0');
    });

    it('without a profile the specialty texts and chips stay plain text (no empty link)', () => {
      const { container } = render(<DoctorCardV2 {...baseProps} url={undefined} slug={undefined} />);
      for (const text of ['فلوشیپ اقدامات مداخله‌ای قلب بزرگسال', 'متخصص قلب و عروق', ...baseProps.keywordTags.user_priority_1]) {
        const el = screen.getByText(text);
        expect(el.closest('a')).toBeNull();
      }
    });
  });
});

describe('DoctorCardV2 states', () => {
  const office = { title: 'نوبت‌دهی', outline: true, top_title: '<span>اولین نوبت: <b>فردا ۹ صبح</b></span>', url: '/dr/dr-a/' };

  it('state 2 (online only): one online box with price, no in-person box', () => {
    render(<DoctorCardV2 {...baseProps} kind="online_only" actionButtons={[BOTH[0]]} />);
    expect(screen.getByText('ویزیت آنلاین').closest('a')).toHaveAttribute('href', BOTH[0].url);
    expect(screen.queryByText('ویزیت حضوری')).toBeNull();
    expect(screen.getByText('۶۱۸٬۰۰۰')).toBeInTheDocument();
  });

  it('clinic page (flatBoxes): the in-person box has no background, search keeps it (owner 2026-11-17)', () => {
    const { unmount } = render(<DoctorCardV2 {...baseProps} variant="side" kind="clinic" actionButtons={[office]} flatBoxes />);
    expect(screen.getByText('ویزیت حضوری').closest('a')!.className).not.toMatch(/bg-\[#f8fafcb3\]/);
    unmount();
    render(<DoctorCardV2 {...baseProps} variant="side" kind="clinic" actionButtons={[office]} />);
    expect(screen.getByText('ویزیت حضوری').closest('a')!.className).toMatch(/bg-\[#f8fafcb3\]/);
  });

  it('state 3 (clinic): in-person box with first turn and address; no price without data', () => {
    render(<DoctorCardV2 {...baseProps} kind="clinic" actionButtons={[office]} />);
    expect(screen.getByText('ویزیت حضوری')).toBeInTheDocument();
    expect(screen.getByText('فردا ۹ صبح')).toBeInTheDocument();
    expect(screen.queryByText('ویزیت آنلاین')).toBeNull();
    expect(screen.queryByLabelText('تومان')).toBeNull();
  });

  it('in-person price row appears only in the price preview, from its sample values', () => {
    render(<DoctorCardV2 {...baseProps} kind="clinic" actionButtons={[office]} pricePreview viewerIns={{ base: 'tamin', supp: 'none' }} />);
    expect(screen.getAllByLabelText('تومان').length).toBeGreaterThan(0);
    expect(screen.queryByText(/تومان/)).toBeNull();
  });

  it('every discounted price has the «i», right of the struck price (single box, design 1 and design 2)', () => {
    const cases = [
      <DoctorCardV2 key="c" {...baseProps} kind="clinic" actionButtons={[office]} pricePreview viewerIns={{ base: 'tamin', supp: 'none' }} />,
      <DoctorCardV2 key="i" {...baseProps} variant="text" pricePreview viewerIns={{ base: 'tamin', supp: 'none' }} />,
      <DoctorCardV2 key="s" {...baseProps} variant="stack" pricePreview viewerIns={{ base: 'tamin', supp: 'none' }} />,
    ];
    for (const card of cases) {
      const { container, unmount } = render(card);
      const struck = container.querySelector('s')!;
      expect(struck).not.toBeNull();
      // RTL: the element before it in the row is drawn on its right
      expect(struck.previousElementSibling?.getAttribute('aria-label')).toBe('جزئیات کسر بیمه');
      fireEvent.click(screen.getByLabelText('جزئیات کسر بیمه'));
      expect(screen.getByText('سهم بیمه:')).toBeInTheDocument();
      unmount();
    }
  });

  // محمد 2026-11-16: «لطفا ادرس رو همونی که سرچ میفرسته بزن» — a hospital-only doctor shows search's own address, exactly
  // like an office card (the design's «hospital name as address» guessed from center_type=2 is gone).
  it('state 4 (hospital): the address is the one search sends, the card is identical to an office card', () => {
    const props = {
      ...baseProps,
      address: 'بیمارستان شهید فقیهی شیراز|شیراز,شیراز - خیابان زند',
      actionButtons: [office],
      centers: [{ id: 'h', center_type: 2, name: 'بیمارستان شهید رجایی', city_name: 'تهران' }],
    };
    const { container, unmount } = render(<DoctorCardV2 {...props} kind="hospital" />);
    const strip = (html: string) => html.replace(/data-doctor-card-v2-kind="[a-z_]+"/, '');
    const hospitalHtml = strip(container.innerHTML);
    expect(screen.getByText('ویزیت حضوری')).toBeInTheDocument();
    expect(screen.queryByText('تهران، بیمارستان شهید رجایی')).toBeNull();
    unmount();
    const office_ = render(<DoctorCardV2 {...props} kind="clinic" />);
    expect(hospitalHtml).toBe(strip(office_.container.innerHTML));
  });

  it('state 5 (external): profile box and the platform box with the bridge link', () => {
    const external = {
      doctorId: '7',
      fullName: 'ایوب صالحی',
      destination: {
        'url': 'https://doctoreto.com/a',
        'platform': 'doctoreto',
        'btn-text': 'نوبت‌دهی در دکترتو',
        'first-appointment': 'امروز',
      },
    };
    render(
      <DoctorCardV2
        {...baseProps}
        kind="external"
        actionButtons={[{ title: 'نوبت دهی تلفنی', outline: true, url: '/dr/dr-a/' }]}
        external={external}
      />,
    );
    // preview card: unchanged (the 11-16 same-tab fix is for the live card only)
    expect(screen.getByText('مشاهده صفحه').closest('a')).toHaveAttribute('href', 'https://paziresh24.com/dr/dr-a');
    expect(screen.getByText('مشاهده صفحه').closest('a')).toHaveAttribute('target', '_blank');
    expect(screen.queryByText(/نوبت اینترنتی ندارد/)).toBeNull();
    expect(screen.getByText('نوبت‌دهی در دکترتو').closest('a')?.getAttribute('href')).toContain('risman-bridge.paziresh24.com');
    // owner 2026-11-09: under the platform only «اولین نوبت»; the other texts are gone
    expect(screen.getByText('امروز')).toBeInTheDocument();
    expect(screen.queryByText(/سامانه دکترتو|انتقال به وب‌سایت خارجی|بیوگرافی و نظرات بیماران/)).toBeNull();
  });

  it('phone booking shows the «more info» box (owner: it will go away), with the card own link; no sample price', () => {
    const phone = [{ title: 'نوبت دهی تلفنی', outline: true, url: '/dr/dr-a/' }];
    const { container } = render(<DoctorCardV2 {...baseProps} kind="phone" actionButtons={phone} pricePreview />);
    expect(screen.getByText('آدرس و اطلاعات بیشتر')).toBeInTheDocument();
    expect(screen.getByText('تلفن و ساعت کاری')).toBeInTheDocument();
    expect(screen.queryByText('ویزیت حضوری')).toBeNull();
    expect(container.querySelector('a[href^="/dr/dr-a"]')).not.toBeNull();
    expect(container.querySelector('.vpp-box')).toBeNull();
    expect(screen.queryByLabelText('تومان')).toBeNull();
  });

  it('design 2 (stack): online and in-person are two separate full-width boxes, online first; «پاسخ: …» under the title', () => {
    const { container } = render(<DoctorCardV2 {...baseProps} variant="stack" />);
    const boxes = Array.from(container.querySelectorAll('a.block.rounded-lg')).map(a => a.textContent ?? '');
    expect(boxes).toHaveLength(2);
    expect(boxes[0]).toContain('ویزیت آنلاین');
    // RTL: the first child of the second row sits on the right, under the title
    const row2 = container.querySelector('a.block.rounded-lg')!.children[1];
    expect(row2.firstElementChild!.textContent).toContain('آماده شروع ویزیت');
    expect(row2.lastElementChild!.textContent).toContain('متنی');
    expect(boxes[1]).toContain('ویزیت حضوری');
    expect(container.querySelector('.grid-cols-2')).toBeNull();
  });

  it('design 2/3 (stack, wide): online and in-person boxes stacked, on desktop too (square card, two per row)', () => {
    for (const variant of ['stack', 'wide'] as const) {
      const { container, unmount } = render(<DoctorCardV2 {...baseProps} variant={variant} />);
      expect(container.querySelector('.grid-cols-2:not(.md\\:grid-cols-1)')).toBeNull();
      expect(container.querySelector('.md\\:w-\\[430px\\], .md\\:w-\\[340px\\]')).toBeNull();
      const boxes = Array.from(container.querySelectorAll('a.block.rounded-lg')).map(a => a.textContent ?? '');
      expect(boxes.length).toBeGreaterThanOrEqual(2);
      expect(boxes[0]).toContain('ویزیت آنلاین');
      unmount();
    }
  });

  it('design 1 keeps online and in-person side by side on desktop too; no side booking column any more', () => {
    const { container } = render(<DoctorCardV2 {...baseProps} variant="text" />);
    expect(container.querySelector('.grid-cols-2')?.className).not.toContain('md:grid-cols-1');
    expect(container.querySelector('.md\\:w-\\[430px\\], .md\\:w-\\[340px\\]')).toBeNull();
  });

  it('state 6 (no booking): one info box', () => {
    render(
      <DoctorCardV2
        {...baseProps}
        kind="no_booking"
        actionButtons={[{ title: 'آدرس و اطلاعات بیشتر', outline: true, url: '/dr/dr-a/' }]}
      />,
    );
    expect(screen.getByText('آدرس و اطلاعات بیشتر')).toBeInTheDocument();
    expect(screen.getByText('تلفن و ساعت کاری')).toBeInTheDocument();
  });

  // محمد 2026-11-16: «این کار زشت … که کارشناس گذاشتیم جمع کنیم» — the card shows the name exactly as search sends it;
  // the expert state only colours the boxes, it never adds text to the name.
  it('state 7 (expert): both boxes, the name exactly as given (no «(کارشناس)» suffix)', () => {
    render(
      <DoctorCardV2
        {...baseProps}
        kind="expert_both"
        avatarAltText="کارشناس سارا محمدی تغذیه"
        actionButtons={[BOTH[0], { ...BOTH[1], outline: false }]}
      />,
    );
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('ایوب صالحی');
    expect(screen.queryByText(/\(کارشناس\)/)).toBeNull();
    expect(screen.getByText('ویزیت حضوری')).toBeInTheDocument();
  });

  it('while risman answers the boxes keep their place', () => {
    const { container } = render(
      <DoctorCardV2
        {...baseProps}
        kind="no_booking"
        boxesLoading
        actionButtons={[{ title: 'نوبت دهی تلفنی', outline: true, url: '/x' }]}
      />,
    );
    expect(container.querySelector('.animate-pulse')).not.toBeNull();
    expect(screen.queryByText('آدرس و اطلاعات بیشتر')).toBeNull();
  });

  it('DR-56 landing (cardDesign) loads the same full photo URL as every other card (owner 2026-11-22)', () => {
    const pic = 'https://pic.paziresh24.com/api/image/14268349';
    const { container } = render(<DoctorCardV2 {...baseProps} variant="stack" cardDesign="stack" avatarSrc={pic} />);
    expect(container.querySelector('img')?.getAttribute('src')).toBe(pic);
  });

  it('a search placeholder photo shows the grey avatar', () => {
    const { container } = render(<DoctorCardV2 {...baseProps} avatarSrc="https://www.paziresh24.com/images/noimage.png" />);
    expect(container.querySelector('img')).toBeNull();
  });
});

describe('useRisman', () => {
  const Probe = ({ enabled, onRender }: { enabled: boolean; onRender: () => void }) => {
    onRender();
    useRisman('id-1', enabled);
    return null;
  };

  it('off (every card of every other user): no request and no extra render', async () => {
    const fetchSpy = jest.fn();
    (global as unknown as { fetch: unknown }).fetch = fetchSpy;
    const onRender = jest.fn();
    render(<Probe enabled={false} onRender={onRender} />);
    await new Promise(r => setTimeout(r, 20));
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(onRender).toHaveBeenCalledTimes(1);
  });

  it('on, but not on a paziresh24 host (the current card asks only there): no request', async () => {
    const fetchSpy = jest.fn();
    (global as unknown as { fetch: unknown }).fetch = fetchSpy;
    render(<Probe enabled onRender={() => undefined} />);
    await new Promise(r => setTimeout(r, 20));
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe('tailwind variants', () => {
  it('no max-[…] variant: this repo has a raw «pwa» screen, so Tailwind 3 never generates max-* (use [@media(max-width:…)])', () => {
    const src = readFileSync(join(__dirname, 'doctorCardV2.tsx'), 'utf8');
    expect(src).not.toMatch(/\smax-\[\d+px\]:/);
    expect(src).toMatch(/\[@media\(max-width:359px\)\]:hidden/);
  });
});

describe('address tooltip', () => {
  it('a tap on the short address opens the whole address and does not follow the box link', () => {
    const long = 'تهران، بلوار مرزداران، از غرب به شرق، بعد از خیابان سرسبز، پلاک ۴۲';
    render(<DoctorCardV2 {...baseProps} address={long} />);
    expect(screen.queryByText(long)).toBeNull();
    const row = screen.getByRole('button', { name: `آدرس کامل: ${long}` });
    // fireEvent returns false when the handler called preventDefault (the box link is not followed)
    expect(fireEvent.click(row)).toBe(false);
    expect(screen.getByText(long)).toBeInTheDocument();
  });

  it('keyboard: Enter opens it; a press outside closes it (iOS sends no document click for a plain tap)', () => {
    const long = 'تهران، بلوار مرزداران، از غرب به شرق، بعد از خیابان سرسبز، پلاک ۴۲';
    render(<DoctorCardV2 {...baseProps} address={long} />);
    const row = screen.getByRole('button', { name: `آدرس کامل: ${long}` });
    fireEvent.keyDown(row, { key: 'Enter' });
    expect(screen.getByText(long)).toBeInTheDocument();
    // a press inside the tooltip keeps it
    fireEvent.pointerDown(screen.getByText(long));
    expect(screen.getByText(long)).toBeInTheDocument();
    fireEvent.pointerDown(document.body);
    expect(screen.queryByText(long)).toBeNull();
  });
});

describe('specialties', () => {
  it('every specialty is shown (three in a row), not only the first two', () => {
    render(<DoctorCardV2 {...baseProps} subTitle="متخصص قلب و عروق, فلوشیپ اکو, فلوشیپ آنژیوپلاستی" />);
    for (const s of ['متخصص قلب و عروق', 'فلوشیپ اکو', 'فلوشیپ آنژیوپلاستی']) expect(screen.getByText(s)).toBeInTheDocument();
  });

  it('a specialty repeated in the data is shown once', () => {
    render(<DoctorCardV2 {...baseProps} subTitle="فوق تخصص آلرژی, فوق تخصص آلرژی, متخصص کودکان" />);
    expect(screen.getAllByText('فوق تخصص آلرژی')).toHaveLength(1);
  });
});

describe('round 7 (2026-11-09)', () => {
  it('the doctor name is the one headline: heavier than every price, and no longer black (900)', () => {
    const { container } = render(<DoctorCardV2 {...baseProps} />);
    expect(container.querySelectorAll('.font-black')).toHaveLength(0);
    expect(container.querySelector('h2')?.className).toContain('font-extrabold');
    const prices = Array.from(container.querySelectorAll('span')).filter(el => /^[۰-۹٬,]+$/.test(el.textContent ?? ''));
    expect(prices.length).toBeGreaterThan(0);
    prices.forEach(el => expect(el.className).not.toMatch(/font-(extrabold|black)/));
  });

  it('address: only the «…» opens the full-address tooltip; the text itself is not a tooltip trigger', () => {
    const long = 'تهران، خیابان ولیعصر، بالاتر از پارک ساعی، کوچه‌ی نهم، ساختمان پزشکان، طبقه‌ی سوم، واحد ۱۲';
    const { container } = render(<DoctorCardV2 {...baseProps} address={long} />);
    const more = container.querySelector('[data-address-more]');
    expect(more?.getAttribute('data-card-tip')).toBe('');
    expect(more?.getAttribute('role')).toBe('button');
    const text = more?.parentElement;
    expect(text?.hasAttribute('data-card-tip')).toBe(false);
    expect(text?.getAttribute('role')).toBeNull();
  });

  it('a trait tooltip is centred on its icon, pushed inside the row near an edge', () => {
    expect(tooltipShift(150, 300)).toBe('-50%');
    expect(tooltipShift(20, 300)).toBe('-14px');
    expect(tooltipShift(290, 300)).toBe('calc(-100% + 4px)');
  });
});
