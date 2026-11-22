import { apiGatewayClient } from '@/common/apis/client';
import { submitSakhadInsuranceAuth, verifySakhadOtp } from './prescriptionInsurances';

jest.mock('@/common/apis/client', () => ({ apiGatewayClient: { get: jest.fn(), post: jest.fn() } }));

const post = apiGatewayClient.post as jest.Mock;
const axiosError = (data: unknown, status = 400) =>
  Object.assign(new Error('fail'), { isAxiosError: true, response: { status, data } });

describe('Sakhad insurance auth', () => {
  beforeEach(() => post.mockReset());

  it('saves the record then requests the SMS (no real network)', async () => {
    post.mockResolvedValue({ status: 201, data: { ok: true } });
    const result = await submitSakhadInsuranceAuth({ username: '۰۰۱۲۳۴۵۶۷۸', mobile: '۰۹۱۲۳۴۵۶۷۸۹', nomedicalSystem: ' م-۱۲۳ ' });
    expect(result).toMatchObject({ ok: true, kind: 'otp_required' });
    expect(post).toHaveBeenNthCalledWith(
      1,
      '/prescription-v2/V1/insurances/sakhad',
      { cid: undefined, username: '0012345678', mobile: '09123456789', nomedicalSystem: 'م-۱۲۳', medicalSystemType: 1 },
      expect.anything(),
    );
    expect(post).toHaveBeenNthCalledWith(
      2,
      '/prescription-v2/V1/sakhad/send-otp',
      { username: '0012345678', mobile: '09123456789' },
      expect.anything(),
    );
  });

  it('keeps the saved cid when the doctor already has one', async () => {
    post.mockResolvedValue({ status: 201, data: { ok: true } });
    await submitSakhadInsuranceAuth({ username: 'u', mobile: '09123456789', cid: '115718' });
    expect(post.mock.calls[0][1].cid).toBe(115718);
  });

  it('validates required fields and mobile format before any request', async () => {
    expect(await submitSakhadInsuranceAuth({ username: '', mobile: '09123456789' })).toMatchObject({ ok: false });
    expect(await submitSakhadInsuranceAuth({ username: 'u', mobile: '9123' })).toMatchObject({ ok: false });
    expect(post).not.toHaveBeenCalled();
  });

  it('does not send the SMS when saving fails', async () => {
    post.mockRejectedValueOnce(axiosError({ message: 'ذخیره نشد' }));
    expect(await submitSakhadInsuranceAuth({ username: 'u', mobile: '09123456789' })).toEqual({ ok: false, message: 'ذخیره نشد' });
    expect(post).toHaveBeenCalledTimes(1);
  });

  it('treats the SMS interval error (1004) as "previous code still valid"', async () => {
    post.mockResolvedValueOnce({ status: 201, data: { ok: true } });
    post.mockRejectedValueOnce(axiosError({ message: 'فاصله زمانی رعایت نشده 1004' }));
    expect(await submitSakhadInsuranceAuth({ username: 'u', mobile: '09123456789' })).toMatchObject({ ok: true, kind: 'otp_required' });
  });

  it('reports a failed SMS request as saved-but-not-verified', async () => {
    post.mockResolvedValueOnce({ status: 201, data: { ok: true } });
    post.mockRejectedValueOnce(axiosError({ message: 'خطا در ارسال' }, 500));
    expect(await submitSakhadInsuranceAuth({ username: 'u', mobile: '09123456789' })).toEqual({ ok: false, message: 'خطا در ارسال', saved: true });
  });

  it('verifies the OTP with { answer } and maps 1010 to a friendly message', async () => {
    post.mockResolvedValueOnce({ status: 201, data: { authenticated: true } });
    expect(await verifySakhadOtp('۱۲۳۴۵۶')).toEqual({ ok: true });
    expect(post).toHaveBeenCalledWith('/prescription-v2/V1/sakhad/verify-otp', { answer: '123456' }, expect.anything());
    post.mockRejectedValueOnce(axiosError({ message: 'خطای 1010' }));
    expect(await verifySakhadOtp('1')).toMatchObject({ ok: false, message: expect.stringContaining('نامعتبر') });
    expect(await verifySakhadOtp('')).toMatchObject({ ok: false });
  });
});
