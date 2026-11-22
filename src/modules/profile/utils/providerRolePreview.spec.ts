import { isPlainCouncilNumber, isRoleBadgePreviewOn, nurseCodeDisplay, nurseRoleLine, toVerifiedRole, toNurseWording } from './providerRolePreview';
import { isClaimedByCenters } from './providerRolePreview';
import * as React from 'react';
import { mapTextInNode } from './psychologistWording';

const nurseOR = { role: 'nurse' as const, fieldKey: 'operating_room' as const, fieldLabel: 'اتاق عمل' };

describe('providerRolePreview', () => {
  it('only plain numbers can be Nursing Council numbers', () => {
    expect(isPlainCouncilNumber('97189041')).toBe(true);
    expect(isPlainCouncilNumber('۳۲۳۸۶۶')).toBe(true);
    for (const c of ['م-64674', 'ف-5909', '22586ر', 'ک-د-3708', '', '12', null, undefined]) expect(isPlainCouncilNumber(c as any)).toBe(false);
  });

  it('shows the nurse number with «پ-» and a field line', () => {
    expect(nurseCodeDisplay(' 97189041 ')).toBe('97189041');
    expect(nurseRoleLine(nurseOR)).toBe('کارشناس اتاق عمل · عضو سازمان نظام پرستاری');
    expect(nurseRoleLine({ role: 'nurse', fieldKey: 'nursing', fieldLabel: 'پرستاری' })).toBe('عضو سازمان نظام پرستاری');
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

  it('verified nurse: only «تماس با این پزشک» becomes «پرستار»', () => {
    expect(toNurseWording('امکان برقراری تماس با این پزشک وجود دارد.')).toBe('امکان برقراری تماس با این پرستار وجود دارد.');
    expect(toNurseWording('تا ۳ روز می‌توانید هر سوالی دارید از پزشک بپرسید')).toBe('تا ۳ روز می‌توانید هر سوالی دارید از پزشک بپرسید');
    expect(toNurseWording('')).toBe('');
    const node = React.createElement('div', null, React.createElement('span', null, 'امکان برقراری تماس با این پزشک وجود دارد.'), 'ویزیت آنلاین');
    const out: any = mapTextInNode(node, toNurseWording);
    expect(out.props.children[0].props.children).toBe('امکان برقراری تماس با این پرستار وجود دارد.');
    expect(out.props.children[1]).toBe('ویزیت آنلاین');
  });
});

describe('isClaimedByCenters', () => {
  it('claimed only with an active center that has working hours', () => {
    expect(isClaimedByCenters([{ status: 1, services: [{ hours_of_work: [1] }] }])).toBe(true);
    expect(isClaimedByCenters([{ status: 2, services: [{ hours_of_work: [1] }] }])).toBe(false);
    expect(isClaimedByCenters([{ status: 1, services: [{ hours_of_work: null }] }])).toBe(false);
    expect(isClaimedByCenters([])).toBe(false);
    expect(isClaimedByCenters(undefined)).toBe(false);
    // booking centers: no services list, only has_bookable_services
    expect(isClaimedByCenters([{ status: 1, has_bookable_services: true, services: [] }])).toBe(true);
    expect(isClaimedByCenters([{ status: 2, has_bookable_services: true, services: [] }])).toBe(false);
    expect(isClaimedByCenters([{ status: 1, has_bookable_services: false, services: [] }])).toBe(false);
  });
});
