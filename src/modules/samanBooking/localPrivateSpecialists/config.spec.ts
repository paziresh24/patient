import { LOCAL_PRIVATE_SPECIALISTS, getLocalPrivateSpecialistsConfig, localPrivateSpecialistsTitle } from './config';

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

  it('titles the block «سایر پزشکان رادیولوژی شهرکرد»', () => {
    expect(localPrivateSpecialistsTitle(getLocalPrivateSpecialistsConfig('دکتر-عبدالمجید-طاهری-0')!)).toBe(
      'سایر پزشکان رادیولوژی شهرکرد',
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
    expect(plan.preferred[1]).toEqual(expect.objectContaining({ title: 'متخصصان داخلی قزوین', badge: 'متخصص داخلی' }));
    expect(plan.extraRoutes).toEqual([{ route: 'qazvin/internal', pages: 2 }]);
    expect(plan.specialtyFirst).toBe(true);
  });

  it('Dr. Norouzi: the Malayer orthopedists patients picked, then offices and national online', () => {
    const plan = getLocalPrivateSpecialistsConfig('دکتر-سعید-نوروزی-0')!.plan!;
    expect(plan.preferred[0].slugs).toEqual(expect.arrayContaining(['دکتر-نادر-ترکاشوند-1', 'دکتر-امیر-وفائی', 'دکتر-سیامک-یوسف-سیبدری']));
  });

  it('Taheri and Asilian keep their own modes (no plan)', () => {
    expect(getLocalPrivateSpecialistsConfig('دکتر-عبدالمجید-طاهری-0')?.plan).toBeUndefined();
    expect(getLocalPrivateSpecialistsConfig('دکتر-علی-اصیلیان')?.plan).toBeUndefined();
    expect(getLocalPrivateSpecialistsConfig('دکتر-علی-اصیلیان')?.tiers).toBeDefined();
  });
});
