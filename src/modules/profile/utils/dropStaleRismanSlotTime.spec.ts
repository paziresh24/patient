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

  it('marks the dropped payload so the page can report it', () => {
    const out = dropStaleRismanSlotTime(payload(NOW / 1000 - 86400), NOW) as any;
    expect(out.data.destination['stale-dropped']).toBe(true);
    expect(dropStaleRismanSlotTime(payload(NOW / 1000 + 86400), NOW) as any).not.toHaveProperty(
      'data.destination.stale-dropped',
    );
  });

  it('keeps a slot at exactly now', () => {
    const atNow = payload(NOW / 1000);
    expect(dropStaleRismanSlotTime(atNow, NOW)).toEqual(atNow);
  });

  it('leaves a non-numeric or absent time alone rather than guessing its unit', () => {
    const asString = { data: { destination: { 'first-appointment': 'امروز', 'first-appointment-ts': '1000' } } };
    expect(dropStaleRismanSlotTime(asString, NOW)).toEqual(asString);
    const noDestination = { data: { doctorId: 'doctor_x_1' } };
    expect(dropStaleRismanSlotTime(noDestination, NOW)).toEqual(noDestination);
    expect(dropStaleRismanSlotTime({ data: null }, NOW)).toEqual({ data: null });
  });

  it('leaves payloads without a numeric time untouched', () => {
    const noTs = payload(null, null);
    expect(dropStaleRismanSlotTime(noTs, NOW)).toEqual(noTs);
    expect(dropStaleRismanSlotTime(null, NOW)).toBeNull();
    expect(dropStaleRismanSlotTime('' as unknown as null, NOW)).toBe('');
  });
});
