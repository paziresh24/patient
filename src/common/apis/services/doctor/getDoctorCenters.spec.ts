import { drProfileClient } from '../../client';
import { getDoctorCenters } from './getDoctorCenters';

jest.mock('../../client', () => ({ drProfileClient: { get: jest.fn() } }));
const get = drProfileClient.get as jest.Mock;

const office = { id: 'office', type_id: 1, has_bookable_services: false };
const online = { id: '5532', type_id: 3, has_bookable_services: false };
const hospitalWithVisits = { id: 'h-ok', type_id: 2, has_bookable_services: true };
const hospitalNoVisitTypes = { id: 'h-empty', type_id: 2, has_bookable_services: false };
const hospitalNotBookable = { id: 'h-request-only', type_id: 2, has_bookable_services: false };

const noServices404 = { status: 404, data: { message: 'No services found for this doctor in the specified center' } };

const mockApi = (centers: unknown[], services: Record<string, () => Promise<unknown>>) =>
  get.mockImplementation((url: string) => {
    if (url.endsWith('/centers')) return Promise.resolve({ data: centers });
    const id = decodeURIComponent(url.split('/centers/')[1].split('/services')[0]);
    return services[id]();
  });

beforeEach(() => get.mockReset());

describe('getDoctorCenters on the profile (onlyBookable:false)', () => {
  it('drops a hospital that has no visit types at all', async () => {
    mockApi([office, hospitalWithVisits, hospitalNoVisitTypes], { 'h-empty': () => Promise.resolve(noServices404) });
    const ids = (await getDoctorCenters('dr', undefined, { onlyBookable: false })).map(c => c.id);
    expect(ids).toEqual(['office', 'h-ok']);
  });

  it('keeps a hospital that has visit types which are only not bookable (no work hours / request-only)', async () => {
    mockApi([hospitalWithVisits, hospitalNotBookable], { 'h-request-only': () => Promise.resolve({ status: 200, data: [{ can_booking: false, can_request: true }] }) });
    expect((await getDoctorCenters('dr', undefined, { onlyBookable: false })).map(c => c.id)).toEqual(['h-ok', 'h-request-only']);
  });

  it('never touches offices and the online center, and does not even ask for their visit types', async () => {
    mockApi([office, online, hospitalWithVisits], {});
    expect((await getDoctorCenters('dr', undefined, { onlyBookable: false })).map(c => c.id)).toEqual(['office', '5532', 'h-ok']);
    expect(get).toHaveBeenCalledTimes(1);
  });

  it('does not ask about hospitals that are already bookable', async () => {
    mockApi([hospitalWithVisits], {});
    await getDoctorCenters('dr', undefined, { onlyBookable: false });
    expect(get).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['timeout / network error', () => Promise.reject(new Error('timeout'))],
    ['server error', () => Promise.reject({ response: { status: 500, data: { message: 'Internal server error' } } })],
    ['404 for another reason', () => Promise.resolve({ status: 404, data: { message: 'Center not found for this doctor' } })],
    ['malformed 200', () => Promise.resolve({ status: 200, data: {} })],
  ])('keeps the hospital when unsure: %s', async (_name, answer) => {
    mockApi([hospitalWithVisits, hospitalNoVisitTypes], { 'h-empty': answer });
    expect((await getDoctorCenters('dr', undefined, { onlyBookable: false })).map(c => c.id)).toEqual(['h-ok', 'h-empty']);
  });

  it('treats an explicit empty 200 list as no visit types', async () => {
    mockApi([hospitalWithVisits, hospitalNoVisitTypes], { 'h-empty': () => Promise.resolve({ status: 200, data: [] }) });
    expect((await getDoctorCenters('dr', undefined, { onlyBookable: false })).map(c => c.id)).toEqual(['h-ok']);
  });
});

describe('safety controls', () => {
  it('hides nothing when no center of the doctor reports bookable visit types (lookup may be broken for this profile)', async () => {
    mockApi([office, hospitalNoVisitTypes], { 'h-empty': () => Promise.resolve(noServices404) });
    expect((await getDoctorCenters('dr', undefined, { onlyBookable: false })).map(c => c.id)).toEqual(['office', 'h-empty']);
    expect(get).toHaveBeenCalledTimes(1);
  });

  it('treats the expected 404 as an answer, not an error (so the SSR error logger never sees it)', async () => {
    mockApi([hospitalWithVisits, hospitalNoVisitTypes], { 'h-empty': () => Promise.resolve(noServices404) });
    await getDoctorCenters('dr', undefined, { onlyBookable: false });
    const options = get.mock.calls[1][1];
    expect(options.timeout).toBeLessThanOrEqual(2000);
    expect(options.validateStatus(404)).toBe(true);
    expect(options.validateStatus(200)).toBe(true);
    expect(options.validateStatus(500)).toBe(false);
  });

  it('keeps the university filter on the centers request', async () => {
    mockApi([hospitalWithVisits], {});
    await getDoctorCenters('dr', 'uni.example', { onlyBookable: false });
    expect(get.mock.calls[0][1].params).toEqual({ check_bookable_services: 'true', university: 'uni.example' });
  });

  it('keeps a hospital whose has_bookable_services field is missing', async () => {
    mockApi([hospitalWithVisits, { id: 'h-unknown', type_id: 2 }], {});
    expect((await getDoctorCenters('dr', undefined, { onlyBookable: false })).map(c => c.id)).toEqual(['h-ok', 'h-unknown']);
    expect(get).toHaveBeenCalledTimes(1);
  });
});

describe('getDoctorCenters for booking (default)', () => {
  it('still keeps only bookable centers and makes no extra calls', async () => {
    mockApi([office, hospitalWithVisits, hospitalNoVisitTypes], {});
    expect((await getDoctorCenters('dr')).map(c => c.id)).toEqual(['h-ok']);
    expect(get).toHaveBeenCalledTimes(1);
  });
});
