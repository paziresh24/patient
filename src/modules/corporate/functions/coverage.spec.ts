import type { CorporateCapPlan, CorporateQuotaPlan } from '../types';
import { canUseCredit, getCoverage } from './coverage';

const organization = {
  name: 'سازمان نمونه',
  fullName: 'سازمان نمونه',
  planTitle: 'طرح سلامت کارکنان',
  logo: { src: '', width: 1, height: 1, box: { x: 0, width: 1 } },
};
const quota: CorporateQuotaPlan = { kind: 'quota', organization, total: 5, remaining: 3, renewsOn: '۱ آذر', familyAllowed: true };
const cap: CorporateCapPlan = { kind: 'cap', organization, capToman: 300_000, familyAllowed: true };
const doctor = (priceToman: number, inNetwork = true) => ({ priceToman, inNetwork });

describe('getCoverage', () => {
  it('leaves a user without a plan untouched', () => {
    expect(getCoverage(null, doctor(280_000))).toEqual({ status: 'none', priceToman: 280_000, coveredToman: 0, payableToman: 280_000 });
  });

  it('covers the whole visit while quota remains, whatever the price', () => {
    expect(getCoverage(quota, doctor(900_000))).toMatchObject({ status: 'full', coveredToman: 900_000, payableToman: 0 });
  });

  it('charges the full price once the quota is used up', () => {
    expect(getCoverage({ ...quota, remaining: 0 }, doctor(280_000))).toMatchObject({ status: 'exhausted', payableToman: 280_000 });
  });

  it('covers up to the cap and leaves the difference to the patient', () => {
    expect(getCoverage(cap, doctor(280_000))).toMatchObject({ status: 'full', payableToman: 0 });
    expect(getCoverage(cap, doctor(300_000))).toMatchObject({ status: 'full', payableToman: 0 });
    expect(getCoverage(cap, doctor(450_000))).toMatchObject({ status: 'partial', coveredToman: 300_000, payableToman: 150_000 });
  });

  it('never covers a doctor outside the organization list', () => {
    expect(getCoverage(quota, doctor(280_000, false))).toMatchObject({ status: 'notCovered', payableToman: 280_000 });
    expect(canUseCredit(cap, doctor(280_000, false))).toBe(false);
  });

  it('pays every visit in full from an organization budget, list or not', () => {
    const budget = { kind: 'budget' as const, organization, familyAllowed: true };
    expect(getCoverage(budget, doctor(900_000, false))).toMatchObject({ status: 'full', payableToman: 0 });
  });

  it('lets the patient keep the credit for later', () => {
    expect(getCoverage(quota, doctor(280_000), false)).toMatchObject({ status: 'optedOut', coveredToman: 0, payableToman: 280_000 });
    expect(canUseCredit(quota, doctor(280_000))).toBe(true);
  });
});
