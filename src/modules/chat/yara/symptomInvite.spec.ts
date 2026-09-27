import { isResultClick, isSymptomQuery, symptomInviteArm } from './symptomInvite';

describe('isSymptomQuery — فقط جایی که بیمار علائمش را می‌نویسد', () => {
  // Real queries from p24_search_events_b, 7 days to 2026-09-27 (ghane ops-log).
  it.each([
    'معده درد',
    'درد قفسه سینه',
    'سردرد',
    'دکتر سرگیجه',
    'استرس و اضطراب',
    'گوش درد',
    'سرفه',
    'کمردرد',
    'زانو درد',
    'دکتر گوارش معده درد',
    'خارش پوست',
    'تب و لرز کودک',
    'پای چپم زیر زانو درد شدید دارم نمیدونم به چه تخصصی مراجعه کنم',
    'ریزش مو',
    'تنگی نفس',
  ])('%s ⇒ علامت', q => {
    expect(isSymptomQuery(q)).toBe(true);
  });

  it.each([
    // a named doctor — plain search, with its booking button, is better there
    'دکتر سینا رحمانی ایوریق',
    'دکتر وجیهه درستی',
    // a specialty or a place, not a symptom
    'متخصص قلب',
    'فلوشیپ درد',
    'متخصص درد',
    'کلینیک درد تهران',
    'بیمارستان فیض',
    'دندانپزشکی کودکان',
    'کلینیک ریزش مو',
    'متخصص آکنه',
    'مرکز درمان اضطراب',
    'بیهوشی و درد',
    // surname that merely contains the letters
    'دکتر دردشتی',
    '',
    '   ',
  ])('%s ⇒ نه', q => {
    expect(isSymptomQuery(q)).toBe(false);
  });

  it('نیم‌فاصله و ی/ک عربی فرقی نمی‌کنند', () => {
    expect(isSymptomQuery('بي‌خوابي')).toBe(true);
    expect(isSymptomQuery('كمر درد')).toBe(true);
  });
});

describe('symptomInviteArm — تقسیمِ ۵۰/۵۰ روی دستگاه، ثابت و بی‌سوگیری', () => {
  it('برای یک دستگاه همیشه همان گروه', () => {
    const a = symptomInviteArm('clinic-6ab755405323b6.92907400');
    for (let i = 0; i < 5; i++) expect(symptomInviteArm('clinic-6ab755405323b6.92907400')).toBe(a);
  });

  it('بدونِ terminal_id هیچ گروهی (وارد آزمایش نمی‌شود)', () => {
    expect(symptomInviteArm('')).toBeNull();
    expect(symptomInviteArm(undefined)).toBeNull();
  });

  it('روی ۲۰٬۰۰۰ شناسه‌ی شبیهِ واقعی نزدیک به نصف‌نصف است (±۲٪)', () => {
    let invite = 0;
    const n = 20000;
    for (let i = 0; i < n; i++) {
      const id = `clinic-${(0x6a5000000000 + i * 7919).toString(16)}.${String(10000000 + i * 31).slice(0, 8)}`;
      if (symptomInviteArm(id) === 'invite') invite++;
    }
    expect(Math.abs(invite / n - 0.5)).toBeLessThan(0.02);
  });
});

describe('isResultClick — کلیک در نتایج، نه در ستونِ فیلتر', () => {
  const tree = () => {
    document.body.innerHTML = `
      <div id="row">
        <div data-yara-ignore><button id="filter">فیلتر</button></div>
        <div><a id="card" href="/dr/x/"><span id="inner">دکتر</span></a><p id="plain">متن</p></div>
      </div>`;
    return (id: string) => document.getElementById(id);
  };
  it('کارت یا چیزی داخلش ⇒ بله', () => {
    const $ = tree();
    expect(isResultClick($('card'))).toBe(true);
    expect(isResultClick($('inner'))).toBe(true);
  });
  it('دکمهٔ فیلتر یا متنِ خالی ⇒ نه', () => {
    const $ = tree();
    expect(isResultClick($('filter'))).toBe(false);
    expect(isResultClick($('plain'))).toBe(false);
    expect(isResultClick(null)).toBe(false);
  });
});
