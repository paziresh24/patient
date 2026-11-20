import { cardKey } from './landingPick';
import { blendCards, blendScore, onlineNowQualifies, onlineNowRow, randomRowTitle, specialtyKey } from './landingMeasures';

const now = 1_800_000_000;
const card = (id: string, satisfaction: number, rates_count: number, inHours: number | null, online = true) => ({
  id,
  satisfaction,
  rates_count,
  consult_active_booking: online,
  consult_freeturn: inHours === null ? undefined : now + inHours * 3600,
});

describe('DR-56 v0m: the first row, soonest online visit blended with quality (owner 2026-11-17)', () => {
  it('a long record beats a few perfect ratings at the same time', () => {
    const order = blendCards([card('few', 100, 5, 0), card('many', 99, 1416, 0)] as never, now).map(c => c.id);
    expect(order).toEqual(['many', 'few']);
  });

  it('waiting costs two points an hour: free now beats slightly better in three hours, not much better in half an hour', () => {
    expect(blendCards([card('later', 99, 1000, 3), card('now', 96, 1000, 0)] as never, now).map(c => c.id)).toEqual(['now', 'later']);
    expect(blendCards([card('soon', 99, 1000, 0.5), card('now', 96, 1000, 0)] as never, now).map(c => c.id)).toEqual(['soon', 'now']);
  });

  it('a doctor without online visits goes last, and ties keep the search order', () => {
    const order = blendCards(
      [card('office', 100, 900, 0, false), card('a', 98, 500, 0), card('b', 98, 500, 0)] as never,
      now,
    ).map(c => c.id);
    expect(order).toEqual(['a', 'b', 'office']);
  });

  it('a past or missing free time is read as now / as twelve hours', () => {
    expect(blendScore(card('past', 90, 50, -2) as never, now)).toBeCloseTo(90);
    expect(blendScore(card('none', 90, 50, null) as never, now)).toBeCloseTo(90 - 24);
  });
});

describe('DR-56 v0m, tenth round', () => {
  it('the random row reads «درمانگران <specialty> در <city>»', () => {
    expect(randomRowTitle('مغز و اعصاب', 'تهران', false)).toBe('درمانگران مغز و اعصاب در تهران');
    expect(randomRowTitle('مغز و اعصاب', '', false)).toBe('درمانگران مغز و اعصاب');
    // all Iran online: no city, and no «آنلاین» of our own
    expect(randomRowTitle('مغز و اعصاب', '', true)).toBe('درمانگران مغز و اعصاب');
  });

  it('«online now» keeps only doctors free online within 30 minutes with 50+ ratings and 95%+ satisfaction', () => {
    const ok = card('ok', 96, 60, 0.25);
    expect(onlineNowQualifies(ok as never, now)).toBe(true);
    expect(onlineNowQualifies(card('late', 99, 500, 1) as never, now)).toBe(false);
    expect(onlineNowQualifies(card('few', 99, 20, 0) as never, now)).toBe(false);
    expect(onlineNowQualifies(card('low', 90, 500, 0) as never, now)).toBe(false);
    expect(onlineNowQualifies(card('office', 99, 500, 0, false) as never, now)).toBe(false);
  });
});

describe('DR-56 v0m, «درمانگران آنلاین» (eleventh round)', () => {
  const doc = (id: string, sat: number, n: number, inMin: number, specialty = 'پزشک عمومی') => ({
    ...card(id, sat, n, inMin / 60),
    url: `/dr/${id}/`,
    display_expertise: specialty,
  });
  it('never shows a doctor shown anywhere else on the page, whatever order the rows load in', () => {
    const cards = [doc('a', 99, 900, 0), doc('b', 98, 400, 0, 'روانشناس')];
    expect(onlineNowRow(cards as never, new Set([cardKey(cards[0] as never)]), 8, now).map(c => c.id)).toEqual(['b']);
  });
  it('ranks by smoothed satisfaction, ties by the earlier slot, then the search order', () => {
    const cards = [doc('few', 100, 50, 0, 'x'), doc('many', 99, 1400, 20, 'y'), doc('same1', 97, 500, 10, 'z'), doc('same2', 97, 500, 5, 'w')];
    expect(onlineNowRow(cards as never, new Set(), 8, now).map(c => c.id)).toEqual(['many', 'same2', 'same1', 'few']);
  });
  it('at most two of one specialty, and only eligible doctors', () => {
    const cards = [doc('g1', 99, 900, 0), doc('g2', 99, 800, 0), doc('g3', 99, 700, 0), doc('m1', 98, 300, 0, 'مامایی'), doc('late', 99, 900, 45, 'قلب')];
    expect(onlineNowRow(cards as never, new Set(), 8, now).map(c => c.id)).toEqual(['g1', 'g2', 'm1']);
  });
});

describe('DR-56 v0m, «two per specialty» key (twelfth round)', () => {
  it('a resident and a specialist of one field are one group', () => {
    expect(specialtyKey({ display_expertise: 'دانشجوی تخصص جراحی کلیه و مجاری ادراری تناسلی' } as never)).toBe(
      specialtyKey({ display_expertise: 'دانشجوی فلوشیپ پیوند کلیه, متخصص جراحی کلیه و مجاری ادراری تناسلی'.split(', ')[1] } as never),
    );
    expect(specialtyKey({ display_expertise: 'کارشناس ارشد روانشناسی' } as never)).toBe(specialtyKey({ display_expertise: 'کارشناس روانشناسی' } as never));
  });
  it('uses the search group when the card has one', () => {
    const urology = { expertises: [{ expertise_groups: [{ name: 'کلیه و مجاری ادراری' }] }] };
    expect(specialtyKey({ ...urology, display_expertise: 'دانشجوی تخصص جراحی کلیه' } as never)).toBe('کلیه و مجاری ادراری');
    expect(specialtyKey({ ...urology, display_expertise: 'متخصص جراحی کلیه' } as never)).toBe('کلیه و مجاری ادراری');
  });
});

describe('fitRows (round 14: two lines of specialty pills, «مشاهده همه» last)', () => {
  const { fitRows } = jest.requireActual('./landingMeasures');
  it('keeps as many as two lines hold with the last item still on them', () => {
    // 100 wide, gap 10: line one 40+10+40, line two 30+10+30+10+20 («all»); a fifth pill would need a third line
    expect(fitRows([40, 40, 30, 30, 30], 20, 100, 10)).toBe(4);
    // «all» 30 wide no longer fits after two 30s: one pill fewer
    expect(fitRows([40, 40, 30, 30, 30], 30, 100, 10)).toBe(3);
    expect(fitRows([40, 40, 30], 20, 100, 10)).toBe(3);
  });
  it('shows them all when they fit (or cannot be measured)', () => {
    expect(fitRows([0, 0, 0], 0, 0, 8)).toBe(3);
    expect(fitRows([10, 10], 10, 1000, 8)).toBe(2);
  });
  it('one line only still ends with the last item', () => {
    expect(fitRows([50, 50], 50, 100, 0, 1)).toBe(1);
  });
});
