import { sendDoctorDesktopChatsClick } from './doctorDesktopChatsAnalytics';

jest.mock('@/common/services/splunk', () => ({
  splunkInstance: () => ({
    sendEvent: jest.fn(),
  }),
}));

describe('sendDoctorDesktopChatsClick', () => {
  it('no-ops without user id', () => {
    expect(() => sendDoctorDesktopChatsClick(undefined, 'header')).not.toThrow();
    expect(() => sendDoctorDesktopChatsClick('', 'header')).not.toThrow();
  });
});
