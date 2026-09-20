import { resolveApiGatewayBaseUrl, resolveApiGatewayPath } from './apiGatewayBaseUrl';

describe('resolveApiGatewayBaseUrl', () => {
  it('keeps a valid absolute gateway URL', () => {
    expect(resolveApiGatewayBaseUrl('https://apigw.paziresh24.com/')).toBe('https://apigw.paziresh24.com');
  });

  it('falls back when the runtime config is missing', () => {
    expect(resolveApiGatewayBaseUrl(undefined)).toBe('https://apigw.paziresh24.com');
    expect(resolveApiGatewayBaseUrl('')).toBe('https://apigw.paziresh24.com');
  });

  it('falls back for the JS string "undefined" (template interpolation bug)', () => {
    expect(resolveApiGatewayBaseUrl('undefined')).toBe('https://apigw.paziresh24.com');
    expect(resolveApiGatewayBaseUrl('null')).toBe('https://apigw.paziresh24.com');
    expect(resolveApiGatewayBaseUrl('/gozargah/v1/token/upgrade')).toBe('https://apigw.paziresh24.com');
  });
});

describe('resolveApiGatewayPath', () => {
  it('never produces a relative undefined URL', () => {
    expect(resolveApiGatewayPath('/gozargah/v1/token/upgrade')).toBe(
      'https://apigw.paziresh24.com/gozargah/v1/token/upgrade',
    );
    expect(resolveApiGatewayPath('gozargah/v1/token/upgrade', undefined)).toBe(
      'https://apigw.paziresh24.com/gozargah/v1/token/upgrade',
    );
  });
});
