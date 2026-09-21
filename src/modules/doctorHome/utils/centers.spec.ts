import {
  formatDoctorCenterAddressHint,
  formatDoctorCenterName,
  getDoctorCenterOptions,
} from './centers';

describe('formatDoctorCenterAddressHint', () => {
  it('does not throw when city is an object (API nest)', () => {
    expect(
      formatDoctorCenterAddressHint({
        id: '10',
        city: { id: 1, name: 'تهران' },
      }),
    ).toBe('تهران');
  });

  it('prefers address string over city object', () => {
    expect(
      formatDoctorCenterAddressHint({
        id: '10',
        address: 'ولیعصر، پلاک ۱',
        city: { name: 'تهران' },
      }),
    ).toBe('ولیعصر');
  });
});

describe('getDoctorCenterOptions', () => {
  it('maps centers whose city is not a string', () => {
    const options = getDoctorCenterOptions({
      provider: {
        centers: [
          { id: '10', name: 'مطب تست', type_id: 1, city: { name: 'شیراز' } },
        ],
      },
    } as never);

    expect(options.map(o => o.addressHint)).toEqual([undefined, 'شیراز']);
  });
});

describe('formatDoctorCenterName', () => {
  it('reads nested name labels and falls back otherwise', () => {
    expect(formatDoctorCenterName({ id: '10', name: { fa: 'مطب' } })).toBe('مطب');
    expect(formatDoctorCenterName({ id: '10', name: { id: 1 } })).toBe('مرکز');
  });
});
