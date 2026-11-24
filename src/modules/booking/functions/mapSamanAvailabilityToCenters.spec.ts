import {
  enrichProfileCentersWithSamanAvailability,
  formatSamanAvailabilityTime,
  getClosedInPersonCenterName,
  mapSamanAvailabilityToCenters,
} from './mapSamanAvailabilityToCenters';

describe('getClosedInPersonCenterName', () => {
  const status = (booking_available: boolean, nearest_available_time: string | null) => ({
    booking_available,
    nearest_time_slot: null,
    nearest_available_time,
  });

  it('names the in-person center that reopens first, whitespace tidied', () => {
    const centers = [
      { id: '5532', name: 'ویزیت آنلاین' },
      { id: 'office', name: 'مطب' },
      { id: '408', name: 'کلینیک تخصصی امام علی (ع ) شهرکرد' },
    ];
    const samanData = {
      centers: [
        { id: '5532', availability_status: status(false, '2026-10-29T07:00:00+03:30') },
        { id: 'office', availability_status: status(false, null) },
        { id: '408', availability_status: status(false, '2026-10-30T07:45:00+03:30') },
      ],
    } as any;
    expect(getClosedInPersonCenterName(centers, samanData)).toBe('کلینیک تخصصی امام علی (ع) شهرکرد');
  });

  it('null when nothing reopens, a center is bookable now, or Saman did not answer', () => {
    const centers = [{ id: '408', name: 'کلینیک' }];
    expect(getClosedInPersonCenterName(centers, { centers: [{ id: '408', availability_status: status(true, null) }] } as any)).toBeNull();
    expect(getClosedInPersonCenterName(centers, { centers: [{ id: '408', availability_status: status(false, null) }] } as any)).toBeNull();
    expect(getClosedInPersonCenterName(centers, undefined)).toBeNull();
  });
});

describe('enrichProfileCentersWithSamanAvailability', () => {
  it('fills freeturn_text from Saman when missing', () => {
    const centers = [{ id: 'office-1', name: 'مطب تست' }];
    const samanData = {
      centers: [
        {
          id: 'office-1',
          availability_status: {
            booking_available: true,
            nearest_time_slot: '2026-08-19T07:10:00.000Z',
          },
        },
      ],
    } as any;

    const enriched = enrichProfileCentersWithSamanAvailability(centers, samanData);
    expect(enriched[0].freeturn_text).toBeTruthy();
  });

  it('keeps existing freeturn_text from full-profile', () => {
    const centers = [{ id: 'office-1', freeturn_text: 'امروز 10:40' }];
    const samanData = {
      centers: [
        {
          id: 'office-1',
          availability_status: {
            booking_available: true,
            nearest_time_slot: '2026-08-19T12:00:00.000Z',
          },
        },
      ],
    } as any;

    const enriched = enrichProfileCentersWithSamanAvailability(centers, samanData);
    expect(enriched[0].freeturn_text).toBe('امروز 10:40');
  });
});

describe('mapSamanAvailabilityToCenters', () => {
  it('keeps center active when booking opens later (future available_time)', () => {
    const centers = [{ id: '417', name: 'کلینیک ویژه اخوان' }];
    const samanData = {
      centers: [
        {
          id: '417',
          availability_status: {
            booking_available: false,
            nearest_time_slot: '2026-09-09T07:36:00.000+03:30',
            nearest_available_time: '2026-09-08T11:00:00.000+03:30',
          },
        },
      ],
    } as any;

    const mapped = mapSamanAvailabilityToCenters(centers, samanData);
    expect(mapped[0].is_active).toBe(true);
    expect(mapped[0].freeturns_info).toHaveLength(1);
    expect(mapped[0].freeturns_info[0].available_time).toBe(
      Math.floor(new Date('2026-09-08T11:00:00.000+03:30').getTime() / 1000),
    );
  });

  it('marks center inactive when there is no bookable window', () => {
    const centers = [{ id: '417', name: 'کلینیک ویژه اخوان' }];
    const samanData = {
      centers: [
        {
          id: '417',
          availability_status: {
            booking_available: false,
            nearest_time_slot: null,
            nearest_available_time: null,
          },
        },
      ],
    } as any;

    const mapped = mapSamanAvailabilityToCenters(centers, samanData);
    expect(mapped[0].is_active).toBe(false);
    expect(mapped[0].freeturns_info).toEqual([]);
  });

  it('marks center active when booking is available now', () => {
    const centers = [{ id: '416', name: 'بیمارستان نقوی کاشان' }];
    const samanData = {
      centers: [
        {
          id: '416',
          availability_status: {
            booking_available: true,
            nearest_time_slot: '2026-09-09T07:35:00.000+03:30',
            nearest_available_time: '2026-09-08T06:00:00.000+03:30',
          },
        },
      ],
    } as any;

    const mapped = mapSamanAvailabilityToCenters(centers, samanData);
    expect(mapped[0].is_active).toBe(true);
    expect(mapped[0].freeturns_info).toEqual([]);
  });
});

describe('formatSamanAvailabilityTime', () => {
  // The doctor page draws this on the server (UTC) and again in the browser (Tehran): both must say the same, else
  // React #418/#423 (live 2026-11-24: server «جمعه ساعت 04:30», browser «جمعه ساعت 08:00»).
  const tz = process.env.TZ;
  beforeEach(() => jest.useFakeTimers().setSystemTime(new Date('2026-11-24T10:00:00Z'))); // Tuesday 13:30 Tehran
  afterEach(() => {
    jest.useRealTimers();
    process.env.TZ = tz;
  });

  it.each(['UTC', 'Asia/Tehran', 'America/New_York'])('the clinic clock in Iran, whatever the runtime zone (%s)', zone => {
    process.env.TZ = zone;
    expect(formatSamanAvailabilityTime('2026-11-27T04:30:00Z')).toBe('جمعه ساعت 08:00'); // Friday 08:00 Tehran
    expect(formatSamanAvailabilityTime('2026-11-24T16:00:00Z')).toBe('امروز ساعت 19:30');
    // 22:00 UTC is already tomorrow 01:30 in Tehran
    expect(formatSamanAvailabilityTime('2026-11-24T22:00:00Z')).toBe('فردا ساعت 01:30');
  });

  it('empty for no time', () => {
    expect(formatSamanAvailabilityTime(null)).toBe('');
  });
});
