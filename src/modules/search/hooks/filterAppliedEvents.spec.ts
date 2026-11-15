import { activeFilterMap, appliedFilterChanges, filterSurface, setCurrentFilterArm, trackAppliedFilters, trackFilter } from './filterRollout';

// Owner 2026-11-15: «روی تک‌تک کلیدهای فیلتر event بگذار … نوبت با کمک فیلتر را دقیق می‌خواهم». `filter_apply` is the tap; run 7
// showed a tap can be lost, so `filter_applied` is sent only when the filter is really in the page's address.
const sendEvent = jest.fn();
jest.mock('@/common/services/splunk', () => ({ splunkInstance: () => ({ sendEvent: (...a: unknown[]) => sendEvent(...a) }) }));

const sent = (type: string) => sendEvent.mock.calls.map(c => c[0]).filter(e => e.type === type).map(e => e.event);

beforeEach(() => {
  sendEvent.mockClear();
  window.history.replaceState(null, '', '/s/tehran/cardiovascular/');
  setCurrentFilterArm({ arm: 'new', device: 'mobile' });
});
afterEach(() => setCurrentFilterArm(null));

describe('activeFilterMap', () => {
  it('reads query filters, and the specialty and neighbourhood from the path', () => {
    expect(activeFilterMap('/s/tehran/dermatology/saadat-abad/?gender=female&sortBy=clinic_doctor_popular')).toEqual({
      category: 'dermatology',
      area: 'saadat-abad',
      gender: 'female',
      sortBy: 'clinic_doctor_popular',
    });
  });
  it('ignores what is not a filter: text, page, the preview switch, open sheets, tracking tags', () => {
    expect(activeFilterMap('/s/tehran/?text=قلب&page=2&filter_sheet_navid=1&sheets=filter-5&utm_source=x&nc=1')).toEqual({});
  });
});

describe('appliedFilterChanges', () => {
  it('a new filter and a changed value are applied; a missing one is removed', () => {
    expect(appliedFilterChanges({ gender: 'female', sortBy: 'a' }, { sortBy: 'b', freeturn: 'today' })).toEqual({
      applied: [
        { name: 'sortBy', value: 'b' },
        { name: 'freeturn', value: 'today' },
      ],
      removed: ['gender'],
    });
  });
});

describe('trackAppliedFilters', () => {
  it('sends filter_applied with the filter name and value once it is in the address', () => {
    trackAppliedFilters('/s/tehran/cardiovascular/', '/s/tehran/cardiovascular/?gender=female');
    expect(sent('filter_applied')).toEqual([expect.objectContaining({ name: 'gender', value: 'female', filter_arm: 'new', active_count: 2, ms_since_tap: -1 })]);
  });
  it('tells how long after the visitor’s own tap it happened', () => {
    trackFilter('filter_apply', { name: 'gender', value: 'female' });
    trackAppliedFilters('/s/tehran/cardiovascular/', '/s/tehran/cardiovascular/?gender=female');
    expect(sent('filter_applied')[0].ms_since_tap).toBeGreaterThanOrEqual(0);
  });
  it('a specialty or neighbourhood chosen (a path change) counts as its own filter', () => {
    trackAppliedFilters('/s/tehran/', '/s/tehran/dermatology/');
    trackAppliedFilters('/s/tehran/dermatology/', '/s/tehran/dermatology/saadat-abad/');
    expect(sent('filter_applied').map(e => e.name)).toEqual(['category', 'area']);
  });
  it('sends filter_unapplied when one goes off, and nothing when only the page number or an open sheet changed', () => {
    trackAppliedFilters('/s/tehran/?gender=female', '/s/tehran/');
    expect(sent('filter_unapplied')).toEqual([expect.objectContaining({ name: 'gender' })]);
    sendEvent.mockClear();
    trackAppliedFilters('/s/tehran/?gender=female', '/s/tehran/?gender=female&page=2&sheets=filter-1');
    expect(sendEvent).not.toHaveBeenCalled();
  });
  it('sends nothing for a visitor outside the rollout', () => {
    setCurrentFilterArm(null);
    trackAppliedFilters('/s/tehran/', '/s/tehran/?gender=female');
    expect(sendEvent).not.toHaveBeenCalled();
  });
});

describe('filterSurface', () => {
  it.each([
    ['', 'row'],
    ['?sheets=filter-5', 'chip_sheet'],
    ['?sheets=filter-4', 'chip_sheet'],
    ['?sheets=filter-1', 'full_sheet'],
    ['?sheets=filter-1,filter-2', 'category'],
  ])('%s → %s', (search, surface) => {
    window.history.replaceState(null, '', `/s/tehran/${search}`);
    expect(filterSurface()).toBe(surface);
  });
});
