import { isPsychologist } from './isPsychologist';

describe('isPsychologist', () => {
  it('is true when a speciality group is psychology', () => {
    expect(isPsychologist({ group_expertises: [{ id: 21, en_slug: 'psychology', name: 'روانشناسی' }] })).toBe(true);
  });

  it('is true when psychology is one of several groups', () => {
    expect(
      isPsychologist({ group_expertises: [{ id: 1, en_slug: 'general-practitioner' }, { en_slug: 'psychology' }] }),
    ).toBe(true);
  });

  it('is false for psychiatry — psychiatrists are physicians, not مراجع-oriented', () => {
    expect(isPsychologist({ group_expertises: [{ en_slug: 'psychiatry' }] })).toBe(false);
  });

  it('is false for other specialities', () => {
    expect(isPsychologist({ group_expertises: [{ en_slug: 'cardiology' }] })).toBe(false);
  });

  it('is false when expertises are missing or empty', () => {
    expect(isPsychologist(undefined)).toBe(false);
    expect(isPsychologist(null)).toBe(false);
    expect(isPsychologist({})).toBe(false);
    expect(isPsychologist({ group_expertises: [] })).toBe(false);
    expect(isPsychologist({ group_expertises: [{ id: 1, en_slug: null }] })).toBe(false);
  });
});
