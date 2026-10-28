import { isPersonal, isPsychologist, isRecommended, pickCards, samePath } from './landingPick';

const badge = (title: string) => ({ title });

describe('DR-56 rows — which cards qualify', () => {
  it('reads «منتخب پذیرش24» and the personal badge/flag from the card itself', () => {
    expect(isRecommended({ badges: [badge('منتخب پذیرش24')] })).toBe(true);
    expect(isRecommended({ badges: [badge('خوش برخورد')] })).toBe(false);
    expect(isRecommended({ badges: null })).toBe(false);
    expect(isPersonal({ booked_before: true })).toBe(true);
    expect(isPersonal({ badges: [badge('قبلاً نوبت گرفته‌اید')] })).toBe(true);
    expect(isPersonal({ badges: [badge('منتخب پذیرش24')] })).toBe(false);
  });

  it('keeps a speech therapist out of the psychologists (the psychology group lists them, live Tehran)', () => {
    expect(isPsychologist({ display_expertise: 'کارشناس ارشد روانشناسی بالینی' })).toBe(true);
    expect(isPsychologist({ display_expertise: 'کارشناس مشاوره' })).toBe(true);
    expect(isPsychologist({ display_expertise: 'کارشناس گفتاردرمانی, کارشناس کاردرمانی, کارشناس روانشناسی' })).toBe(false);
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
