jest.mock('@/common/apis/services/doctor/getDoctorMedicalCode', () => ({ getDoctorMedicalCode: jest.fn() }));
jest.mock('@/modules/profile/functions/getProviderRoleServer', () => ({ getProviderRoleServer: jest.fn() }));
import handler from './provider-role';
import { getDoctorMedicalCode } from '@/common/apis/services/doctor/getDoctorMedicalCode';
import { getProviderRoleServer } from '@/modules/profile/functions/getProviderRoleServer';

const run = async (query: any, method = 'GET') => {
  const headers: Record<string, string> = {};
  let status = 0;
  let body: any;
  const res: any = {
    setHeader: (k: string, v: string) => (headers[k] = v),
    status: (s: number) => ((status = s), res),
    json: (b: any) => ((body = b), res),
  };
  await handler({ method, query } as any, res);
  return { status, body, headers };
};

describe('/api/provider-role', () => {
  beforeEach(() => jest.resetAllMocks());

  it('reads the code by slug and answers from the server lookup, cacheable', async () => {
    (getDoctorMedicalCode as jest.Mock).mockResolvedValue({ medical_code: '286070' });
    (getProviderRoleServer as jest.Mock).mockResolvedValue({ resolved: true, role: { role: 'nurse' } });
    const r = await run({ slug: 'دکتر-x', first_name: 'م', last_name: 'ا' });
    expect(getProviderRoleServer).toHaveBeenCalledWith({ code: '286070', firstName: 'م', lastName: 'ا' }, { timeoutMs: 2500 });
    expect(r.body).toEqual({ resolved: true, role: { role: 'nurse' } });
    expect(r.headers['Cache-Control']).toContain('s-maxage=86400');
  });

  it('unknown answer is never cached', async () => {
    (getDoctorMedicalCode as jest.Mock).mockResolvedValue({ medical_code: '286070' });
    (getProviderRoleServer as jest.Mock).mockResolvedValue({ resolved: false, role: null });
    const r = await run({ slug: 'a', first_name: 'b', last_name: 'c' });
    expect(r.headers['Cache-Control']).toBe('no-store');
  });

  it('any error → unknown, no badge', async () => {
    (getDoctorMedicalCode as jest.Mock).mockRejectedValue(new Error('down'));
    const r = await run({ slug: 'a', first_name: 'b', last_name: 'c' });
    expect(r.body).toEqual({ resolved: false, role: null });
  });

  it('missing name → no badge, no lookup; POST refused', async () => {
    expect((await run({ slug: 'a' })).body).toEqual({ resolved: true, role: null });
    expect(getDoctorMedicalCode).not.toHaveBeenCalled();
    expect((await run({}, 'POST')).status).toBe(405);
  });
});
