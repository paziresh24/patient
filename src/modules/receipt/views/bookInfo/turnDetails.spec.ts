import { CenterType } from '@/modules/myTurn/types/centerType';
import { turnDetailsData } from './turnDetails';

const data = (isPsychologist: boolean) => ({
  bookTime: '1405/08/18 18:00',
  trackingCode: '1',
  centerName: 'مطب',
  centerId: '1',
  doctorName: 'دکتر الف',
  isPsychologist,
  patientInfo: { name: 'الف ب', cell: '0912', nationalCode: '1', selectServeis: '' },
});

const names = (isPsychologist: boolean, centerType: CenterType, serviceTypeId?: number) =>
  turnDetailsData({ data: { ...data(isPsychologist), service: { service_type_id: serviceTypeId } }, centerType }).map(row => row.name);

describe('receipt rows for a psychologist', () => {
  it('names the doctor row «نام درمانگر» only for a psychologist', () => {
    expect(names(true, CenterType.clinic)).toContain('نام درمانگر');
    expect(names(true, CenterType.clinic)).not.toContain('نام پزشک');
    expect(names(false, CenterType.clinic)).toContain('نام پزشک');
    expect(names(false, CenterType.clinic)).not.toContain('نام درمانگر');
  });
});
