import {
  resolveDoctorProfileSlugNavigation,
  shouldLookupFullProfileForSlug,
} from './resolveDoctorProfileSlugNavigation';

const DEAD_ALIAS = 'دکتر-آزاده-فتحیان-دستگرد';
const LIVE_SLUG = 'دکتر-آزاده-فتحیان-دستگردی-1';

describe('resolveDoctorProfileSlugNavigation', () => {
  it('redirects a dead alias using full-profile, not slug-validation 404', () => {
    const nav = resolveDoctorProfileSlugNavigation({
      slug: DEAD_ALIAS,
      slugValidation: { error: 'Master user not found' },
      fullProfile: {
        redirect: { route: `/dr/${LIVE_SLUG}/`, statusCode: 301 },
      },
    });

    expect(nav).toEqual({
      type: 'redirect',
      destination: `/dr/${LIVE_SLUG}/`,
      statusCode: 301,
      reason: 'full_profile',
    });
  });

  it('renders the live slug when /api/doctors reverse-aliases to a dead slug', () => {
    const nav = resolveDoctorProfileSlugNavigation({
      slug: LIVE_SLUG,
      slugValidation: {
        redirect: { route: `/dr/${DEAD_ALIAS}/`, statusCode: 301 },
      },
      fullProfile: {
        data: { slug: LIVE_SLUG, name: 'آزاده', family: 'فتحیان دستگردی' },
      },
    });

    expect(nav).toEqual({
      type: 'render',
      validatedSlug: LIVE_SLUG,
      slugInfo: null,
      fullProfileData: { slug: LIVE_SLUG, name: 'آزاده', family: 'فتحیان دستگردی' },
    });
  });

  it('404s only when both slug validation and full-profile miss', () => {
    expect(
      resolveDoctorProfileSlugNavigation({
        slug: 'دکتر-وجود-ندارد',
        slugValidation: { error: 'Slug not found' },
        fullProfile: null,
      }),
    ).toEqual({ type: 'notFound' });
  });

  it('keeps a valid slug-validation hit without waiting on full-profile', () => {
    const slugInfo = {
      id: 1,
      slug: LIVE_SLUG,
      owner_id: '1',
      server_id: 1,
      type: 'doctor',
      user_id: 2,
    };
    expect(
      resolveDoctorProfileSlugNavigation({
        slug: LIVE_SLUG,
        slugValidation: slugInfo,
        fullProfile: null,
      }),
    ).toEqual({
      type: 'render',
      validatedSlug: LIVE_SLUG,
      slugInfo,
      fullProfileData: null,
    });
  });

  it('ignores encoding-only self-redirects and renders the URL slug', () => {
    const nav = resolveDoctorProfileSlugNavigation({
      slug: LIVE_SLUG,
      slugValidation: {
        redirect: { route: `/dr/${LIVE_SLUG}/`, statusCode: 301 },
      },
      fullProfile: null,
    });

    expect(nav).toEqual({
      type: 'render',
      validatedSlug: LIVE_SLUG,
      slugInfo: null,
      fullProfileData: null,
    });
  });
});

describe('shouldLookupFullProfileForSlug', () => {
  it('looks up full-profile on slug 404 and on a real alias redirect', () => {
    expect(shouldLookupFullProfileForSlug(DEAD_ALIAS, { error: 'Master user not found' })).toBe(true);
    expect(
      shouldLookupFullProfileForSlug(LIVE_SLUG, {
        redirect: { route: `/dr/${DEAD_ALIAS}/`, statusCode: 301 },
      }),
    ).toBe(true);
  });

  it('skips full-profile on success and self-redirect', () => {
    expect(
      shouldLookupFullProfileForSlug(LIVE_SLUG, {
        id: 1,
        slug: LIVE_SLUG,
        owner_id: '1',
        server_id: 1,
        type: 'doctor',
        user_id: 2,
      }),
    ).toBe(false);
    expect(
      shouldLookupFullProfileForSlug(LIVE_SLUG, {
        redirect: { route: `/dr/${LIVE_SLUG}/`, statusCode: 301 },
      }),
    ).toBe(false);
  });
});
