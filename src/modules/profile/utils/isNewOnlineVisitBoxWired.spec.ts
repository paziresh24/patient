import { readFileSync } from 'fs';
import { join } from 'path';

describe('online visit box wiring', () => {
  const services = readFileSync(join(process.cwd(), '.plasmic', 'Services.tsx'), 'utf8');
  const heading = readFileSync(
    join(process.cwd(), 'src', 'modules', 'profile', 'utils', 'replaceOnlineVisitHeading.ts'),
    'utf8',
  );

  it('always renders the online-visit box with its start time (no feature flag any more)', () => {
    expect(services).not.toContain('useNewOnlineVisitBoxEnabled');
    expect(services).not.toContain('new_onlinevisit_box');
    expect(services).toContain('onlineVisitCtaButtonProps');
    expect(services).toContain('button={ctaButton}');
    expect(services).toContain('hideConsultWaitingTime');
    expect(services).toContain('wrapChildren');
    expect(services).toContain('replaceOnlineVisitHeading');
    expect(services).toContain("props: { ref, 'data-new-online-visit-box': 'on' }");
    expect(services).not.toContain('Loading');
    expect(services).not.toContain('isLoading');
    expect(heading).toContain('آنلاین ویزیت شوید');
    expect(heading).toContain('همین الان آنلاین ویزیت شوید');
  });
});
