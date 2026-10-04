import { drProfileClient } from '@/common/apis/client';
import { checkFactorOnlineAvailability } from './checkFactorOnlineAvailability';

jest.mock('@/common/apis/client', () => ({ drProfileClient: { get: jest.fn() } }));
const get = drProfileClient.get as jest.Mock;
const center = { id: '5532', user_center_id: 'c1', has_bookable_services: true };
const service = { id: 'row-id', can_booking: true, service: { id: 's1' } };
beforeEach(() => get.mockReset());

it('confirms no online center only after a successful unfiltered response', async () => {
  get.mockResolvedValueOnce({ data: [{ id: 'office', has_bookable_services: true }] });
  expect(await checkFactorOnlineAvailability('doctor', 's1')).toEqual({ status: 'unavailable', reason: 'doctor' });
  expect(get.mock.calls[0][1].params).toEqual({ check_bookable_services: 'true' });
  expect(get).toHaveBeenCalledTimes(1);
});
it.each([{ ...center, active_booking: false }, { ...center, has_bookable_services: false }])('blocks explicitly disabled online center', async value => {
  get.mockResolvedValueOnce({ data: [value] });
  expect(await checkFactorOnlineAvailability('doctor', 's1')).toEqual({ status: 'unavailable', reason: 'doctor' });
});
it('propagates transport failure instead of claiming the doctor disabled booking', async () => {
  get.mockRejectedValueOnce(new Error('network'));
  await expect(checkFactorOnlineAvailability('doctor', 's1')).rejects.toThrow('network');
});
it.each([{}, [{ name: 'invalid' }]])('rejects malformed centers', async data => {
  get.mockResolvedValueOnce({ data });
  await expect(checkFactorOnlineAvailability('doctor', 's1')).rejects.toThrow();
});
it.each([{}, [{ service: { id: 's1' } }]])('rejects malformed services', async data => {
  get.mockResolvedValueOnce({ data: [center] }).mockResolvedValueOnce({ data });
  await expect(checkFactorOnlineAvailability('doctor', 's1')).rejects.toThrow();
});
it('uses the exact nested service id, not row id or another service', async () => {
  get.mockResolvedValueOnce({ data: [center] }).mockResolvedValueOnce({ data: [service] });
  expect(await checkFactorOnlineAvailability('doctor', 's1')).toEqual({ status: 'available', serviceId: 's1', userCenterId: 'c1' });
});
it('falls back to a bookable service when the requested id is stale', async () => {
  get.mockResolvedValueOnce({ data: [center] }).mockResolvedValueOnce({ data: [service] });
  expect(await checkFactorOnlineAvailability('doctor', 'old')).toMatchObject({ status: 'available', serviceId: String(service.service.id) });
});
it('does not treat request-only service as direct online payment availability', async () => {
  get.mockResolvedValueOnce({ data: [center] }).mockResolvedValueOnce({ data: [{ ...service, can_booking: false, can_request: true }] });
  expect(await checkFactorOnlineAvailability('doctor', 's1')).toEqual({ status: 'unavailable', reason: 'doctor' });
});
it('distinguishes an inactive chosen service from a doctor with another available service', async () => {
  get.mockResolvedValueOnce({ data: [center] }).mockResolvedValueOnce({ data: [{ ...service, can_booking: false }, { ...service, service: { id: 's2' } }] });
  expect(await checkFactorOnlineAvailability('doctor', 's1')).toEqual({ status: 'unavailable', reason: 'service' });
});
it('rejects a bookable center without the booking center identifier', async () => {
  get.mockResolvedValueOnce({ data: [{ ...center, user_center_id: undefined }] }).mockResolvedValueOnce({ data: [service] });
  await expect(checkFactorOnlineAvailability('doctor', 's1')).rejects.toThrow();
});
