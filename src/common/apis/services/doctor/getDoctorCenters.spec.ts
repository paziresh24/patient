import { drProfileClient } from '../../client';
import { getDoctorCenters } from './getDoctorCenters';

jest.mock('../../client', () => ({ drProfileClient: { get: jest.fn() } }));
const get = drProfileClient.get as jest.Mock;

const office = { id: 'office', type_id: 1, has_bookable_services: false };
const online = { id: '5532', type_id: 3, has_bookable_services: false };
const hospitalWithVisits = { id: 'h-ok', type_id: 2, has_bookable_services: true };
const hospitalNoVisitTypes = { id: 'h-empty', type_id: 2, has_bookable_services: false };
const clinicNoVisitTypes = { id: 'c-empty', type_id: 3, has_bookable_services: false };
const hospitalRequestOnly = { id: 'h-request-only', type_id: 2, has_bookable_services: false };

const noServices404 = { status: 404, data: { message: 'No services found for this doctor in the specified center' } };
const legacyRow = (center_id: string) => ({ center_id, can_booking: false });

type Api = {
  centers: unknown[];
  /** per-center /services answers (default: 404 no services) */
  services?: Record<string, () => Promise<unknown>>;
  /** services-legacy answer (default: lists nothing) */
  legacy?: () => Promise<unknown>;
};
const mockApi = ({ centers, services = {}, legacy = () => Promise.resolve({ status: 200, data: [] }) }: Api) =>
  get.mockImplementation((url: string) => {
    if (url.endsWith('/centers')) return Promise.resolve({ data: centers });
    if (url.endsWith('/services-legacy')) return legacy();
    const id = decodeURIComponent(url.split('/centers/')[1].split('/services')[0]);
    return (services[id] ?? (() => Promise.resolve(noServices404)))();
  });
const ids = async (university?: string) => (await getDoctorCenters('dr', university, { onlyBookable: false })).map(c => c.id);

beforeEach(() => get.mockReset());

describe('hiding a center with no visit types', () => {
  it('hides a hospital and a clinic when both sources agree there are no visit types', async () => {
    mockApi({ centers: [office, hospitalWithVisits, hospitalNoVisitTypes, clinicNoVisitTypes], legacy: () => Promise.resolve({ status: 200, data: [legacyRow('h-ok')] }) });
    expect(await ids()).toEqual(['office', 'h-ok']);
  });

  it('hides everything hideable even when the doctor has no visit type anywhere (the reported doctor)', async () => {
    mockApi({ centers: [hospitalNoVisitTypes, clinicNoVisitTypes] });
    expect(await ids()).toEqual([]);
  });

  it('keeps a center that still has visit types which are not bookable (request-only / no work hours)', async () => {
    mockApi({
      centers: [hospitalWithVisits, hospitalRequestOnly],
      services: { 'h-request-only': () => Promise.resolve({ status: 200, data: [{ can_booking: false, can_request: true }] }) },
      legacy: () => Promise.resolve({ status: 200, data: [legacyRow('h-ok'), legacyRow('h-request-only')] }),
    });
    expect(await ids()).toEqual(['h-ok', 'h-request-only']);
  });

  it('never touches offices and the online center, and does not even ask about them', async () => {
    mockApi({ centers: [office, online, hospitalWithVisits] });
    expect(await ids()).toEqual(['office', '5532', 'h-ok']);
    expect(get).toHaveBeenCalledTimes(1);
  });

  it('does not ask about centers that are already bookable or whose flag is missing', async () => {
    mockApi({ centers: [hospitalWithVisits, { id: 'h-unknown', type_id: 2 }] });
    expect(await ids()).toEqual(['h-ok', 'h-unknown']);
    expect(get).toHaveBeenCalledTimes(1);
  });
});

describe('double check: any doubt keeps the center', () => {
  it.each([
    ['/services timeout', { services: { 'h-empty': () => Promise.reject(new Error('timeout')) } }],
    ['/services server error', { services: { 'h-empty': () => Promise.reject({ response: { status: 500 } }) } }],
    ['/services 404 for another reason', { services: { 'h-empty': () => Promise.resolve({ status: 404, data: { message: 'Center not found for this doctor' } }) } }],
    ['/services malformed 200', { services: { 'h-empty': () => Promise.resolve({ status: 200, data: {} }) } }],
    ['legacy list fails', { legacy: () => Promise.reject(new Error('boom')) }],
    ['legacy list malformed', { legacy: () => Promise.resolve({ status: 200, data: { rows: [] } }) }],
    ['legacy list still shows a visit type in that center (the two sources disagree)', { legacy: () => Promise.resolve({ status: 200, data: [legacyRow('h-empty')] }) }],
  ])('%s', async (_name, overrides) => {
    mockApi({ centers: [hospitalWithVisits, hospitalNoVisitTypes], ...overrides });
    expect(await ids()).toEqual(['h-ok', 'h-empty']);
  });
});

describe('requests', () => {
  it('treats the expected 404 as an answer (never an error for the SSR logger), with short timeouts and an uncached legacy call', async () => {
    mockApi({ centers: [hospitalNoVisitTypes] });
    await getDoctorCenters('dr', undefined, { onlyBookable: false });
    const perCenter = get.mock.calls.find(([url]) => String(url).includes('/centers/h-empty/services'))![1];
    expect(perCenter.timeout).toBeLessThanOrEqual(2000);
    expect(perCenter.validateStatus(404)).toBe(true);
    expect(perCenter.validateStatus(500)).toBe(false);
    const legacy = get.mock.calls.find(([url]) => String(url).endsWith('/services-legacy'))![1];
    expect(legacy.timeout).toBeLessThanOrEqual(2000);
    expect(typeof legacy.params.x).toBe('string');
  });

  it('keeps the university filter on the centers request', async () => {
    mockApi({ centers: [hospitalWithVisits] });
    await ids('uni.example');
    expect(get.mock.calls[0][1].params).toEqual({ check_bookable_services: 'true', university: 'uni.example' });
  });
});

describe('getDoctorCenters for booking (default)', () => {
  it('still keeps only bookable centers and makes no extra calls', async () => {
    mockApi({ centers: [office, hospitalWithVisits, hospitalNoVisitTypes] });
    expect((await getDoctorCenters('dr')).map(c => c.id)).toEqual(['h-ok']);
    expect(get).toHaveBeenCalledTimes(1);
  });
});
