import { LOCAL_PRIVATE_SPECIALISTS } from './config';
import { buildLocalSpecialistsEvent } from './events';

const config = LOCAL_PRIVATE_SPECIALISTS['دکتر-عبدالمجید-طاهری-0'];
const base = { slug: 'دکتر-عبدالمجید-طاهری-0', placement: 'profile' as const, config };

describe('buildLocalSpecialistsEvent', () => {
  it('puts every event in one group with the shared base fields', () => {
    expect(buildLocalSpecialistsEvent('view', base, { shown_count: 1 })).toEqual({
      group: 'profile_local_private_specialists',
      type: 'profile_local_private_specialists-view',
      event: {
        slug: 'دکتر-عبدالمجید-طاهری-0',
        placement: 'profile',
        variant: 'local-private-specialists',
        city: 'shahrekord',
        expertise: 'رادیولوژی',
        shown_count: 1,
      },
    });
  });

  it('sends clicks with keepalive (the page navigates away right after)', () => {
    expect(buildLocalSpecialistsEvent('click-doctor', base).keepalive).toBe(true);
    expect(buildLocalSpecialistsEvent('click-more', base).keepalive).toBe(true);
    expect(buildLocalSpecialistsEvent('view', base)).not.toHaveProperty('keepalive');
    expect(buildLocalSpecialistsEvent('empty', base)).not.toHaveProperty('keepalive');
  });
});
