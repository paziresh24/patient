/**
 * The substitutes used to live in a popup that opened itself ~6s after arrival on a no-booking
 * profile (auto-open removed 2026-10-12: ~2/3 of Google arrivals saw it, ~98.5% just closed it).
 * Guards here:
 *   1. the suggestion renders INLINE under the alert — no button-to-open, no modal;
 *   2. time passing produces nothing — the interruption behaviour stays dead (mutation guard:
 *      re-adding a self-opening popup must turn a test red);
 *   3. `…-view-inline` replaces the old `…-open-modal` denominator, once per substitute.
 */
import { act, render, screen } from '@testing-library/react';
import SubstituteDoctorsInline from './SubstituteDoctorsInline';

const sendEvent = jest.fn();

jest.mock('@/common/services/splunk', () => ({ splunkInstance: () => ({ sendEvent }) }));
// Three hits on purpose: the component picks one with `random(0, 2)`, so a single-hit fixture
// would render only a third of the time. The fixture object is hoisted so its identity is stable
// across renders — like react-query data in production — otherwise every render re-rolls the pick.
const searchResult = {
  search: {
    result: [
      { url: '/dr/a/', title: 'دکتر آ', centers: [] },
      { url: '/dr/b/', title: 'دکتر ب', centers: [] },
      { url: '/dr/c/', title: 'دکتر پ', centers: [] },
    ],
  },
};
jest.mock('@/common/apis/services/search/search', () => ({
  useSearch: () => ({ data: searchResult }),
}));
jest.mock('@/common/hooks/useCustomize', () => ({ __esModule: true, default: () => ({}) }));
jest.mock('@/modules/search/hooks/useSearchRouting', () => ({
  useSearchRouting: () => ({ changeRoute: jest.fn() }),
}));
jest.mock('./SubstituteDoctorSuggestion', () => ({
  SubstituteDoctorSuggestion: ({ doctor }: any) => <div data-testid="suggestion">{doctor.title}</div>,
}));

// Hardening, not a fixed incident: every builder of `expertises` emits `group_expertises` today
// (getAggregatedProfileData, overwriteProfileData), so no production path is known to hit this.
// The guard stays because the read was unguarded; this test just pins it.
const expertisesProp: any = {};

const events = (suffix: string) => sendEvent.mock.calls.filter(([arg]) => String(arg?.type).endsWith(suffix));

describe('substitute doctors rendered inline (no popup)', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    sendEvent.mockClear();
  });
  afterEach(() => jest.useRealTimers());

  it('shows the picked substitute on the page — no open button, no modal', () => {
    const { container } = render(<SubstituteDoctorsInline displayName="د" expertises={expertisesProp} />);
    expect(['دکتر آ', 'دکتر ب', 'دکتر پ']).toContain(screen.getByTestId('suggestion').textContent);
    // The old flow hid the suggestion behind this button; it must stay gone.
    expect(screen.queryByText('دریافت نوبت از پزشک جایگزین')).toBeNull();
    expect(container.querySelector('#substitute-doctors-inline')).not.toBeNull();
  });

  it('counts one inline view per substitute, labelled online-first', () => {
    render(<SubstituteDoctorsInline displayName="د" expertises={expertisesProp} />);
    expect(events('-view-inline')).toHaveLength(1);
    expect(events('-view-inline')[0][0].event.variant).toBe('online-first');
    // Prod URLs end with '/', and the event has always kept it (`.replace('/dr/', '')`).
    expect(['a/', 'b/', 'c/']).toContain(events('-view-inline')[0][0].event.slug);
  });

  it('re-rendering does not double-count the view', () => {
    const view = render(<SubstituteDoctorsInline displayName="د" expertises={expertisesProp} />);
    view.rerender(<SubstituteDoctorsInline displayName="د" expertises={expertisesProp} />);
    expect(events('-view-inline')).toHaveLength(1);
  });

  it('does nothing on a timer — the auto-popup stays dead', () => {
    render(<SubstituteDoctorsInline displayName="د" expertises={expertisesProp} />);
    act(() => {
      jest.advanceTimersByTime(60_000);
    });
    // Still exactly the single view event; a reintroduced self-opening popup would add
    // `-open-modal` or extra events here.
    expect(sendEvent.mock.calls).toHaveLength(1);
    expect(events('-open-modal')).toHaveLength(0);
  });

  it('renders even when the profile has no group_expertises', () => {
    expect(() => render(<SubstituteDoctorsInline displayName="د" expertises={{}} />)).not.toThrow();
  });
});
