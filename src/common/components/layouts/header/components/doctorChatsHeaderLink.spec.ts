import { ONLINE_VISIT_CENTER_ID } from '@/modules/doctorHome/utils/centers';
import { shouldShowDoctorChatsHeaderLink } from './doctorChatsHeaderLink.shared';

describe('shouldShowDoctorChatsHeaderLink', () => {
  it('shows for doctors with online visit center', () => {
    expect(
      shouldShowDoctorChatsHeaderLink({
        provider: { centers: [{ id: ONLINE_VISIT_CENTER_ID }] },
      } as never),
    ).toBe(true);
  });

  it('hides without online visit center', () => {
    expect(
      shouldShowDoctorChatsHeaderLink({
        provider: { centers: [{ id: '1' }] },
      } as never),
    ).toBe(false);
    expect(shouldShowDoctorChatsHeaderLink(undefined)).toBe(false);
  });
});
