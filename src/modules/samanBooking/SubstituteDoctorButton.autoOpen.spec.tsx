/**
 * The auto-open timer writes the A/B label for the substitute popup test (DR-41). Two failures on
 * 2026-09-20 made the first read unusable, and both are guarded here:
 *   1. the variant was captured in the timer's closure, so a timer armed before GrowthBook resolved
 *      reported `legacy` while the modal rendered the online-first copy. The online-first popup is
 *      now always on (flag removed), and the label must stay the constant 'online-first';
 *   2. the timer was never cleared, so leaving the page still counted a modal view.
 */
import { act, render } from '@testing-library/react';

const sendEvent = jest.fn();

jest.mock('@/common/services/splunk', () => ({ splunkInstance: () => ({ sendEvent }) }));
// Three hits on purpose: the component picks one with `random(0, 2)`, so a single-hit fixture
// would arm the timer only a third of the time.
jest.mock('@/common/apis/services/search/search', () => ({
  useSearch: () => ({
    data: { search: { result: [0, 1, 2].map(() => ({ url: '/dr/someone/', centers: [] })) } },
  }),
}));
jest.mock('@/common/hooks/useCustomize', () => ({ __esModule: true, default: () => ({}) }));
jest.mock('@/common/hooks/useModal', () => ({
  __esModule: true,
  default: () => ({ handleOpen: jest.fn(), modalProps: { isOpen: false, onClose: jest.fn() } }),
}));
jest.mock('@/modules/profile/hooks/useDoctorRateDetails', () => ({
  useRaviCardRate: () => ({}),
  doctorSlugFromSearchHit: () => 'someone',
}));
jest.mock('@/modules/search/hooks/useSearchRouting', () => ({
  useSearchRouting: () => ({ changeRoute: jest.fn() }),
}));
jest.mock('@/modules/search/components/card/card', () => ({ __esModule: true, default: () => null }));
jest.mock('@/common/components/atom/modal', () => ({ __esModule: true, default: () => null }));

// eslint-disable-next-line @typescript-eslint/no-var-requires
const SubstituteDoctorButton = require('./SubstituteDoctorButton').default;

// Hardening, not a fixed incident: every builder of `expertises` emits `group_expertises` today
// (getAggregatedProfileData, overwriteProfileData), so no production path is known to hit this.
// The guard stays because the read was unguarded; this test just pins it.
const expertisesProp: any = {};

const openModalEvents = () =>
  sendEvent.mock.calls.filter(([arg]) => String(arg?.type).endsWith('-open-modal'));

describe('substitute popup auto-open telemetry', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    sendEvent.mockClear();
  });
  afterEach(() => jest.useRealTimers());

  it('labels every open with the online-first variant (payload unchanged after the flag removal)', () => {
    render(<SubstituteDoctorButton displayName="د" expertises={expertisesProp} autoOpenDelay={6000} />);
    act(() => {
      jest.advanceTimersByTime(6000);
    });
    expect(openModalEvents()).toHaveLength(1);
    expect(openModalEvents()[0][0].event.variant).toBe('online-first');
  });

  it('does not count a modal view when the visitor leaves before it opens', () => {
    const view = render(<SubstituteDoctorButton displayName="د" expertises={expertisesProp} autoOpenDelay={6000} />);
    view.unmount();
    act(() => {
      jest.advanceTimersByTime(6000);
    });
    expect(openModalEvents()).toHaveLength(0);
  });

  it('renders even when the profile has no group_expertises', () => {
    expect(() =>
      render(<SubstituteDoctorButton displayName="د" expertises={{}} autoOpenDelay={0} />),
    ).not.toThrow();
  });

  it('separates an auto-open from a button press', () => {
    render(<SubstituteDoctorButton displayName="د" expertises={expertisesProp} autoOpenDelay={6000} />);
    act(() => {
      jest.advanceTimersByTime(6000);
    });
    expect(openModalEvents()[0][0].event.trigger).toBe('auto');
  });
});
