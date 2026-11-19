import { apiGatewayClient } from '@/common/apis/client';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { PrescriptionInsurancePanel } from './PrescriptionInsurancePanel';

jest.mock('next/config', () => () => ({ publicRuntimeConfig: {} }));
jest.mock('@/common/apis/client', () => ({ apiGatewayClient: { get: jest.fn(), post: jest.fn() } }));
jest.mock('@/common/apis/services/doctor/getDoctorMedicalCode', () => ({
  getDoctorMedicalCode: () => Promise.resolve({ medical_code: 'م-۱۲۳۴' }),
}));
jest.mock('react-hot-toast', () => {
  const toast: any = jest.fn();
  toast.success = jest.fn();
  toast.error = jest.fn();
  return { toast };
});

const get = apiGatewayClient.get as jest.Mock;
const post = apiGatewayClient.post as jest.Mock;

let insurances: Record<string, unknown> = {};
let authenticated = false;

beforeEach(() => {
  insurances = {};
  authenticated = false;
  get.mockReset();
  post.mockReset();
  get.mockImplementation((url: string) => {
    if (url.endsWith('/V1/sakhad/status')) return Promise.resolve({ data: { authenticated } });
    if (url.endsWith('/V1/insurances')) return Promise.resolve({ data: insurances });
    if (url.endsWith('/V1/doctor/centers')) return Promise.resolve({ data: [] });
    return Promise.resolve({ data: { users: [{ id: 7 }] } });
  });
  post.mockResolvedValue({ status: 201, data: { ok: true } });
  useUserInfoStore.setState({
    info: { id: '7', name: 'الف', family: 'ب', national_code: '0012345678', cell: '9123456789', provider: { slug: 'dr-x' } } as any,
  });
  window.open = jest.fn();
});

const openRow = async () => {
  const row = await screen.findByText('احراز نیروهای مسلح');
  fireEvent.click(row);
};

describe('PrescriptionInsurancePanel — Armed Forces row', () => {
  it('opens an inline form prefilled from the profile and never opens a new tab', async () => {
    render(<PrescriptionInsurancePanel onClose={jest.fn()} />);
    await openRow();
    expect((screen.getByLabelText('کدملی / نام کاربری') as HTMLInputElement).value).toBe('0012345678');
    expect((screen.getByLabelText('موبایل') as HTMLInputElement).value).toBe('09123456789');
    expect((screen.getAllByLabelText('کد نظام پزشکی').pop() as HTMLInputElement).value).toBe('م-۱۲۳۴');
    expect(screen.queryByText('ویرایش')).toBeNull();
    expect(window.open).not.toHaveBeenCalled();
  });

  it('saves, asks for the SMS code, verifies and shows احراز شده', async () => {
    insurances = { sakhad: { username: '0012345678', mobile: '09123456789', cid: 115718 }, sakhadPilot: false };
    render(<PrescriptionInsurancePanel onClose={jest.fn()} />);
    expect(await screen.findByText('اطلاعات ثبت شده؛ تأیید احراز لازم است')).toBeTruthy();
    await openRow();
    fireEvent.click(screen.getByText('احراز و تأیید'));
    const code = await screen.findByLabelText('کد تأیید');
    expect(post.mock.calls.map(c => c[0])).toEqual(['/prescription-v2/V1/insurances/sakhad', '/prescription-v2/V1/sakhad/send-otp']);

    authenticated = true;
    fireEvent.change(code, { target: { value: '123456' } });
    fireEvent.click(screen.getByText('تأیید و ادامه'));
    await waitFor(() => expect(screen.getByText('احراز تکمیل شده')).toBeTruthy());
    expect(post).toHaveBeenLastCalledWith('/prescription-v2/V1/sakhad/verify-otp', { answer: '123456' }, expect.anything());
  });

  it('fetches the live status for a registered doctor even when sakhadPilot is not set', async () => {
    insurances = { sakhad: { username: 'u', mobile: '09123456789', cid: 1 } };
    authenticated = true;
    render(<PrescriptionInsurancePanel onClose={jest.fn()} />);
    expect(await screen.findByText('احراز تکمیل شده')).toBeTruthy();
  });
});
