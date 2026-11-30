import { decide, pickFields } from './allowlist';

const all = ['appointments', 'schedule', 'vacation'] as const;
const base = { doctorId: '42', callerId: '77', scopes: all, search: '' };

describe('secretary allow-list', () => {
  it('lets a secretary run the calendar and the appointment list', () => {
    expect(decide({ ...base, service: 'v1', method: 'POST', path: '/doctor/vacation/7' })).toEqual({ ok: true, url: 'https://api.paziresh24.com/V1/doctor/vacation/7', token: 'hs' });
    expect(decide({ ...base, service: 'gw', method: 'POST', path: '/v1/n8n-nelson/webhook/v6/allbooks' }).ok).toBe(true);
    expect(decide({ ...base, service: 'v1', method: 'PUT', path: '/doctor/book/came' }).ok).toBe(true);
  });

  it('routes UUID center and book ids through the secretary gateway', () => {
    const officeId = '766a7b69-83f9-40e1-8b7c-244b2eb6928c';
    const bookId = '9baa4b35-c656-4d46-80f0-4d22e3584cc4';
    expect(decide({ ...base, service: 'v1', method: 'POST', path: `/doctor/vacation/${officeId}` })).toEqual({
      ok: true,
      url: `https://api.paziresh24.com/V1/doctor/vacation/${officeId}`,
      token: 'hs',
    });
    expect(decide({ ...base, service: 'v1', method: 'POST', path: `/doctor/books/${officeId}/move` }).ok).toBe(true);
    expect(decide({ ...base, service: 'v1', method: 'POST', path: `/doctor/books/${officeId}/delete` }).ok).toBe(true);
    expect(decide({ ...base, service: 'gw', method: 'GET', path: `/v1/luthuli/centers/${officeId}/free-turns` }).ok).toBe(true);
    expect(decide({ ...base, service: 'v1', method: 'PATCH', path: `/doctor/centers/${officeId}/books/${bookId}/description` }).ok).toBe(true);
  });

  it('keeps money, rules, online-visit switches, prescriptions and settings closed', () => {
    const closed: Array<[string, string, string]> = [
      ['gw', 'GET', '/v1/luthuli/n8n-nelson/webhook/get-payment-info'],
      ['gw', 'POST', '/v1/luthuli/n8n-nelson/webhook/accept-payment-rules'],
      ['gw', 'PATCH', '/v1/luthuli/canbookingon&off'],
      ['gw', 'POST', '/v1/luthuli/online-visit-booking/user-centers/5/disable'],
      ['gw', 'GET', '/prescription/prescriptions'],
      ['gw', 'POST', '/v1/n8n-nelson/webhook/blacklist'],
      ['gw', 'PATCH', '/v1/nelson/setting/update'],
      ['gw', 'GET', '/nelson/v1/setting'],
    ];
    closed.forEach(([service, method, path]) => expect(decide({ ...base, service, method, path })).toEqual({ ok: false, reason: 'not_allowed' }));
  });

  it('checks the method, not just the path', () => {
    expect(decide({ ...base, service: 'v1', method: 'DELETE', path: '/doctor/center/workhours' }).ok).toBe(false);
    expect(decide({ ...base, service: 'v1', method: 'GET', path: '/doctor/profile' }).ok).toBe(true);
    expect(decide({ ...base, service: 'v1', method: 'PUT', path: '/doctor/profile' }).ok).toBe(false);
  });

  it('only opens what the grant scopes name', () => {
    const onlyVacation = { ...base, scopes: ['vacation'] as const };
    expect(decide({ ...onlyVacation, service: 'v1', method: 'POST', path: '/doctor/vacation/7' }).ok).toBe(true);
    expect(decide({ ...onlyVacation, service: 'v1', method: 'POST', path: '/doctor/center/workhours' }).ok).toBe(false);
    expect(decide({ ...onlyVacation, service: 'gw', method: 'POST', path: '/v1/n8n-nelson/webhook/v6/allbooks' }).ok).toBe(false);
  });

  it('binds profile and widget lookups to the doctor it acts for', () => {
    expect(decide({ ...base, service: 'drprofile', method: 'GET', path: '/api/users/42/centers' }).ok).toBe(true);
    expect(decide({ ...base, service: 'drprofile', method: 'GET', path: '/api/users/43/centers' }).ok).toBe(false);
    expect(decide({ ...base, service: 'hamdast', method: 'GET', path: '/api/v1/widgets/', search: '?user_id=42' }).ok).toBe(true);
    expect(decide({ ...base, service: 'hamdast', method: 'GET', path: '/api/v1/widgets/', search: '?user_id=43' })).toEqual({ ok: false, reason: 'foreign_user' });
    expect(decide({ ...base, service: 'hamdast', method: 'GET', path: '/api/v1/widgets/' }).ok).toBe(false);
  });

  it('swaps the secretary’s own id (what the page sends, as the logged-in user) for the doctor’s, and never lets another id through', () => {
    expect(decide({ ...base, service: 'drprofile', method: 'GET', path: '/api/users/77/centers' })).toEqual({ ok: true, url: 'https://drprofile.paziresh24.com/api/users/42/centers', token: 'hs' });
    expect(decide({ ...base, service: 'hamdast', method: 'GET', path: '/api/v1/widgets/', search: '?user_id=77&x=1' })).toEqual({ ok: true, url: 'https://hamdast.paziresh24.com/api/v1/widgets/?user_id=42&x=1', token: 'hs' });
    expect(decide({ ...base, service: 'drprofile', method: 'GET', path: '/api/users/78/centers' }).ok).toBe(false);
  });

  it('opens the centre list and visit channels for reading, and keeps the doctor’s other accounts and insurance lookups closed', () => {
    expect(decide({ ...base, service: 'gw', method: 'GET', path: '/v1/n8n-nelson/webhook/v1/centers' }).ok).toBe(true);
    expect(decide({ ...base, service: 'v1', method: 'GET', path: '/doctor/visit-channels' }).ok).toBe(true);
    expect(decide({ ...base, service: 'gw', method: 'GET', path: '/v1/luthuli/n8n-nelson/webhook/get-other-accounts' }).ok).toBe(false);
    expect(decide({ ...base, service: 'gw', method: 'GET', path: '/prescription-v2/V1/insurances' }).ok).toBe(false);
    expect(decide({ ...base, service: 'gw', method: 'GET', path: '/v1/auth/me' }).ok).toBe(false);
  });

  it('refuses path tricks and unknown services', () => {
    ['/doctor/vacation/../profile', '/doctor//vacation/7', '/doctor/vacation/7/%2e%2e/x', '/doctor\\vacation/7', '/doctor/vacation/7@evil.test'].forEach(path =>
      expect(decide({ ...base, service: 'v1', method: 'GET', path }).ok).toBe(false),
    );
    expect(decide({ ...base, service: 'evil', method: 'GET', path: '/doctor/profile' })).toEqual({ ok: false, reason: 'unknown_service' });
    expect(decide({ ...base, service: 'v1', method: 'GET', path: 'doctor/profile' }).ok).toBe(false);
  });
});

