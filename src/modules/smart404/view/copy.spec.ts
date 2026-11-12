import { parsePath } from '../engine/parse';
import type { Resolution, Section } from '../engine/resolve';
import { answerOf, buttonsOf, copyOf, onlineOf, searchIsTheAnswer } from './copy';

const res = (path: string, over: Partial<Resolution>): Resolution => ({
  scenario: 'general',
  parsed: parsePath(path),
  markLine: '',
  title: '',
  subtitle: '',
  sections: [],
  actions: [],
  serverAdvice: { status: 404 },
  ...over,
});
const hit = (url: string) => ({ id: url, type: 'doctor', title: 'x', url });
const section = (id: string, n: number, over: Partial<Section> = {}): Section => ({
  id,
  hits: Array.from({ length: n }, (_, i) => hit(`/dr/${id}-${i}/`)),
  ...over,
});

/** every href a page draws, from its copy module: the status buttons, the answer's «همه …», the online bar */
const links = (r: Resolution) => {
  const { primary, secondary } = buttonsOf(r);
  return [primary?.href, secondary?.href, answerOf(r)?.all?.href, onlineOf(r)?.more.href].filter(Boolean);
};

describe('smart404 page: one design, every destination once', () => {
  it('an office the site named but the search did not bring: the doctor page is the one button', () => {
    const r = res('/dr/-بیمارستان--102/', {
      scenario: 'doctor_office',
      name: 'دکتر محمدرضا رسولی',
      actions: [{ text: 'رفتن به صفحه دکتر محمدرضا رسولی', href: '/dr/دکتر--محمدرضا-رسولی/' }],
    });
    expect(buttonsOf(r).primary?.href).toBe('/dr/دکتر--محمدرضا-رسولی/');
  });

  it('an office with the card found: the card is the answer, no button repeats it', () => {
    const r = res('/dr/مطب-دکتر-x/', { scenario: 'doctor_office', name: 'دکتر x', sections: [section('match', 1)], actions: [] });
    expect(buttonsOf(r)).toEqual({});
    expect(answerOf(r)?.max).toBe(1);
  });

  it('never prints an empty or latin name', () => {
    for (const scenario of ['doctor_office', 'doctor_moved', 'doctor_gone_unknown', 'center_moved', 'doctor_deleted'] as const) {
      const copy = copyOf(res('/dr/dr-x/', { scenario, name: 'ali rezaei' }));
      expect(copy.title).not.toMatch(/ali|^\s|\s\s|undefined/);
    }
  });

  it('only an office says its link is old; a namesake is a question', () => {
    expect(copyOf(res('/dr/x/', { scenario: 'doctor_moved', name: 'دکتر علی رضایی' })).title).toContain('؟');
    expect(copyOf(res('/dr/x/', { scenario: 'doctor_moved', name: 'دکتر علی رضایی' })).label).toBeUndefined();
    expect(copyOf(res('/dr/x/', { scenario: 'doctor_office', name: 'دکتر علی رضایی' })).label).toBe('لینک قدیمی مطب');
  });

  it('a removed doctor: the name in the title, the specialty as a pill, the same city first, then the online bar, each once', () => {
    const r = res('/dr/دکتر-رضا-آقاجانی/', {
      scenario: 'doctor_deleted',
      name: 'رضا آقاجانی',
      known: { specialty: 'متخصص پوست', city: 'تهران' },
      sections: [
        section('alternatives', 5, { title: 'پزشکان پوست و مو در تهران', more: { text: '', href: '/s/tehran/dermatology/' } }),
        section('online', 4, { topic: 'پوست و مو', more: { text: '', href: '/s/ir/dermatology/?turn_type=consult' } }),
      ],
    });
    expect(copyOf(r)).toMatchObject({ title: 'صفحه دکتر رضا آقاجانی برداشته شده است', pill: 'متخصص پوست' });
    expect(answerOf(r)).toMatchObject({ heading: 'پزشکان پوست و مو در تهران', max: 3, all: { href: '/s/tehran/dermatology/' } });
    expect(onlineOf(r)?.topic).toBe('پوست و مو');
    expect(buttonsOf(r)).toEqual({});
    expect(new Set(links(r)).size).toBe(links(r).length);
  });

  it('a city with nobody of that specialty: only the online bar, no empty list', () => {
    const r = res('/dr/x/', { scenario: 'doctor_gone_no_local', sections: [section('online', 2, { topic: 'قلب', more: { text: '', href: '/s/ir/cardiovascular/?turn_type=consult' } })] });
    expect(answerOf(r)).toBeUndefined();
    expect(onlineOf(r)).toBeDefined();
  });

  it('online visit never appears on a page about something else', () => {
    expect(onlineOf(res('/factor/x/', { scenario: 'appointment' }))).toBeUndefined();
    expect(onlineOf(res('/dr/x/', { scenario: 'doctor_homonyms', sections: [section('homonyms', 2)] }))).toBeUndefined();
  });

  it('the small label never repeats the title («صفحه پیدا نشد» / «…پیدا نشد»)', () => {
    for (const scenario of ['doctor_gone_alternatives', 'doctor_gone_unknown', 'doctor_deleted', 'general', 'doctor_homonyms'] as const) {
      expect(copyOf(res('/dr/دکتر-علی-رضایی/', { scenario, name: 'علی رضایی', known: { specialty: 'متخصص پوست' } })).label).toBeUndefined();
    }
  });

  it('namesakes: three cards, and «همه …» only when there are more', () => {
    const few = res('/dr/دکتر-محمد-احمدی/', { scenario: 'doctor_homonyms', sections: [section('homonyms', 3)] });
    const many = res('/dr/دکتر-محمد-احمدی/', { scenario: 'doctor_homonyms', sections: [section('homonyms', 6)] });
    expect(answerOf(few)?.all).toBeUndefined();
    expect(answerOf(many)?.all?.href).toBe(`/s/?text=${encodeURIComponent('محمد احمدی')}`);
  });

  it('one namesake (a removed page, or another city): the engine\'s own question and reason, never «چند پزشک»', () => {
    const r = res('/dr/دکتر-علی-رضایی-تهران/', {
      scenario: 'doctor_homonyms',
      name: 'علی رضایی',
      title: 'دنبال دکتر علی رضایی بودید؟',
      subtitle: 'صفحه‌ای که باز کردید دیگر نیست. پزشکی با همین نام در پذیرش۲۴ هست، اما در شهری غیر از تهران. اگر همین پزشک است، از صفحه‌اش ادامه دهید.',
      sections: [section('homonyms', 1)],
    });
    expect(copyOf(r).title).toBe('دنبال دکتر علی رضایی بودید؟');
    expect(copyOf(r).line).toContain('در شهری غیر از تهران');
    expect(copyOf(r).line).not.toContain('چند پزشک');
    expect(answerOf(r)).toMatchObject({ max: 1 });
    expect(answerOf(r)?.heading).toBeUndefined();
  });

  it('namesakes of a latin link never read «کدام این پزشک»', () => {
    const r = res('/dr/ali-rezaei/', { scenario: 'doctor_homonyms', name: 'ali rezaei', sections: [section('homonyms', 2)] });
    expect(copyOf(r).title).toBe('کدام پزشک؟');
  });

  it('the nearest search: its cards and one link to it, no second button', () => {
    const r = res('/s/tehran/qalb/', {
      scenario: 'search_fix',
      title: 'دنبال «قلب و عروق» بودید؟',
      sections: [section('fixed', 4, { title: 'پزشکان قلب و عروق' })],
      actions: [{ text: 'رفتن به «قلب و عروق»', href: '/s/tehran/cardiovascular/' }],
    });
    expect(buttonsOf(r)).toEqual({});
    expect(answerOf(r)?.all).toEqual({ text: 'همه پزشکان قلب و عروق', href: '/s/tehran/cardiovascular/' });
    expect(answerOf(r)?.heading).toBe('پزشکان قلب و عروق');
    expect(copyOf(r).title).toBe('دنبال «قلب و عروق» بودید؟');
  });

  it('a dead appointment link leads to «نوبت‌های من»; an unknown page to search and home', () => {
    expect(buttonsOf(res('/factor/x/', { scenario: 'appointment' })).primary?.href).toBe('/patient/appointments/');
    const general = res('/about-old/', { scenario: 'general' });
    expect(buttonsOf(general)).toEqual({ secondary: { text: 'صفحه اصلی پذیرش۲۴', href: '/' } });
    expect(searchIsTheAnswer(general)).toBe(true);
  });
});
