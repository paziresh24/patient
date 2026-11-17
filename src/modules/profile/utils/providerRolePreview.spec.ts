import { chipsForRole, isDoctorOnlyTag, isPlainCouncilNumber, isRoleBadgePreviewOn, nurseCodeDisplay, nurseRoleLine, toVerifiedRole } from './providerRolePreview';

const nurseOR = { role: 'nurse' as const, fieldKey: 'operating_room' as const, fieldLabel: 'اتاق عمل' };

describe('providerRolePreview', () => {
  it('only plain numbers can be Nursing Council numbers', () => {
    expect(isPlainCouncilNumber('97189041')).toBe(true);
    expect(isPlainCouncilNumber('۳۲۳۸۶۶')).toBe(true);
    for (const c of ['م-64674', 'ف-5909', '22586ر', 'ک-د-3708', '', '12', null, undefined]) expect(isPlainCouncilNumber(c as any)).toBe(false);
  });

  it('shows the nurse number with «پ-» and a field line', () => {
    expect(nurseCodeDisplay(' 97189041 ')).toBe('پ-97189041');
    expect(nurseRoleLine(nurseOR)).toBe('کارشناس اتاق عمل · عضو سازمان نظام پرستاری');
    expect(nurseRoleLine({ role: 'nurse', fieldKey: 'nursing', fieldLabel: 'پرستاری' })).toBe('عضو سازمان نظام پرستاری');
  });

  it('drops surgery/cosmetic tags for a verified nurse only', () => {
    const chips = ['کارشناس اتاق عمل', 'عمل جراحی سزارین', 'کاشت ابرو', 'جراحی لاپاراسکوپی', 'پانسمان زخم', 'تزریقات'];
    expect(chipsForRole(chips, nurseOR)).toEqual(['کارشناس اتاق عمل', 'پانسمان زخم', 'تزریقات']);
    expect(chipsForRole(chips, null)).toEqual(chips);
    expect(isDoctorOnlyTag('مراقبت از زخم دیابت')).toBe(false);
  });

  it('trusts only a full «verified nurse» answer', () => {
    expect(toVerifiedRole({ data: { verified: true, role: 'nurse', field_key: 'operating_room', field_label: 'اتاق عمل' } })).toEqual(nurseOR);
    expect(toVerifiedRole({ data: { verified: false, role: null } })).toBeNull();
    expect(toVerifiedRole({ data: { verified: true, role: 'nurse', field_key: 'nurse_aide', field_label: 'بهیاری' } })).toBeNull();
    expect(toVerifiedRole({ data: { verified: true, role: 'doctor', field_key: 'nursing', field_label: 'پرستاری' } })).toBeNull();
    expect(toVerifiedRole(null)).toBeNull();
  });

  it('preview is opt-in per browser and can be turned off', () => {
    window.history.replaceState({}, '', '/dr/x/');
    expect(isRoleBadgePreviewOn()).toBe(false);
    window.history.replaceState({}, '', '/dr/x/?role_badge_navid=1');
    expect(isRoleBadgePreviewOn()).toBe(true);
    window.history.replaceState({}, '', '/dr/y/');
    expect(isRoleBadgePreviewOn()).toBe(true);
    window.history.replaceState({}, '', '/dr/y/?role_badge_navid=0');
    expect(isRoleBadgePreviewOn()).toBe(false);
    window.history.replaceState({}, '', '/dr/z/');
    expect(isRoleBadgePreviewOn()).toBe(false);
  });
});
