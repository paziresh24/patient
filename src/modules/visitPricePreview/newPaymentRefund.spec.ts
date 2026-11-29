import { newPaymentRefundableNow, turnCommerceV2 } from './receiptLuthuliRollout';

const snap = (prepay: boolean, rule: any) => ({ schema_version: 1, prepay, quote_jti: 'q', cancellation_rule: rule });
const RULE = [
  { until_hours_before: 5, refund_percent: 100 },
  { until_hours_before: 0, refund_percent: 0 },
];
const VISIT = 1_800_000_000;

describe('newPaymentRefundableNow', () => {
  it('true inside the full-refund window', () => {
    expect(newPaymentRefundableNow(turnCommerceV2(JSON.stringify({ commerce_v2: snap(true, RULE) })), VISIT, VISIT - 6 * 3600)).toBe(true);
  });
  it('false after the window', () => {
    expect(newPaymentRefundableNow(turnCommerceV2({ commerce_v2: snap(true, RULE) }), VISIT, VISIT - 4 * 3600)).toBe(false);
  });
  it('false for at-site (prepay=false), no snapshot, broken rule, bad params', () => {
    expect(newPaymentRefundableNow(turnCommerceV2({ commerce_v2: snap(false, RULE) }), VISIT, VISIT - 9 * 3600)).toBe(false);
    expect(newPaymentRefundableNow(turnCommerceV2({}), VISIT, VISIT - 9 * 3600)).toBe(false);
    expect(newPaymentRefundableNow(turnCommerceV2({ commerce_v2: snap(true, []) }), VISIT, VISIT - 9 * 3600)).toBe(false);
    expect(turnCommerceV2('not json')).toBeNull();
    expect(turnCommerceV2(undefined)).toBeNull();
  });
  it('accepts milliseconds', () => {
    expect(newPaymentRefundableNow(turnCommerceV2({ commerce_v2: snap(true, RULE) }), VISIT * 1000, (VISIT - 6 * 3600) * 1000)).toBe(true);
  });
});
