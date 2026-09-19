import {
  hasCheraghFacilitiesDisplayData,
  isHamdastCheraghWidget,
  withoutHamdastCheraghWidgets,
  CHERAGH_WIDGET_ID,
  CHERAGH_APP_KEY,
} from './cheraghFacilitiesProfile';

describe('cheragh facilities profile display helpers', () => {
  it('detects hamdast cheragh by app or widget id', () => {
    expect(isHamdastCheraghWidget({ app: CHERAGH_APP_KEY, id: 'x' })).toBe(true);
    expect(isHamdastCheraghWidget({ app: 'other', id: CHERAGH_WIDGET_ID })).toBe(true);
    expect(isHamdastCheraghWidget({ app: 'vira', id: 'q2fgq5glc7cj06n' })).toBe(false);
  });

  it('strips only cheragh widgets', () => {
    const widgets = [
      { id: CHERAGH_WIDGET_ID, app: CHERAGH_APP_KEY },
      { id: 'q2fgq5glc7cj06n', app: 'vira' },
    ];
    expect(withoutHamdastCheraghWidgets(widgets)).toEqual([{ id: 'q2fgq5glc7cj06n', app: 'vira' }]);
  });

  it('requires general or note for display', () => {
    expect(hasCheraghFacilitiesDisplayData({})).toBe(false);
    expect(hasCheraghFacilitiesDisplayData({ general: [{ name: 'جای پارک', icon: 'x' }] })).toBe(true);
    expect(hasCheraghFacilitiesDisplayData({ note: ['توضیح'] })).toBe(true);
  });
});
