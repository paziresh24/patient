import { __clearProviderRoleCache, getProviderRoleServer } from './getProviderRoleServer';

const nurse = { data: { verified: true, role: 'nurse', field_key: 'nursing', field_label: 'پرستاری' } };
const notNurse = { data: { verified: false, role: null } };

describe('getProviderRoleServer', () => {
  beforeEach(() => __clearProviderRoleCache());

  it('a registry-verified nurse → resolved with the role', async () => {
    const fetch = jest.fn().mockResolvedValue(nurse);
    await expect(getProviderRoleServer({ code: '286070', firstName: 'محمدامین', lastName: 'احمدی ثابت' }, { fetch })).resolves.toEqual({
      resolved: true,
      role: { role: 'nurse', fieldKey: 'nursing', fieldLabel: 'پرستاری' },
    });
    expect(fetch).toHaveBeenCalledWith('286070', 'محمدامین', 'احمدی ثابت');
  });

  it('a doctor (Mohr says no) → resolved, no badge', async () => {
    const fetch = jest.fn().mockResolvedValue(notNurse);
    await expect(getProviderRoleServer({ code: '233401', firstName: 'سارا', lastName: 'اقبالی' }, { fetch })).resolves.toEqual({
      resolved: true,
      role: null,
    });
  });

  it('asks Mohr only once per profile: both answers are cached', async () => {
    const fetch = jest.fn().mockResolvedValueOnce(nurse).mockResolvedValueOnce(notNurse);
    const a = { code: '286070', firstName: 'محمدامین', lastName: 'احمدی ثابت' };
    const b = { code: '233401', firstName: 'سارا', lastName: 'اقبالی' };
    await getProviderRoleServer(a, { fetch });
    await getProviderRoleServer(b, { fetch });
    await getProviderRoleServer(a, { fetch });
    await getProviderRoleServer(b, { fetch });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('a code with letters or a missing name → no badge, no request', async () => {
    const fetch = jest.fn();
    for (const p of [
      { code: 'م-12345', firstName: 'الف', lastName: 'ب' },
      { code: '12345', firstName: '', lastName: 'ب' },
      { code: '', firstName: 'الف', lastName: 'ب' },
    ]) {
      await expect(getProviderRoleServer(p, { fetch })).resolves.toEqual({ resolved: true, role: null });
    }
    expect(fetch).not.toHaveBeenCalled();
  });

  it('Mohr failing (5xx / 429) → unknown, never a badge, and not cached as an answer', async () => {
    const fetch = jest.fn().mockRejectedValueOnce(new Error('429')).mockResolvedValueOnce(nurse);
    const p = { code: '286070', firstName: 'محمدامین', lastName: 'احمدی ثابت' };
    await expect(getProviderRoleServer(p, { fetch })).resolves.toEqual({ resolved: false, role: null });
  });

  it('Mohr slower than the wait → unknown at once (the page then asks from the browser)', async () => {
    const fetch = jest.fn(() => new Promise(r => setTimeout(() => r(nurse), 200)));
    const p = { code: '286070', firstName: 'محمدامین', lastName: 'احمدی ثابت' };
    await expect(getProviderRoleServer(p, { fetch: fetch as any, timeoutMs: 20 })).resolves.toEqual({ resolved: false, role: null });
    // the late answer still fills the cache for the next request
    await new Promise(r => setTimeout(r, 250));
    await expect(getProviderRoleServer(p, { fetch: fetch as any, timeoutMs: 20 })).resolves.toMatchObject({ resolved: true });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('an incomplete «verified» answer (unknown field) → no badge', async () => {
    const fetch = jest.fn().mockResolvedValue({ data: { verified: true, role: 'nurse', field_key: 'dentistry', field_label: 'x' } });
    await expect(getProviderRoleServer({ code: '1111', firstName: 'الف', lastName: 'ب' }, { fetch })).resolves.toEqual({ resolved: true, role: null });
  });
});
