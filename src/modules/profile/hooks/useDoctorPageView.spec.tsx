import { act, renderHook } from '@testing-library/react';
import { GrowthBook } from '@growthbook/growthbook-react';
import { useDoctorPageView } from './useDoctorPageView';

var mockPageView = jest.fn(); // eslint-disable-line no-var
jest.mock('@/modules/profile/events/pageView', () => ({ pageViewEvent: (...a: any[]) => mockPageView(...a) }));

const FLAGGED = 'dr-in-list';
const features = {
  ravi_show_external_rate: {
    defaultValue: false,
    rules: [{ condition: { slug: { $in: [FLAGGED] } }, force: true }],
  },
};

function makeInput(slug: string) {
  return {
    information: { id: `id-${slug}` },
    centers: [],
    expertises: {},
    history: {},
    feedbacks: [],
    isBulk: false,
    isWebView: false,
    features: { risman: false, risman_stale_dropped: false },
    viewer_user_id: undefined as string | undefined,
    enabledWidgets: [],
    slug,
  };
}

describe('useDoctorPageView', () => {
  beforeEach(() => mockPageView.mockReset());

  it.each([
    [FLAGGED, true],
    ['dr-not-in-list', false],
  ])('race: slug attr wiped as userPending flips → one event, flag for %s = %s', (slug, expected) => {
    const gb = new GrowthBook({ features, attributes: { slug } });
    const props = { userPending: true, input: makeInput(slug) };
    const { rerender } = renderHook(
      p =>
        useDoctorPageView({
          growthbook: gb,
          ready: gb.ready,
          userPending: p.userPending,
          progressivePending: false,
          input: p.input,
          informationDep: p.input.information.id,
        }),
      { initialProps: props },
    );
    expect(mockPageView).not.toHaveBeenCalled();

    // same commit: growthbookGlobalContext overwrites slug with the patient's (undefined) provider slug
    act(() => {
      gb.setAttributes({ ...gb.getAttributes(), slug: undefined });
      rerender({ userPending: false, input: { ...makeInput(slug), viewer_user_id: 'u1' } });
    });
    // later re-renders (slug restore, new objects) must not send again
    act(() => {
      gb.setAttributes({ ...gb.getAttributes(), slug });
      rerender({ userPending: false, input: { ...makeInput(slug), viewer_user_id: 'u1' } });
    });

    expect(mockPageView).toHaveBeenCalledTimes(1);
    const payload = mockPageView.mock.calls[0][0];
    expect(Object.keys(payload)).toEqual([
      'information',
      'centers',
      'expertises',
      'history',
      'feedbacks',
      'isBulk',
      'isWebView',
      'features',
      'viewer_user_id',
      'enabledWidgets',
      'slug',
    ]);
    expect(payload.features).toEqual({ ravi_show_external_rate: expected, risman: false, risman_stale_dropped: false });
    expect(Object.keys(payload.features)[0]).toBe('ravi_show_external_rate');
    expect(payload.viewer_user_id).toBe('u1');
    // global attributes untouched by the evaluation
    expect(gb.getAttributes().slug).toBe(slug);
  });

  it('waits for definitions and progressive completion; sends again for a new doctor', () => {
    const gb = new GrowthBook({ attributes: {} });
    const props = { ready: false, progressivePending: true, input: makeInput(FLAGGED) };
    const { rerender } = renderHook(
      p =>
        useDoctorPageView({
          growthbook: gb,
          ready: p.ready,
          userPending: false,
          progressivePending: p.progressivePending,
          input: p.input,
          informationDep: p.input.information.id,
        }),
      { initialProps: props },
    );
    rerender({ ...props, progressivePending: false });
    expect(mockPageView).not.toHaveBeenCalled();
    gb.setFeatures(features);
    rerender({ ready: true, progressivePending: false, input: makeInput(FLAGGED) });
    expect(mockPageView).toHaveBeenCalledTimes(1);
    expect(mockPageView.mock.calls[0][0].features.ravi_show_external_rate).toBe(true);
    rerender({ ready: true, progressivePending: false, input: makeInput('other') });
    expect(mockPageView).toHaveBeenCalledTimes(2);
    expect(mockPageView.mock.calls[1][0].features.ravi_show_external_rate).toBe(false);
  });
});
