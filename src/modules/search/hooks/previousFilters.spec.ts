jest.mock('./useFilterChange', () => ({ useFilterChange: () => ({ filters: {} }) }));
jest.mock('./useSearch', () => ({ useSearch: () => ({ filters: [] }) }));
jest.mock('../components/filters/sort', () => ({ freeturnItems: { all: 'هر زمان', today: 'امروز', tomorrow: 'تا فردا' } }));

import { forgetPrevious, loadPrevious, offerable, pickEntries, rememberFilters, resetPreviousFilters } from './previousFilters';

const groups = [
  { name: 'area', type: 'radio', title: 'محله', items: [{ title: 'ونک', value: 'vanak', href: '/s/tehran/dermatology/vanak/' }] },
  { name: 'gender', type: 'radio', title: 'جنسیت پزشک', items: [{ title: 'آقا', value: 'male' }, { title: 'خانم', value: 'female' }] },
  { name: 'turn_type', type: 'radio', title: 'خدمت', items: [{ title: 'x', value: 'consult' }] },
  { name: 'good_behave_doctor', type: 'switch', title: 'خوش برخورد', items: [] },
  { name: 'less_waiting_time_doctor', type: 'switch', title: 'کمترین معطلی', items: [], disabled: true },
];

describe('previous filters', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetPreviousFilters();
  });

  it('picks everything that is chosen, with its label: neighbourhood and first free turn included; the sort is not a filter', () => {
    const picked = pickEntries(groups, { area: 'vanak', gender: 'female', turn_type: 'consult', good_behave_doctor: 'true', freeturn: 'today', sortBy: 'x' });
    expect(picked).toEqual([
      { name: 'area', value: 'vanak', label: 'ونک' },
      { name: 'gender', value: 'female', label: 'خانم' },
      { name: 'turn_type', value: 'consult', label: 'ویزیت آنلاین' },
      { name: 'good_behave_doctor', value: 'true', label: 'خوش برخورد' },
      { name: 'freeturn', value: 'today', label: 'امروز' },
    ]);
    expect(pickEntries(groups, { freeturn: 'all' })).toEqual([]);
  });

  it('the neighbourhood is offered only where this search lists it; the first free turn everywhere', () => {
    const previous = [
      { name: 'area', value: 'vanak', label: 'ونک' },
      { name: 'freeturn', value: 'today', label: 'امروز' },
    ];
    expect(offerable(previous, groups, {}).map(e => e.name)).toEqual(['area', 'freeturn']);
    expect(offerable(previous, groups.filter(g => g.name !== 'area'), {}).map(e => e.name)).toEqual(['freeturn']);
    expect(offerable(previous, groups, { area: 'vanak', freeturn: 'today' })).toEqual([]);
  });

  it('the specialty is kept, and offered only while no specialty is chosen', () => {
    const cats = [{ title: 'پوست و مو', value: 'dermatology', url: '/s/tehran/dermatology/' }];
    expect(pickEntries(groups, {}, cats[0])[0]).toEqual({ name: 'category', value: 'dermatology', label: 'پوست و مو' });
    const previous = [{ name: 'category', value: 'dermatology', label: 'پوست و مو' }, { name: 'gender', value: 'female', label: 'خانم' }];
    expect(offerable(previous, groups, {}, cats, false).map(e => e.name)).toEqual(['category', 'gender']);
    expect(offerable(previous, groups, {}, cats, true).map(e => e.name)).toEqual(['gender']); // on another specialty's page
    expect(offerable(previous, groups, {}, [], false).map(e => e.name)).toEqual(['gender']); // this search has no such specialty
  });

  it('opening a specialty page with no filter keeps the last filters; a filter with no specialty keeps the last specialty', () => {
    rememberFilters([{ name: 'category', value: 'dermatology', label: 'پوست و مو' }, { name: 'gender', value: 'female', label: 'خانم' }]);
    rememberFilters([{ name: 'category', value: 'cardiovascular', label: 'قلب و عروق' }]);
    rememberFilters([{ name: 'good_behave_doctor', value: 'true', label: 'خوش برخورد' }]);
    resetPreviousFilters();
    expect(loadPrevious()).toEqual([
      { name: 'category', value: 'cardiovascular', label: 'قلب و عروق' },
      { name: 'good_behave_doctor', value: 'true', label: 'خوش برخورد' },
    ]);
  });

  it('offers on the next visit what was chosen on this one, not what was chosen a moment ago', () => {
    expect(loadPrevious()).toEqual([]);
    rememberFilters([{ name: 'gender', value: 'female', label: 'خانم' }]);
    expect(loadPrevious()).toEqual([]); // same visit: still the snapshot from the page load
    resetPreviousFilters(); // a new page load
    expect(loadPrevious()).toEqual([{ name: 'gender', value: 'female', label: 'خانم' }]);
  });

  it('an empty selection keeps the last one; forgetting clears it; an old or broken record is ignored', () => {
    rememberFilters([{ name: 'gender', value: 'female', label: 'خانم' }]);
    rememberFilters([]);
    resetPreviousFilters();
    expect(loadPrevious()).toHaveLength(1);
    forgetPrevious();
    expect(loadPrevious()).toEqual([]);
    resetPreviousFilters();
    expect(loadPrevious()).toEqual([]);

    window.localStorage.setItem('p24:search:previous-filters', JSON.stringify({ at: Date.now() - 31 * 24 * 3600 * 1000, items: [{ name: 'gender', value: 'female', label: 'خانم' }] }));
    resetPreviousFilters();
    expect(loadPrevious()).toEqual([]);
    window.localStorage.setItem('p24:search:previous-filters', '{broken');
    resetPreviousFilters();
    expect(loadPrevious()).toEqual([]);
  });

  it('offers only real options of this search that are not already chosen', () => {
    const previous = [
      { name: 'gender', value: 'female', label: 'خانم' },
      { name: 'turn_type', value: 'consult', label: 'ویزیت آنلاین' },
      { name: 'good_behave_doctor', value: 'true', label: 'خوش برخورد' },
      { name: 'less_waiting_time_doctor', value: 'true', label: 'کمترین معطلی' }, // no result now
      { name: 'degree', value: 'فلوشیپ', label: 'فلوشیپ' }, // this search has no such group
    ];
    expect(offerable(previous, groups, { turn_type: 'consult' }).map(e => e.name)).toEqual(['gender', 'good_behave_doctor']);
    // another value of the same filter is chosen now: the previous one is still an offer (it would replace it)
    expect(offerable(previous, groups, { gender: 'male' }).map(e => e.name)).toContain('gender');
  });
});
