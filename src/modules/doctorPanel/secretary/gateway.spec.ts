import { getActingDoctor, isSecretaryMode, panelHeaders, panelUrl, runAsActingDoctor, setActingDoctor, toSecretaryGatewayUrl } from './gateway';
import { canSecretaryOpen } from './scopes';

describe('secretary gateway url mapping', () => {
  it('maps each upstream origin to its gateway sub-path', () => {
    expect(toSecretaryGatewayUrl('https://apigw.paziresh24.com')).toBe('/patient/api/secretary-gw/gw');
    expect(toSecretaryGatewayUrl('https://apigw.paziresh24.com/v1/luthuli/visit-status?x=1')).toBe('/patient/api/secretary-gw/gw/v1/luthuli/visit-status?x=1');
    expect(toSecretaryGatewayUrl('https://api.paziresh24.com/V1')).toBe('/patient/api/secretary-gw/v1');
    expect(toSecretaryGatewayUrl('https://drprofile.paziresh24.com')).toBe('/patient/api/secretary-gw/drprofile');
  });

  it('does not match look-alike hosts and leaves unknown urls alone', () => {
    expect(toSecretaryGatewayUrl('https://apigw.paziresh24.com.evil.test/x')).toBe('https://apigw.paziresh24.com.evil.test/x');
    expect(toSecretaryGatewayUrl('https://example.com/a')).toBe('https://example.com/a');
  });
});

const openPage = (path: string) => window.history.pushState({}, '', path);

describe('secretary context', () => {
  beforeEach(() => openPage('/_/'));
  afterEach(() => {
    setActingDoctor(null);
    openPage('/');
  });

  it('is a no-op for doctors: no doctor chosen means untouched urls and no extra header', () => {
    expect(isSecretaryMode()).toBe(false);
    expect(panelUrl('https://apigw.paziresh24.com/v1/x')).toBe('https://apigw.paziresh24.com/v1/x');
    expect(panelHeaders()).toEqual({});
  });

  it('routes through the gateway with the doctor header once a doctor is chosen, and survives a reload (tab storage)', () => {
    setActingDoctor('42');
    expect(isSecretaryMode()).toBe(true);
    expect(panelUrl('https://apigw.paziresh24.com/v1/x')).toBe('/patient/api/secretary-gw/gw/v1/x');
    expect(panelHeaders()).toEqual({ 'x-secretary-doctor-id': '42' });
    expect(window.sessionStorage.getItem('p24:secretary-doctor')).toBe('42');
    setActingDoctor(null);
    expect(getActingDoctor()).toBeNull();
  });
});

describe('secretary scopes', () => {
  it('opens only the pages its scope names; financial and tariff pages stay closed', () => {
    expect(canSecretaryOpen('appointments', ['appointments'])).toBe(true);
    expect(canSecretaryOpen('workhours', ['appointments'])).toBe(false);
    expect(canSecretaryOpen('service', ['appointments', 'schedule', 'vacation'])).toBe(false);
    expect(canSecretaryOpen('setting', ['appointments', 'schedule', 'vacation'])).toBe(false);
  });
});

describe('acting doctor choice', () => {
  const { pickActingDoctor } = require('./pickActing');
  const doctor = (id: string) => ({ id, name: null, scopes: ['appointments'] });

  it('acts for the only doctor at once, keeps a still-valid stored choice, and refuses to guess between several', () => {
    expect(pickActingDoctor([doctor('1')], null)?.id).toBe('1');
    expect(pickActingDoctor([doctor('1'), doctor('2')], '2')?.id).toBe('2');
    expect(pickActingDoctor([doctor('1'), doctor('2')], null)).toBeNull();
    expect(pickActingDoctor([doctor('1'), doctor('2')], '9')).toBeNull();
    expect(pickActingDoctor([], '1')).toBeNull();
  });
});

describe('where a secretary acts for the doctor', () => {
  afterEach(() => {
    setActingDoctor(null);
    openPage('/');
  });

  it.each(['/_', '/_/', '/_/profile', '/_/profile/', '/dashboard/apps/drapp/workhours/', '/dashboard/apps/drapp/appointments'])('acts for the doctor on %s', path => {
    setActingDoctor('42');
    openPage(path);
    expect(isSecretaryMode()).toBe(true);
    expect(panelHeaders()).toEqual({ 'x-secretary-doctor-id': '42' });
  });

  it.each(['/', '/s/tehran', '/patient/appointments', '/dashboard/appointments/', '/dr/some-doctor', '/_/chats'])('is just herself on %s', path => {
    setActingDoctor('42');
    openPage(path);
    expect(isSecretaryMode()).toBe(false);
    expect(panelUrl('https://apigw.paziresh24.com/v1/x')).toBe('https://apigw.paziresh24.com/v1/x');
    expect(panelHeaders()).toEqual({});
  });

  it('acts for the doctor on any page while the boot-time sync of the doctor centers runs', async () => {
    setActingDoctor('42');
    openPage('/');
    await runAsActingDoctor(async () => {
      expect(isSecretaryMode()).toBe(true);
    });
    expect(isSecretaryMode()).toBe(false);
  });
});
