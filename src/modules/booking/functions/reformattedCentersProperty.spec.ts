import { reformattedCentersProperty } from './reformattedCentersProperty';

const baseCenter = (overrides: Record<string, unknown> = {}) => ({
  id: 'center-1',
  name: 'کلینیک تست',
  center_type: 2,
  services: [],
  freeturns_info: [],
  ...overrides,
});

describe('reformattedCentersProperty — disableReason attribution', () => {
  it("doctor unavailable at an active center → disableReason 'doctor'", () => {
    const centers = reformattedCentersProperty({
      centers: [
        baseCenter({ is_active: false, active_booking: true, status: 1 }),
      ],
      displayName: 'دکتر تست',
    });

    expect(centers[0].isDisable).toBe(true);
    expect(centers[0].disableReason).toBe('doctor');
  });

  it("center's own booking off (active_booking=false) → disableReason 'center'", () => {
    const centers = reformattedCentersProperty({
      centers: [
        baseCenter({ is_active: false, active_booking: false, status: 1 }),
      ],
      displayName: 'دکتر تست',
    });

    expect(centers[0].isDisable).toBe(true);
    expect(centers[0].disableReason).toBe('center');
  });

  it("center inactive by status=2 → disableReason 'center'", () => {
    const centers = reformattedCentersProperty({
      centers: [
        baseCenter({ is_active: false, active_booking: true, status: 2 }),
      ],
      displayName: 'دکتر تست',
    });

    expect(centers[0].isDisable).toBe(true);
    expect(centers[0].disableReason).toBe('center');
  });

  it("missing center flags fall back to 'doctor' (merged centers from doctor-centers API)", () => {
    const centers = reformattedCentersProperty({
      centers: [baseCenter({ is_active: false })],
      displayName: 'دکتر تست',
    });

    expect(centers[0].isDisable).toBe(true);
    expect(centers[0].disableReason).toBe('doctor');
  });

  it('future open window keeps the card enabled without a disableReason', () => {
    const tomorrow = Math.floor(Date.now() / 1000) + 86_400;
    const centers = reformattedCentersProperty({
      centers: [
        baseCenter({
          is_active: false,
          active_booking: true,
          status: 1,
          freeturns_info: [{ available_time: tomorrow, availalbe_time_text: 'فردا ساعت 10:00' }],
        }),
      ],
      displayName: 'دکتر تست',
    });

    expect(centers[0].isDisable).toBe(false);
    expect(centers[0].disableReason).toBeUndefined();
  });

  it('bookable center gets no disableReason', () => {
    const centers = reformattedCentersProperty({
      centers: [
        baseCenter({ is_active: true, active_booking: true, status: 1 }),
      ],
      displayName: 'دکتر تست',
    });

    expect(centers[0].isDisable).toBe(false);
    expect(centers[0].disableReason).toBeUndefined();
  });
});

describe('reformattedCentersProperty — «now» (opening countdown flag: the server clock)', () => {
  const opensAtUnix = 2_000_000_000;
  const center = baseCenter({ is_active: true, services: [{ id: 's1' }], freeturns_info: [{ available_time: opensAtUnix, availalbe_time_text: 'x' }] });

  it('a device clock behind the server: the given now decides the center is open', () => {
    const [atServerNow] = reformattedCentersProperty({ centers: [center], displayName: 'د', nowMs: opensAtUnix * 1000 + 1000 });
    expect(atServerNow.isAvailable).toBe(true);
  });

  it('no now given: the device clock, as before', () => {
    jest.spyOn(Date.prototype, 'getTime').mockReturnValue(opensAtUnix * 1000 - 60_000);
    const [atDeviceNow] = reformattedCentersProperty({ centers: [center], displayName: 'د' });
    expect(atDeviceNow.isAvailable).toBe(false);
    jest.restoreAllMocks();
  });
});
