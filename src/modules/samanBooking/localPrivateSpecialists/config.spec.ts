import { getLocalPrivateSpecialistsConfig, localPrivateSpecialistsTitle } from './config';

describe('getLocalPrivateSpecialistsConfig', () => {
  it('applies to Dr. Taheri only', () => {
    expect(getLocalPrivateSpecialistsConfig('دکتر-عبدالمجید-طاهری-0')).toBeDefined();
    expect(getLocalPrivateSpecialistsConfig('دکتر-عبدالمجید-طاهری')).toBeUndefined();
    expect(getLocalPrivateSpecialistsConfig('دکتر-حسن-کیانی-هرچگانی-0')).toBeUndefined();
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
