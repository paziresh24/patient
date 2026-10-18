import { parseDemand } from './demand';
import taheri from './__fixtures__/demand-taheri.json';

const relaxed = {
  status: 'stale',
  displayDecision: { state: 'relaxed_opening', shouldRender: true, showPercent: true, facts: { competitive: false, preparedPercent: 80 } },
};

describe('jabaz demand (appointment-odds service)', () => {
  it('shows the service line for a high-competition doctor (real answer, Taheri 2026-10-18)', () => {
    expect(parseDemand(taheri)).toEqual({ text: 'کمتر از نیمی از کاربران قبلی موفق به دریافت نوبت شدند' });
  });

  it('says «تعداد کمی» when the service hides the figure', () => {
    expect(parseDemand({ ...taheri, displayDecision: { ...taheri.displayDecision, showPercent: false } })?.text).toBe(
      'تعداد کمی از کاربران قبلی موفق به دریافت نوبت شدند',
    );
  });

  it('stays silent for doctors whose appointments are easy to get, or when there is no answer yet', () => {
    expect(parseDemand(relaxed)).toBeNull();
    expect(parseDemand({ status: 'warming_up', displayDecision: { state: 'slots_open_now', shouldRender: true } })).toBeNull();
    expect(parseDemand({ ...taheri, displayDecision: { ...taheri.displayDecision, shouldRender: false } })).toBeNull();
    expect(parseDemand(null)).toBeNull();
  });
});
