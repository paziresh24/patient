import {
  BIMEHNAMA_APP_KEY,
  BIMEHNAMA_WIDGET_ID,
  hasBikoInsuranceDisplayData,
  isHamdastBimehnamaWidget,
  withoutHamdastBimehnamaWidgets,
} from '@/modules/profile/utils/bikoInsuranceProfile';

describe('biko insurance profile display helpers', () => {
  it('detects hamdast bimehnama by app or widget id', () => {
    expect(isHamdastBimehnamaWidget({ app: BIMEHNAMA_APP_KEY, id: 'x' })).toBe(true);
    expect(isHamdastBimehnamaWidget({ app: 'other', id: BIMEHNAMA_WIDGET_ID })).toBe(true);
    expect(isHamdastBimehnamaWidget({ app: 'vira', id: 'q2fgq5glc7cj06n' })).toBe(false);
  });

  it('strips only bimehnama widgets', () => {
    const widgets = [
      { id: BIMEHNAMA_WIDGET_ID, app: BIMEHNAMA_APP_KEY },
      { id: 'q2fgq5glc7cj06n', app: 'vira' },
    ];
    expect(withoutHamdastBimehnamaWidgets(widgets)).toEqual([{ id: 'q2fgq5glc7cj06n', app: 'vira' }]);
  });

  it('requires at least one base or supplement item to show', () => {
    expect(hasBikoInsuranceDisplayData({})).toBe(false);
    expect(hasBikoInsuranceDisplayData({ base: [], supplement: [] })).toBe(false);
    expect(
      hasBikoInsuranceDisplayData({
        base: [{ name: 'تامین', key: 'tamin', icon: 'x' }],
        supplement: [],
        updated_at: '2026-01-01',
      }),
    ).toBe(true);
    expect(
      hasBikoInsuranceDisplayData({
        base: [],
        supplement: [{ name: 'پاسارگاد', key: 'pasargad', icon: 'y' }],
      }),
    ).toBe(true);
  });
});
