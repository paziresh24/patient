import { dropStaleRismanSlotTime } from './dropStaleRismanSlotTime';

const NOW = Date.UTC(2026, 8, 19, 10, 0, 0);
const payload = (ts: number | null, label: string | null = 'امروز') => ({
  data: {
    doctorId: 'doctor_x_1',
    destination: { platform: 'دکترتو', url: 'https://example.test/d', 'first-appointment': label, 'first-appointment-ts': ts },
  },
});

describe('dropStaleRismanSlotTime', () => {
  it('drops the time and label when the slot time is already in the past', () => {
    const stale = payload(NOW / 1000 - 31 * 86400);
    const out = dropStaleRismanSlotTime(stale, NOW);
    expect(out?.data.destination['first-appointment']).toBeNull();
    expect(out?.data.destination['first-appointment-ts']).toBeNull();
    expect(out?.data.destination.url).toBe('https://example.test/d');
    expect(out?.data.destination.platform).toBe('دکترتو');
  });

  it('keeps a future slot unchanged', () => {
    const fresh = payload(NOW / 1000 + 86400, 'فردا');
    expect(dropStaleRismanSlotTime(fresh, NOW)).toEqual(fresh);
  });

  it('does not mutate the input', () => {
    const stale = payload(NOW / 1000 - 60);
    dropStaleRismanSlotTime(stale, NOW);
    expect(stale.data.destination['first-appointment']).toBe('امروز');
  });

  it('leaves payloads without a numeric time untouched', () => {
    const noTs = payload(null, null);
    expect(dropStaleRismanSlotTime(noTs, NOW)).toEqual(noTs);
    expect(dropStaleRismanSlotTime(null, NOW)).toBeNull();
    expect(dropStaleRismanSlotTime('' as unknown as null, NOW)).toBe('');
  });
});
