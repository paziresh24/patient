import axios from 'axios';
import { requestChangeUsernameOtp } from './doctorAccount';

jest.mock('axios');
jest.mock('@/common/apis/services/auth/me', () => ({ getMe: jest.fn() }));

const post = axios.post as jest.Mock;

describe('requestChangeUsernameOtp', () => {
  beforeEach(() => post.mockReset());

  it('posts {phone} with cookies to the luthuli route (n8n hSmwu6bP7kYKUNHF ported to luthuli !730)', async () => {
    post.mockResolvedValue({ status: 200, data: { success: true, message: 'ok' } });
    await expect(requestChangeUsernameOtp('09000000000')).resolves.toEqual({ success: true, message: 'ok', httpStatus: 200 });
    expect(post).toHaveBeenCalledWith(
      'https://apigw.paziresh24.com/v1/luthuli/n8n-nelson/webhook/change-username',
      { phone: '09000000000' },
      expect.objectContaining({ withCredentials: true }),
    );
  });
});
