import { LOCAL_PRIVATE_SPECIALISTS, getDemandLine, getLocalPrivateSpecialistsConfig, localPrivateSpecialistsTitle } from './config';

describe('getLocalPrivateSpecialistsConfig', () => {
  it('applies only to the listed profiles', () => {
    expect(getLocalPrivateSpecialistsConfig('دکتر-عبدالمجید-طاهری-0')).toBeDefined();
    expect(getLocalPrivateSpecialistsConfig('دکتر-عبدالمجید-طاهری')).toBeUndefined();
    expect(getLocalPrivateSpecialistsConfig('دکتر-حسن-کیانی-هرچگانی-0')).toBeUndefined();
    expect(Object.keys(LOCAL_PRIVATE_SPECIALISTS)).toEqual([
      'دکتر-عبدالمجید-طاهری-0',
      'دکتر-علی-اصیلیان',
      'دکتر-سعید-نوروزی-0',
      'دکتر-علی-ابراهیمی-8',
      'دکتر-همایون-سخنور-0',
      'دکتر-مرضیه-طالبیان-2',
    ]);
    expect(getLocalPrivateSpecialistsConfig('')).toBeUndefined();
    expect(getLocalPrivateSpecialistsConfig(undefined)).toBeUndefined();
    expect(getLocalPrivateSpecialistsConfig(null)).toBeUndefined();
  });

  it('never resolves Object.prototype members', () => {
    expect(getLocalPrivateSpecialistsConfig('constructor')).toBeUndefined();
    expect(getLocalPrivateSpecialistsConfig('__proto__')).toBeUndefined();
    expect(getLocalPrivateSpecialistsConfig('toString')).toBeUndefined();
  });

  it('titles the block «سایر پزشکان سونوگرافی در شهرکرد» (owner 2026-10-28)', () => {
    expect(localPrivateSpecialistsTitle(getLocalPrivateSpecialistsConfig('دکتر-عبدالمجید-طاهری-0')!)).toBe(
      'سایر پزشکان سونوگرافی در شهرکرد',
    );
  });
});

describe('Dr. Asilian', () => {
  it('has its own rules and the standard title', () => {
    const asilian = getLocalPrivateSpecialistsConfig('دکتر-علی-اصیلیان');
    expect(asilian?.near?.radiusKm).toBe(10);
    expect(asilian?.privateOfficesOnly).toBe(false);
    expect(asilian?.excludeExpertise).toContain('دانشجو');
    expect(asilian?.showWhenBookable).toBe(true);
    expect(localPrivateSpecialistsTitle(asilian!)).toBe('سایر پزشکان پوست اصفهان');
    expect(getLocalPrivateSpecialistsConfig('دکتر-علی-اصیلیان-1')).toBeUndefined();
  });
});

describe('Dr. Norouzi', () => {
  it('has the Asilian rules for Malayer orthopedics and the standard title', () => {
    const norouzi = getLocalPrivateSpecialistsConfig('دکتر-سعید-نوروزی-0');
    expect(norouzi).toEqual(expect.objectContaining({ city: 'malayer', cityName: 'ملایر', groupSlug: 'orthopedics', privateOfficesOnly: false }));
    expect(norouzi?.near?.radiusKm).toBe(10);
    expect(norouzi?.minSatisfaction).toBe(80);
    expect(norouzi?.minRates).toBe(10);
    expect(norouzi?.order).toBe('first-turn');
    expect(norouzi?.showWhenBookable).toBe(true);
    expect(localPrivateSpecialistsTitle(norouzi!)).toBe('سایر پزشکان ارتوپدی ملایر');
    expect(getLocalPrivateSpecialistsConfig('دکتر-سعید-نوروزی')).toBeUndefined();
  });
});

