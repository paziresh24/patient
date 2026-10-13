import { sendDoctorProfileShareEvent } from './shareEvents';

const sendEvent = jest.fn();
jest.mock('@/common/services/splunk', () => ({
  splunkInstance: jest.fn(() => ({ sendEvent })),
}));

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { splunkInstance } = require('@/common/services/splunk');

describe('sendDoctorProfileShareEvent', () => {
  beforeEach(() => {
    sendEvent.mockClear();
    (splunkInstance as jest.Mock).mockClear();
  });

  it('reports a share to the readable (search) Splunk instance', () => {
    sendDoctorProfileShareEvent({ slug: 'dr-example', method: 'native' });

    expect(splunkInstance).toHaveBeenCalledWith('search');
    expect(sendEvent).toHaveBeenCalledWith({
      group: 'doctor_profile_share',
      type: 'doctor_profile_share-click',
      event: { slug: 'dr-example', share_method: 'native' },
    });
  });

  it('keeps the share method, so a copied link can be told from the native sheet', () => {
    sendDoctorProfileShareEvent({ slug: 'dr-example', method: 'clipboard' });

    expect(sendEvent).toHaveBeenCalledWith(expect.objectContaining({ event: expect.objectContaining({ share_method: 'clipboard' }) }));
  });
});
