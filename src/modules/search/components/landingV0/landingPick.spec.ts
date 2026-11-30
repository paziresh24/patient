import {
  cardActions,
  cardAddress,
  firstAddress,
  isPersonal,
  isPsychologist,
  pickCards,
  qualifies,
  rankCenters,
  samePath,
  shownBadges,
  thinRatingNotFirst,
  viewsOf,
} from './landingPick';

const badge = (title: string) => ({ title });

describe('DR-56 rows — which cards qualify', () => {
  it('reads the personal badge/flag and qualifies GP/psychologist regardless of removed منتخب badge', () => {
    expect(isPersonal({ booked_before: true })).toBe(true);
    expect(isPersonal({ badges: [badge('قبلاً نوبت گرفته‌اید')] })).toBe(true);
    expect(isPersonal({ badges: [badge('منتخب پذیرش24')] })).toBe(false);
    expect(qualifies({ display_expertise: 'پزشک عمومی', badges: [] }, 'gp')).toBe(true);
    expect(qualifies({ display_expertise: 'متخصص قلب', badges: [badge('منتخب پذیرش24')] }, 'gp')).toBe(false);
    expect(qualifies({ display_expertise: 'کارشناس مشاوره', badges: [] }, 'psychologist')).toBe(true);
  });

  it('keeps a speech therapist out of the psychologists (the psychology group lists them, live Tehran)', () => {
    expect(isPsychologist({ display_expertise: 'کارشناس ارشد روانشناسی بالینی' })).toBe(true);
    expect(isPsychologist({ display_expertise: 'کارشناس مشاوره' })).toBe(true);
    expect(isPsychologist({ display_expertise: 'کارشناس گفتاردرمانی, کارشناس کاردرمانی, کارشناس روانشناسی' })).toBe(false);
  });
});

describe('DR-56 rows — one doctor, one place', () => {
  it('counts a doctor once whatever centre id the card has (the profile is the doctor)', () => {
    const seen = new Set<string>();
    const first = pickCards([{ id: 'a-center1', url: '/dr/ali/' }], { size: 5, seen });
    const second = pickCards(
      [
        { id: 'a-center2', url: 'https://www.paziresh24.com/dr/ali/?x=1' },
        { id: 'b', url: '/dr/bahar/' },
      ],
      { size: 5, seen },
    );
    expect(first.map(c => c.id)).toEqual(['a-center1']);
    expect(second.map(c => c.id)).toEqual(['b']);
  });
});

describe('DR-56 rows — what a row shows', () => {
  const cards = [
    { id: '1', display_expertise: 'پزشک عمومی' },
    { id: '2', display_expertise: 'پزشک عمومی' },
    { id: '3', display_expertise: 'متخصص قلب' },
    { id: '4', display_expertise: 'متخصص پوست' },
  ];

  it('never repeats a doctor an earlier row already showed', () => {
    const seen = new Set<string>();
    const first = pickCards(cards.slice(0, 2), { size: 8, seen });
    const second = pickCards(cards, { size: 8, seen });
    expect(first.map(c => c.id)).toEqual(['1', '2']);
    expect(second.map(c => c.id)).toEqual(['3', '4']);
  });

  it('keeps one doctor per specialty in a diverse row (live: the quality rows opened with three GPs)', () => {
    expect(pickCards(cards, { size: 8, seen: new Set(), diverse: true }).map(c => c.id)).toEqual(['1', '3', '4']);
  });

  it('stops at the row size and skips cards without an id', () => {
    expect(pickCards([{}, ...cards], { size: 2, seen: new Set() }).map(c => c.id)).toEqual(['1', '2']);
  });
});

describe('DR-56 — which link of a card was clicked', () => {
  it('treats the encoded, raw, absolute and slash-less forms of a profile link as the same', () => {
    const raw = '/dr/دکتر-شکیبا-کلاه-دوز/';
    expect(samePath(encodeURI(raw), raw)).toBe(true);
    expect(samePath('https://www.paziresh24.com' + encodeURI(raw), raw.slice(0, -1))).toBe(true);
    expect(samePath('/booking/x/', raw)).toBe(false);
    expect(samePath('%E0%A4%A', '%E0%A4%A')).toBe(true);
  });
});

