import { EXTERNAL_ONLINE_VISIT_SLUG, showExternalOnlineVisit } from './externalOnlineVisit';

describe('showExternalOnlineVisit', () => {
  it('shows for Noorbala while his online visit is off', () => {
    expect(showExternalOnlineVisit(EXTERNAL_ONLINE_VISIT_SLUG, false)).toBe(true);
  });
  it('hides once he enables online visit on the platform', () => {
    expect(showExternalOnlineVisit(EXTERNAL_ONLINE_VISIT_SLUG, true)).toBe(false);
  });
  it('never shows for other doctors', () => {
    expect(showExternalOnlineVisit('دکتر-دیگر', false)).toBe(false);
  });
});
