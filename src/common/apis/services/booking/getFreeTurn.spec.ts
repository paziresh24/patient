const post = jest.fn((..._args: any[]) => Promise.resolve({ data: {} }));

jest.mock('@/common/apis/client', () => ({ clinicClient: { post: (...args: any[]) => post(...args) } }));
jest.mock('@/common/growthbook/client', () => ({
  isEnabledGrowthbook: false, growthbook: { getFeatureValue: () => ({}) } }));
jest.mock('../auth/setTerminal', () => ({ setTerminal: () => undefined }));
jest.mock('cookies-next', () => ({ getCookie: () => 'term-1' }));

import { getFreeTurn } from './getFreeTurn';

const params = { center_id: '408', service_id: '3607', server_id: '1', user_center_id: 'u', type: 'web' as const };
const sentFields = () => {
  const fields: string[][] = [];
  (post.mock.calls[0][1] as FormData).forEach((value, key) => fields.push([key, String(value)]));
  return fields;
};

describe('getFreeTurn — POST body', () => {
  beforeEach(() => post.mockClear());

  it('opening countdown flag on: release_previous_hold=1 goes with the form', () => {
    getFreeTurn({ ...params, release_previous_hold: 1 });
    expect(sentFields()).toContainEqual(['release_previous_hold', '1']);
  });

  it('flag off: the same fields as before, nothing added', () => {
    getFreeTurn(params);
    expect(sentFields()).toEqual([
      ['center_id', '408'],
      ['service_id', '3607'],
      ['server_id', '1'],
      ['user_center_id', 'u'],
      ['type', 'web'],
      ['terminal_id', 'term-1'],
    ]);
  });
});
