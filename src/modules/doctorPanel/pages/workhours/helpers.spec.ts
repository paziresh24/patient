import {
  addedSlotsCount,
  buildDefaultSlot,
  coerceSlotEnd,
  computeOverlappingSlotIndices,
  getEndTimeOptions,
  getSuggestedDurationForSlots,
  hasLongWorkDay,
  isSlotDurationValid,
  suggestEndTimeForDuration,
} from './helpers';

describe('workhours helpers', () => {
  it('builds end-time options as multiples of the duration, capped at 23:59', () => {
    expect(getEndTimeOptions('09:00', 30).slice(0, 3)).toEqual(['09:30', '10:00', '10:30']);
    expect(getEndTimeOptions('23:30', 30)).toEqual([]);
  });

  it('checks duration compatibility and suggests a corrected end', () => {
    expect(isSlotDurationValid('09:00', '10:00', 20)).toBe(true);
    expect(isSlotDurationValid('09:00', '10:10', 20)).toBe(false);
    expect(suggestEndTimeForDuration('09:00', '10:10', 20)).toBe('10:20');
    expect(addedSlotsCount([{ from: '09:00', to: '10:10', suggestedTo: '10:20' }], 20)).toBe(1);
    expect(coerceSlotEnd('09:00', '09:05', 20)).toBe('09:20');
  });

  it('starts a new slot after the last one of the day', () => {
    expect(buildDefaultSlot(1, 15)).toEqual({ day: 1, from: '09:00', to: '09:15' });
    expect(buildDefaultSlot(1, 15, [{ day: 1, from: '09:00', to: '12:00' }])).toEqual({ day: 1, from: '12:00', to: '12:15' });
  });

  it('flags the smaller of two overlapping slots', () => {
    const slots = [
      { day: 1, from: '09:00', to: '12:00' },
      { day: 1, from: '11:00', to: '12:00' },
      { day: 2, from: '11:00', to: '12:00' },
    ];
    expect(Array.from(computeOverlappingSlotIndices(slots))).toEqual([1]);
  });

  it('detects long days and suggests a duration fitting all slots', () => {
    expect(hasLongWorkDay([{ day: 1, from: '08:00', to: '18:00' }])).toBe(true);
    expect(hasLongWorkDay([{ day: 1, from: '08:00', to: '17:00' }])).toBe(false);
    expect(getSuggestedDurationForSlots([{ day: 1, from: '09:00', to: '10:00' }], 25)).toBe(20);
  });
});
