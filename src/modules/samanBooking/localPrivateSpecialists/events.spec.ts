import { LOCAL_PRIVATE_SPECIALISTS } from './config';
import { buildLocalSpecialistsEvent } from './events';

// A profile without a plan, so the base fields are checked without the plan-only `scenario`.
const config = { ...LOCAL_PRIVATE_SPECIALISTS['دکتر-عبدالمجید-طاهری-0'], plan: undefined };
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

  it('logs a caught render error as its own event type', () => {
    const event = buildLocalSpecialistsEvent('error', base, { name: 'TypeError', message: 'x is undefined' });
    expect(event.type).toBe('profile_local_private_specialists-error');
    expect(event.event).toEqual(expect.objectContaining({ slug: 'دکتر-عبدالمجید-طاهری-0', name: 'TypeError', message: 'x is undefined' }));
    expect(event).not.toHaveProperty('keepalive');
  });

  it('plan profiles carry scenario: plan', () => {
    const plan = LOCAL_PRIVATE_SPECIALISTS['دکتر-عبدالمجید-طاهری-0'];
    expect(buildLocalSpecialistsEvent('view', { ...base, config: plan }).event).toEqual(expect.objectContaining({ scenario: 'plan' }));
  });
});
