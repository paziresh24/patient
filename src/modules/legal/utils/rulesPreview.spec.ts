import { isRulesPreviewOn } from './rulesPreview';

describe('isRulesPreviewOn', () => {
  beforeEach(() => window.localStorage.clear());

  it('is off by default', () => {
    expect(isRulesPreviewOn('')).toBe(false);
  });

  it('?rules_preview=1 turns it on and remembers it', () => {
    expect(isRulesPreviewOn('?rules_preview=1')).toBe(true);
    expect(isRulesPreviewOn('')).toBe(true);
  });

  it('?rules_preview=0 turns it off again', () => {
    isRulesPreviewOn('?rules_preview=1');
    expect(isRulesPreviewOn('?rules_preview=0')).toBe(false);
    expect(isRulesPreviewOn('')).toBe(false);
  });

  it('ignores any other value', () => {
    expect(isRulesPreviewOn('?rules_preview=true')).toBe(false);
  });
});