describe('plan profiles (owner 2026-10-23)', () => {
  it.each([
    ['دکتر-سعید-نوروزی-0', 'سایر پزشکان ارتوپدی ملایر', 'malayer', 'orthopedics'],
    ['دکتر-علی-ابراهیمی-8', 'سایر پزشکان پوست کرمانشاه', 'kermanshah', 'dermatology'],
    ['دکتر-همایون-سخنور-0', 'سایر پزشکان گوارش قزوین', 'qazvin', 'gastroenterology'],
    ['دکتر-مرضیه-طالبیان-2', 'سایر پزشکان زنان کاشان', 'kashan', 'obstetrics-gynecology'],
  ])('%s has a plan, the standard title and its own route', (slug, title, city, groupSlug) => {
    const config = getLocalPrivateSpecialistsConfig(slug)!;
    expect(config).toEqual(expect.objectContaining({ city, groupSlug, showWhenBookable: true, order: 'first-turn' }));
    expect(localPrivateSpecialistsTitle(config)).toBe(title);
    expect(config.plan?.preferred.length).toBeGreaterThan(0);
    expect(config.plan?.nationalOnline.route).toBe(`ir/${groupSlug}`);
    expect(config.tiers).toBeUndefined();
  });

  it('Dr. Ebrahimi: five preferred dermatologists, local online mixed in', () => {
    const plan = getLocalPrivateSpecialistsConfig('دکتر-علی-ابراهیمی-8')!.plan!;
    expect(plan.preferred[0].slugs).toEqual(expect.arrayContaining(['دکتر-عبدالحمید-ابراهیمی-0', 'دکتر-آرام-سلیمی', 'دکتر-خالد-بابایی']));
    expect(plan.localOnline.mixIntoPreferred).toBe(true);
  });

  it('Dr. Sakhanvar: Dr. Alfati first, then the two internists under their own heading', () => {
    const plan = getLocalPrivateSpecialistsConfig('دکتر-همایون-سخنور-0')!.plan!;
    expect(plan.preferred[0].slugs).toContain('دکتر-حمیده-الفتی-2');
    // owner 2026-10-24: Dr. Davood Mosavat (both profiles) next to Dr. Alfati
    expect(plan.preferred[0].slugs).toEqual(expect.arrayContaining(['دکتر-داود-مساوات-4', 'دکتر-داود-مساوات-3']));
    expect(plan.preferred[1]).toEqual(expect.objectContaining({ title: 'متخصصان داخلی قزوین', badge: 'متخصص داخلی' }));
    expect(plan.extraRoutes).toEqual([{ route: 'qazvin/internal', pages: 2 }]);
    expect(plan.specialtyFirst).toBe(true);
  });

  it('Dr. Norouzi: the Malayer orthopedists patients picked, then offices and national online', () => {
    const plan = getLocalPrivateSpecialistsConfig('دکتر-سعید-نوروزی-0')!.plan!;
    expect(plan.preferred[0].slugs).toEqual(expect.arrayContaining(['دکتر-نادر-ترکاشوند-1', 'دکتر-امیر-وفائی', 'دکتر-سیامک-یوسف-سیبدری']));
  });

  it('Dr. Taheri (owner 2026-11-01): Dr. Kiani first, Dr. Jafari second, Dr. Moradi third, no online tiers', () => {
    const config = getLocalPrivateSpecialistsConfig('دکتر-عبدالمجید-طاهری-0')!;
    const plan = config.plan!;
    expect(config.order).toBe('first-turn');
    expect(config.profileRotation).toEqual([6, 2, 2]); // Kiani ~60%, Jafari / Moradi ~20% each
    expect(plan.preferred[0].slugs).toEqual(['دکتر-حسن-کیانی-هرچگانی-0', 'دکتر-حسن-کیانی']);
    expect(plan.preferred[1].slugs).toEqual(['دکتر-عصمت-جعفری-دهکردی']);
    expect(plan.preferred[2].slugs).toEqual(['دکتر-الهام-مرادی-8']);
    expect(plan.localOnline.max).toBe(0);
    expect(plan.nationalOnline.max).toBe(0);
    expect(localPrivateSpecialistsTitle(config)).toBe('سایر پزشکان سونوگرافی در شهرکرد');
  });

  it('Dr. Asilian (owner 2026-10-24): plan with in-person doctors first and online visit mixed in; the old tiers stay as data', () => {
    const config = getLocalPrivateSpecialistsConfig('دکتر-علی-اصیلیان')!;
    // owner 2026-10-24: his own clinic's colleagues first (they are the biggest destination), then the data-picked doctors
    expect(config.plan?.preferred[0].centerIds).toEqual(['b894f993-5968-11eb-9fd5-005056b09c11']);
    expect(config.plan?.preferred[1].slugs).toEqual(expect.arrayContaining(['دکتر-نسرین-معتمدی-فرد-0', 'دکتر-الناز-پوستیان-1']));
    expect(config.profileRotation).toEqual([2, 1, 1]);
    expect(config.plan?.localOnline).toEqual(expect.objectContaining({ max: 2, mixIntoPreferred: true }));
    expect(config.plan?.localOnline.excludeExpertise).toBeUndefined(); // residents may offer online visits
    expect(config.plan?.nationalOnline.max).toBeGreaterThan(0);
    expect(config.tiers).toBeDefined();
  });
});

describe('getDemandLine (owner 2026-11-03)', () => {
  const LINE = 'کمتر از نیمی از مراجعان، موفق به دریافت نوبت شدند';

  it('keeps Dr. Taheri\'s own line', () => {
    expect(getDemandLine('دکتر-عبدالمجید-طاهری-0')).toBe(LINE);
  });

  it('gives the line to the listed high-demand doctors (their suggestion config, if any, is untouched)', () => {
    for (const slug of ['دکتر-علی-ابراهیمی-8', 'دکتر-انسیه-پیری-0', 'دکتر--احسان-زارع', 'دکتر-عباس-ریحانی-1', 'دکتر-عفت-نبی-ئی-نوید', 'دکتر-فائزه-هاشمی-رهبریان-0', 'دکتر-هژیر-مهربانی', 'دکتر-محمدحسین-تقدیری', 'دکتر-فرید-عبیری-0']) {
      expect(getDemandLine(slug)).toBe(LINE);
    }
  });

  it('says nothing for every other doctor', () => {
    expect(getDemandLine('دکتر-علی-اصیلیان')).toBeUndefined();
    expect(getDemandLine('دکتر-کسی-دیگر')).toBeUndefined();
    expect(getDemandLine(undefined)).toBeUndefined();
  });
});
