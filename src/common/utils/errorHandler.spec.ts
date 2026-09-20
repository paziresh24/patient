import { AxiosError, AxiosHeaders } from 'axios';
import { getErrorMessage } from './errorHandler';

const axiosError = (status?: number, data?: unknown, code?: string) => {
  const config = { headers: new AxiosHeaders() };
  const response = status ? { status, statusText: '', headers: {}, config, data } : undefined;
  return new AxiosError('failed', code, config, undefined, response as any);
};

describe('getErrorMessage', () => {
  it('uses the server message when there is one', () => {
    expect(getErrorMessage(axiosError(422, { message: 'پیام سرور' }))).toBe('پیام سرور');
  });

  it('never returns an empty message for a gateway timeout with no body', () => {
    expect(getErrorMessage(axiosError(504, '<html>Gateway Timeout</html>'))).toBe('سرور در دسترس نیست. لطفاً بعداً تلاش کنید.');
  });

  it('explains a network failure with no response', () => {
    expect(getErrorMessage(axiosError(undefined, undefined, 'ERR_NETWORK'))).toBe('خطا در اتصال به اینترنت. لطفاً اتصال خود را بررسی کنید.');
  });

  it('falls back to a generic message for anything else', () => {
    expect(getErrorMessage(new Error('boom'))).toBe('خطایی پیش آمده است. لطفاً دوباره تلاش کنید.');
  });
});
