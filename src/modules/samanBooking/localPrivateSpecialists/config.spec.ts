import { LOCAL_PRIVATE_SPECIALISTS, getLocalPrivateSpecialistsConfig, localPrivateSpecialistsTitle } from './config';

describe('getLocalPrivateSpecialistsConfig', () => {
  it('applies only to the listed profiles', () => {
    expect(getLocalPrivateSpecialistsConfig('دکتر-عبدالمجید-طاهری-0')).toBeDefined();
    expect(getLocalPrivateSpecialistsConfig('دکتر-عبدالمجید-طاهری')).toBeUndefined();
    expect(getLocalPrivateSpecialistsConfig('دکتر-حسن-کیانی-هرچگانی-0')).toBeUndefined();
    expect(Object.keys(LOCAL_PRIVATE_SPECIALISTS)).toEqual(['دکتر-عبدالمجید-طاهری-0', 'دکتر-علی-اصیلیان', 'دکتر-سعید-نوروزی-0']);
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
