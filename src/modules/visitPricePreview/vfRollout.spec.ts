import {
  buildProfileCacheKey,
  matchVfRolloutQuery,
  readOrAssignVfArm,
  vfRolloutSplunkTags,
} from './vfRollout';

describe('vfRollout query-gated rollout', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.cookie = 'p24_vf_arm=; path=/; max-age=0';
    window.history.replaceState({}, '', '/s/isfahan/otorhinolaryngology/');
  });

  it('matches selected category and Persian text queries and ignores consult/non-rollout', () => {
    expect(matchVfRolloutQuery({ params: ['isfahan', 'otorhinolaryngology'] })?.key).toBe('isfahan/otorhinolaryngology');
    expect(matchVfRolloutQuery({ params: ['isfahan'], text: 'گوش و حلق و بینی' })?.key).toBe('isfahan/otorhinolaryngology');
    expect(matchVfRolloutQuery({ params: ['hamedan', 'general-practitioner'] })?.key).toBe('hamedan/general-practitioner');
    expect(matchVfRolloutQuery({ params: ['isfahan', 'otorhinolaryngology'], turnType: 'consult' })).toBeNull();
    expect(matchVfRolloutQuery({ params: ['tehran', 'dermatology'] })).toBeNull();
  });

  it('supports instant switch via ?vf_arm=1 / ?vf_arm=0 and tags Splunk events', () => {
    const rule = matchVfRolloutQuery({ params: ['isfahan', 'otorhinolaryngology'] });
    window.history.replaceState({}, '', '/s/isfahan/otorhinolaryngology/?vf_arm=1');
    expect(readOrAssignVfArm(rule)).toBe('treatment');
    expect(vfRolloutSplunkTags()).toEqual({
      vf_exp_arm: 'treatment',
      vf_exp_query: 'isfahan/otorhinolaryngology',
    });

    window.history.replaceState({}, '', '/s/isfahan/otorhinolaryngology/?vf_arm=0');
    expect(readOrAssignVfArm(rule)).toBe('control');
    expect(vfRolloutSplunkTags()).toEqual({
      vf_exp_arm: 'control',
      vf_exp_query: 'isfahan/otorhinolaryngology',
    });
  });

  it('builds deterministic profile cache keys', () => {
    expect(buildProfileCacheKey('tamin', 'sos', 14)).toBe('tamin.sos.a14');
    expect(buildProfileCacheKey('none', 'none', 30)).toBe('none.none.a30');
  });

  // 2026-12-01: the treatment page died on production with "Maximum call stack size exceeded". `?vf_arm=1` stays in
  // the URL, so every read re-wrote the arm and notified; a listener that re-registered during notify made both the
  // Set.forEach and the compute loop run forever. Reading the arm repeatedly must be free.
  it('does not notify or re-write when the arm has not changed', () => {
    const rule = matchVfRolloutQuery({ params: ['isfahan', 'otorhinolaryngology'] });
    window.history.replaceState({}, '', '/s/isfahan/otorhinolaryngology/?vf_arm=1');
    expect(readOrAssignVfArm(rule)).toBe('treatment');
    const afterFirst = window.localStorage.getItem('p24_vf_arm');
    for (let i = 0; i < 200; i++) expect(readOrAssignVfArm(rule)).toBe('treatment');
    expect(window.localStorage.getItem('p24_vf_arm')).toBe(afterFirst);
  });
});