describe('which token a path wants', () => {
  it('RS256 only for apigw luthuli and n8n routes; the legacy-backed and V1 routes take the plain token', () => {
    const kind = (service: string, method: string, path: string) => {
      const d = decide({ ...base, service, method, path });
      return d.ok ? d.token : d;
    };
    expect(kind('gw', 'GET', '/v1/luthuli/holidays-next-year')).toBe('rs');
    expect(kind('gw', 'POST', '/v1/n8n-nelson/webhook/v6/allbooks')).toBe('rs');
    expect(kind('gw', 'GET', '/v1/doctor/profile')).toBe('hs');
    expect(kind('gw', 'GET', '/v1/visit-channels')).toBe('hs');
    expect(kind('v1', 'GET', '/doctor/profile')).toBe('hs');
    expect(kind('drprofile', 'GET', '/api/users/42/centers')).toBe('hs');
  });
});

describe('profile answers', () => {
  it('marks the profile calls so the gateway drops the doctor’s national code, mobile and secretary number', () => {
    const profile = decide({ ...base, service: 'v1', method: 'GET', path: '/doctor/profile' });
    expect(profile.ok && profile.pick).toEqual(expect.arrayContaining(['name', 'family', 'slug', 'medical_code']));
    expect(profile.ok && profile.pick).not.toEqual(expect.arrayContaining(['national_code']));
    expect(profile.ok && profile.pick).not.toEqual(expect.arrayContaining(['cell']));
    expect(profile.ok && profile.pick).not.toEqual(expect.arrayContaining(['secretary_phone']));
  });

  it('keeps only the picked fields, under data or at the top, and leaves other shapes alone', () => {
    const keys = ['id', 'name'];
    expect(pickFields({ status: 1, data: { id: 5, name: 'a', national_code: '1', cell: '9' } }, keys)).toEqual({ status: 1, data: { id: 5, name: 'a' } });
    expect(pickFields({ id: 5, name: 'a', cell: '9' }, keys)).toEqual({ id: 5, name: 'a' });
    expect(pickFields([1, 2], keys)).toEqual([1, 2]);
    expect(pickFields(null, keys)).toBeNull();
  });
});
