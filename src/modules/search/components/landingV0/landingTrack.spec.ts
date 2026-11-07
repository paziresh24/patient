const sendEvent = jest.fn();
jest.mock('@/common/services/splunk', () => ({ splunkInstance: () => ({ sendEvent }) }));
jest.mock('next/router', () => ({ useRouter: () => ({ events: { on: jest.fn(), off: jest.fn() } }) }));

import { landingAddress, rememberClick, reportBack, track } from './landingTrack';

const ctx = { variant: 'v0', template: 'presence_city', city: 'tehran' };
const backs = () => sendEvent.mock.calls.map(c => c[0]).filter(e => e.type === 'landing_back');
const go = (url: string) => window.history.pushState({}, '', url);

beforeEach(() => {
  sendEvent.mockClear();
  window.sessionStorage.clear();
  go('/s/tehran/');
});

describe('DR-56 — Back after a click on the landing', () => {
  it('counts a Back to the landing, with the block and the time away, once', () => {
    track('landing_item_click', { ...ctx, block_id: 'symptom', item_id: 'سرگیجه', target_url: '/s/tehran/?text=x' });
    go('/s/tehran/?text=x');
    expect(reportBack(false)).toBeUndefined(); // the list itself: keep waiting
    go('/s/tehran/');
    reportBack(true, Date.now() + 5000);
    expect(backs()).toHaveLength(1);
    expect(backs()[0].event).toMatchObject({ block_id: 'symptom', item_id: 'سرگیجه', variant: 'v0' });
    expect(backs()[0].event.away_ms).toBeGreaterThanOrEqual(5000);
    reportBack(true);
    expect(backs()).toHaveLength(1);
  });

  it("carries the card-button style and the random row's specialty, so a Back can be split by them", () => {
    track('landing_item_click', { ...ctx, cta: 'outline', specialty: 'ارتوپد', block_id: 'random_specialty', target_url: '/dr/x/' });
    go('/dr/x/');
    reportBack(false);
    go('/s/tehran/');
    reportBack(true);
    expect(backs()[0].event).toMatchObject({ cta: 'outline', specialty: 'ارتوپد', block_id: 'random_specialty' });
  });

  it('a fresh visit through a link is not a Back', () => {
    track('landing_item_click', { ...ctx, block_id: 'symptom', target_url: '/s/tehran/?text=x' });
    go('/s/tehran/?text=x');
    go('/s/tehran/');
    reportBack(false);
    expect(backs()).toHaveLength(0);
  });

  it('the areas sheet marker on mobile (?sheets=…) does not hide the Back', () => {
    go('/s/tehran/?sheets=dr56-areas');
    track('landing_item_click', { ...ctx, block_id: 'areas', target_url: '/s/tehran/cardiovascular/vanak/' });
    go('/s/tehran/cardiovascular/vanak/');
    go('/s/tehran/');
    reportBack(true);
    expect(backs()).toHaveLength(1);
    expect(landingAddress('/s/tehran/', '?sheets=x&turn_type=consult')).toBe('/s/tehran/?turn_type=consult');
  });

  it('a tap that does not leave the page (a chip that opens a sheet) is never counted as a Back', () => {
    track('landing_item_click', { ...ctx, block_id: 'areas', item_type: 'area', target_url: '' });
    go('/s/tehran/?text=other');
    go('/s/tehran/');
    reportBack(true);
    expect(backs()).toHaveLength(0);
  });

  it('gives back the scroll position the visitor left from', () => {
    window.scrollY = 1234 as any;
    Object.defineProperty(window, 'scrollY', { value: 1234, configurable: true });
    track('landing_item_click', { ...ctx, block_id: 'recommended_gp', target_url: '/s/tehran/?text=y' });
    go('/s/tehran/?text=y');
    go('/s/tehran/');
    expect(reportBack(true)).toBe(1234);
  });

  it('«نزدیک من»: a Back from the list it opened is measured once its address is known', () => {
    track('landing_item_click', { ...ctx, block_id: 'quick_actions', item_id: 'near_me' });
    rememberClick({ ...ctx, block_id: 'quick_actions', item_id: 'near_me', target_url: '/s/?lat=1&lon=2' });
    go('/s/?lat=1&lon=2');
    go('/s/tehran/');
    reportBack(true);
    expect(backs().map(b => b.event.item_id)).toEqual(['near_me']);
  });
});

describe('DR-56 — block places (v1.8: the trust line moved under the quick actions)', () => {
  const { blockPosition, landingBlocks } = jest.requireActual('./landingContent') as typeof import('./landingContent');
  it('puts trust second on every landing (v2.0: in person too) and offers it once', () => {
    // online landings have no quick actions (owner, 2026-11-06)
    expect(blockPosition(true, 'trust')).toBe(1);
    expect(blockPosition(true, 'symptom')).toBe(2);
    expect(landingBlocks(true).filter(b => b === 'trust')).toHaveLength(1);
    expect(landingBlocks(false).filter(b => b === 'trust')).toHaveLength(1);
    expect(
      ['quick_actions', 'trust', 'symptom', 'specialties', 'services_treatment', 'your_doctors', 'recommended_gp', 'patients_pick'].map(b =>
        blockPosition(false, b),
      ),
    ).toEqual([1, 2, 3, 4, 7, 8, 9, 11]);
  });
});