describe('DR-56 — card buttons, badges and centres', () => {
  const online = { title: 'ویزیت آنلاین', url: '/factor/v2/x', outline: false };
  const booking = { title: 'نوبت‌دهی', url: '/dr/x/', outline: true };
  it('puts the online visit first and filled, the booking hollow beside it, on both landings (owner, 2026-10-29)', () => {
    const rest = { ...booking, title: 'دریافت نوبت', outline: true };
    expect(
      cardActions([
        { ...booking, outline: false },
        { ...online, outline: false },
      ]),
    ).toEqual([{ ...online, outline: false }, rest]);
    expect(cardActions([online, booking])).toEqual([{ ...online, outline: false }, rest]);
  });
  it('makes every button hollow for the hollow-button group, order and labels unchanged', () => {
    expect(cardActions([online, booking], true).map(a => [a.title, a.outline])).toEqual([
      ['ویزیت آنلاین', true],
      ['دریافت نوبت', true],
    ]);
    expect(cardActions([booking], true).map(a => a.outline)).toEqual([true]);
  });
  it('fills the one button a doctor has, and calls booking «دریافت نوبت»', () => {
    expect(cardActions([booking])).toEqual([{ ...booking, title: 'دریافت نوبت', outline: false }]);
    expect(cardActions([online])).toEqual([{ ...online, outline: false }]);
    expect(cardActions(undefined)).toEqual([]);
  });
  it('drops the removed «منتخب پذیرش» badge even before backend cache clears', () => {
    expect(shownBadges([{ title: 'منتخب پذیرش24' }, { title: 'خوش برخورد' }]).map(b => b.title)).toEqual(['خوش برخورد']);
    expect(shownBadges(null, ['x'])).toEqual([]);
  });
  it('reads visits as the API writes them and keeps the most visited hospitals and clinics, no offices', () => {
    expect([viewsOf('981'), viewsOf('3K'), viewsOf('1204K'), viewsOf('1.2M'), viewsOf(undefined)]).toEqual([
      981, 3000, 1204000, 1200000, 0,
    ]);
    const ranked = rankCenters(
      [
        { title: 'مطب دکتر الف', view: '3K' },
        { title: 'بیمارستان ب', view: '50K' },
        { title: 'ویزیت آنلاین پذیرش24', view: '900K' },
        { title: 'کلینیک ج', view: '1204K' },
      ],
      8,
    );
    expect(ranked.map(c => c.title)).toEqual(['کلینیک ج', 'بیمارستان ب']);
  });
});

describe('DR-56 — centre addresses (UX review 2026-10-29)', () => {
  it("reads a doctor's «city,address» once, without the city twice", () => {
    expect(cardAddress('تهران,تهران، محله سنگلج، خیابان وحدت')).toBe('تهران، محله سنگلج، خیابان وحدت');
    expect(cardAddress('مشهد,خیابان احمدآباد|تهران,ونک')).toBe('مشهد، خیابان احمدآباد');
    expect(cardAddress('خیابان ولی عصر')).toBe('خیابان ولی عصر');
    expect(cardAddress('')).toBe('');
    // on that city's own landing the line starts with the part of town
    expect(cardAddress('تهران,تهران، محله سنگلج، خیابان وحدت', 'تهران')).toBe('محله سنگلج، خیابان وحدت');
    expect(cardAddress('مشهد,خیابان احمدآباد', 'تهران')).toBe('مشهد، خیابان احمدآباد');
    // a neighbourhood whose name starts with the city's stays whole (review 2026-10-30)
    expect(cardAddress('تهران,تهرانپارس، خیابان ۱۹۶', 'تهران')).toBe('تهرانپارس، خیابان ۱۹۶');
    expect(cardAddress('تهران,تهران', 'تهران')).toBe('');
  });

  it('shows the first address, not the raw «|»-joined field', () => {
    expect(firstAddress('|خیابان ولی عصر (عج)، بالاتر از میدان ونک')).toBe('خیابان ولی عصر (عج)، بالاتر از میدان ونک');
    expect(firstAddress('خیابان الف|خیابان ب')).toBe('خیابان الف');
    expect(firstAddress(' | ')).toBe('');
    expect(firstAddress(undefined)).toBe('');
  });
});

describe('DR-56 — a thin rating never leads a quality row (owner, 2026-10-31)', () => {
  const card = (id: string, rates_count?: unknown) => ({ id, ...(rates_count === undefined ? {} : { rates_count }) });
  const ids = (cards: { id?: string }[]) => cards.map(c => c.id);

  it('moves the first doctor with at least three reviews to the front, the rest in the API order', () => {
    expect(ids(thinRatingNotFirst([card('a', 1), card('b', 0), card('c', 420), card('d', 2), card('e', 30)]))).toEqual([
      'c',
      'a',
      'b',
      'd',
      'e',
    ]);
  });

  it('counts a missing or unreadable review count as thin, and reads a numeric string', () => {
    expect(ids(thinRatingNotFirst([card('a'), card('b', 'x'), card('c', '12')]))).toEqual(['c', 'a', 'b']);
  });

  it('leaves a row alone when its first doctor already has three reviews, or when nobody has', () => {
    expect(ids(thinRatingNotFirst([card('a', 3), card('b', 1), card('c', 50)]))).toEqual(['a', 'b', 'c']);
    expect(ids(thinRatingNotFirst([card('a', 1), card('b', 2)]))).toEqual(['a', 'b']);
    expect(thinRatingNotFirst([])).toEqual([]);
  });

  it('drops nobody and does not change the list it was given', () => {
    const list = [card('a', 1), card('b', 9)];
    const out = thinRatingNotFirst(list);
    expect(out).toHaveLength(2);
    expect(ids(list)).toEqual(['a', 'b']);
  });
});
