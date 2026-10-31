import { stripCityFromOnlineLandingTitles, stripCitySuffix } from './onlineLandingTitles';

const list = [
  { type: 'group_expertise', title: 'استخوان و مفاصل شهرکرد', url: '/s/shahrekord/orthopedics/?turn_type=consult' },
  { type: 'group_expertise', title: 'زنان و زایمان شهرکرد', url: '/s/shahrekord/gynecology/?turn_type=consult' },
  { type: 'doctor', title: 'دکتر علی شهرکرد', url: '/dr/x' },
];

describe('stripCitySuffix', () => {
  it('removes only a trailing « <city>»', () => {
    expect(stripCitySuffix('استخوان و مفاصل شهرکرد', 'شهرکرد')).toBe('استخوان و مفاصل');
    expect(stripCitySuffix('شهرکرد', 'شهرکرد')).toBe('شهرکرد');
    expect(stripCitySuffix('شهرکرد و مفاصل', 'شهرکرد')).toBe('شهرکرد و مفاصل');
    expect(stripCitySuffix('استخوان', '')).toBe('استخوان');
  });
});

describe('stripCityFromOnlineLandingTitles', () => {
  it('strips the city from group titles of a city+online landing and keeps every url', () => {
    const out = stripCityFromOnlineLandingTitles(list, true, true, 'شهرکرد');
    expect(out.map(i => i.title)).toEqual(['استخوان و مفاصل', 'زنان و زایمان', 'دکتر علی شهرکرد']);
    expect(out.map(i => i.url)).toEqual(list.map(i => i.url));
  });
  it('leaves in-person landings, non-landing lists and unknown cities untouched (same reference)', () => {
    expect(stripCityFromOnlineLandingTitles(list, true, false, 'شهرکرد')).toBe(list);
    expect(stripCityFromOnlineLandingTitles(list, false, true, 'شهرکرد')).toBe(list);
    expect(stripCityFromOnlineLandingTitles(list, true, true, undefined)).toBe(list);
    expect(stripCityFromOnlineLandingTitles(list, true, true, 'تهران')).toBe(list);
  });
});
