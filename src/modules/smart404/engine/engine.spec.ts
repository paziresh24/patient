import { CATEGORIES } from '../__fixtures__/categories';
import { isBookable, matchName, SearchHit } from './match';
import { normalizeText } from './normalize';
import { buildSpecialtyIndex, parsePath, provinceCapital } from './parse';
import { resolveMissingPage, SearchFn } from './resolve';

const index = buildSpecialtyIndex(CATEGORIES);
const parse = (path: string) => parsePath(path, index);

const doctor = (title: string, city: string, expertise: string, url: string, actions = ['نوبت‌دهی']): SearchHit => ({
  id: url,
  type: 'doctor',
  prefix: 'دکتر',
  title,
  url,
  display_expertise: expertise,
  centers: [{ city_name: city }],
  actions: actions.map(action => ({ title: action })),
});

describe('normalizeText', () => {
  it('unifies Arabic letters, Persian digits and ZWNJ', () => {
    expect(normalizeText('دكتر علي‌رضا ۱۲')).toBe('دکتر علی رضا 12');
  });
});

describe('parsePath', () => {
  it('reads a real doctor slug: name only, the number suffix dropped', () => {
    const parsed = parse('/dr/%D8%AF%DA%A9%D8%AA%D8%B1-%D8%BA%D9%84%D8%A7%D9%85%D8%B1%D8%B6%D8%A7-%D8%A7%D9%85%DB%8C%D9%86%DB%8C-7/');
    expect(parsed.kind).toBe('doctor');
    expect(parsed.nameTokens).toEqual(['غلامرضا', 'امینی']);
    expect(parsed.city).toBeUndefined();
    expect(parsed.specialty).toBeUndefined();
  });

  it('reads name, specialty and city when the slug carries them', () => {
    const parsed = parse('/dr/دکتر-سهراب-سپهری-متخصص-قلب-تهران');
    expect(parsed.nameTokens).toEqual(['سهراب', 'سپهری']);
    expect(parsed.specialty?.slug).toBe('cardiovascular');
    expect(parsed.city?.slug).toBe('tehran');
  });

  it('prefers the longest specialty phrase («مغز و اعصاب» over «مغز»)', () => {
    const parsed = parse('/dr/دکتر-محمدرضا-شمس-متخصص-مغز-و-اعصاب-2');
    expect(parsed.nameTokens).toEqual(['محمدرضا', 'شمس']);
    expect(parsed.specialty?.slug).toBe('neurology');
  });

  it('does not take a first name that is also a city («بهار») as the city', () => {
    const parsed = parse('/dr/دکتر-بهار-احمدی-0');
    expect(parsed.nameTokens).toEqual(['بهار', 'احمدی']);
    expect(parsed.city).toBeUndefined();
  });

  it('keeps a three-word name whole', () => {
    expect(parse('/dr/دکتر-سید-محمد-رضا-حسینی').nameTokens).toEqual(['محمد', 'رضا', 'حسینی']);
  });

  it('marks numeric and latin slugs', () => {
    expect(parse('/dr/109482').numeric).toBe(true);
    const latin = parse('/dr/dr-hamid-rezaei');
    expect(latin.latin).toBe(true);
    expect(latin.nameTokens).toEqual(['hamid', 'rezaei']);
  });

  it('a doctor office center («مطب دکتر …») is looked up as the doctor', () => {
    const parsed = parse('/center/مطب-دکتر-غلامرضا-امینی/');
    expect(parsed.kind).toBe('doctor');
    expect(parsed.nameTokens).toEqual(['غلامرضا', 'امینی']);
  });

  it('a hospital slug keeps its type and city', () => {
    const parsed = parse('/center/بیمارستان-نور-افشار-تهران');
    expect(parsed.kind).toBe('center');
    expect(parsed.centerType).toBe('بیمارستان');
    expect(parsed.city?.slug).toBe('tehran');
  });

  it('an old search route: real city kept, specialty read from a word inside the segment', () => {
    const parsed = parse('/s/tehran/heart-doctors-old/');
    expect(parsed.kind).toBe('search');
    expect(parsed.city?.slug).toBe('tehran');
    expect(parsed.specialtyGuess?.slug).toBe('cardiovascular');
  });

  it('a typo in a search route is matched to the closest real one', () => {
    const parsed = parse('/s/tehrann/cardiovasculer/');
    expect(parsed.cityGuess?.slug).toBe('tehran');
    expect(parsed.specialtyGuess?.slug).toBe('cardiovascular');
  });

  it('gone center with no city in the address → no centers of random provinces, a search box instead', async () => {
    const calls: string[] = [];
    const result = await resolveMissingPage('/center/کلینیک-فوق-تخصصی-نور-old', fakeSearch({}, calls));
    expect(result.scenario).toBe('center_gone');
    expect(result.name).toBe('کلینیک فوق تخصصی نور');
    expect(result.sections).toEqual([]);
    expect(calls.some(call => call.endsWith('centers'))).toBe(false);
    expect(result.searchText).toBe('');
  });

  it('appointment links and everything else', () => {
    expect(parse('/receipt/abc').kind).toBe('appointment');
    expect(parse('/factor/x').kind).toBe('appointment');
    expect(parse('/blog/123').kind).toBe('other');
    expect(parse('/دکتر-علی-رضایی').kind).toBe('doctor');
  });
});

describe('provinceCapital', () => {
  it('Tabas → its province capital; a capital has none', () => {
    const tabas = parse('/dr/دکتر-کاظم-مروتی-متخصص-مغز-و-اعصاب-طبس').city!;
    expect(tabas.slug).toBe('tabas');
    expect(provinceCapital(tabas)?.slug).toBeDefined();
    expect(provinceCapital(parse('/dr/دکتر-علی-رضایی-متخصص-قلب-تهران').city!)).toBeUndefined();
  });
});

describe('matchName', () => {
  it('exact only for the very same words in the same order', () => {
    expect(matchName(['غلامرضا', 'امینی'], 'غلامرضا امینی')).toBe('exact');
    expect(matchName(['غلامرضا', 'امینی'], 'دکتر غلامرضا امینی')).toBe('exact');
    expect(matchName(['غلامرضا', 'امینى'].map(normalizeText), 'غلامرضا امینی')).toBe('exact');
  });
  it('a one-letter difference, another order or one more word is only «near» — never the same doctor', () => {
    expect(matchName(['علی', 'محمدی'], 'علی احمدی')).toBe('near');
    expect(matchName(['کریمی', 'علی'], 'علی کرمی')).toBe('near');
    expect(matchName(['امینی', 'غلامرضا'], 'غلامرضا امینی')).toBe('near');
    expect(matchName(['محمد', 'احمدی'], 'محمد احمدی راد')).toBe('near');
  });
  it('none otherwise, and never a throw on odd data', () => {
    expect(matchName(['سهراب', 'سپهری'], 'ساسان سپهری')).toBe('none');
    expect(matchName(['سپهری'], 'سپهری')).toBe('none');
    expect(matchName(['علی', 'رضایی'], undefined)).toBe('none');
    expect(matchName(['علی', 'رضایی'], 42)).toBe('none');
  });
});

describe('isBookable', () => {
  it('internet booking or online visit, not phone-only', () => {
    expect(isBookable(doctor('a', 'b', 'c', '/x', ['نوبت‌دهی']))).toBe(true);
    expect(isBookable(doctor('a', 'b', 'c', '/x', ['ویزیت آنلاین']))).toBe(true);
    expect(isBookable(doctor('a', 'b', 'c', '/x', ['نوبت دهی تلفنی']))).toBe(false);
  });
});

/** A fake of the site search: route → hits; `ir` with no text also returns the categories. */
const fakeSearch =
  (routes: Record<string, SearchHit[]>, calls: string[] = []): SearchFn =>
  async (route, query) => {
    const key = [
      route,
      query?.text && `text=${query.text}`,
      query?.turn_type && `turn_type=${query.turn_type}`,
      query?.result_type && 'centers',
    ]
      .filter(Boolean)
      .join('?');
    calls.push(key);
    return { result: routes[key] ?? [], categories: route === 'ir' && !query ? CATEGORIES : undefined };
  };

describe('resolveMissingPage', () => {
  it('one doctor with the same name elsewhere → moved, with a 301 advice to the live slug', async () => {
    const live = doctor('غلامرضا امینی', 'تهران', 'متخصص قلب', '/dr/دکتر-غلامرضا-امینی-0/');
    const result = await resolveMissingPage(
      '/dr/دکتر-غلامرضا-امینی-7/',
      fakeSearch({ 'ir?text=غلامرضا امینی': [live, doctor('آناهیتا امینی', 'شیراز', 'روانپزشک', '/dr/a/')] }),
    );
    expect(result.scenario).toBe('doctor_moved');
    expect(result.sections[0].hits).toEqual([live]);
    expect(result.serverAdvice).toEqual({ status: 301, location: '/dr/دکتر-غلامرضا-امینی-0/' });
  });

  it('an exact namesake with another slug is offered, but no redirect (it may be a different person)', async () => {
    const other = doctor('غلامرضا امینی', 'تهران', 'متخصص قلب', '/dr/دکتر-غلامرضا-امینی-فرد-0/');
    const result = await resolveMissingPage('/dr/دکتر-غلامرضا-امینی-7/'.replace('-7', '-x-7'), fakeSearch({}));
    expect(result.scenario).not.toBe('doctor_moved');
    const renamed = await resolveMissingPage(
      '/dr/غلامرضا-امینی/',
      fakeSearch({ 'ir?text=غلامرضا امینی': [{ ...other, url: '/dr/دکتر-غلامرضا-امینی-قلب/' }] }),
    );
    expect(renamed.scenario).toBe('doctor_moved');
    expect(renamed.title).toBe('دکتر غلامرضا امینی در پذیرش۲۴ فعال است');
    expect(renamed.serverAdvice).toEqual({ status: 404 });
  });

  it('a surname one letter away is never «moved» (علی محمدی ≠ علی احمدی)', async () => {
    const result = await resolveMissingPage(
      '/dr/دکتر-علی-محمدی/',
      fakeSearch({ 'ir?text=علی محمدی': [doctor('علی احمدی', 'تهران', 'قلب', '/dr/x/')] }),
    );
    expect(result.scenario).toBe('doctor_homonyms');
    expect(result.title).toBe('منظورتان دکتر علی احمدی است؟');
    expect(result.serverAdvice.status).toBe(404);
  });

  it('a deleted page (410) never says «moved»: the namesake is only asked about', async () => {
    const live = doctor('غلامرضا امینی', 'تهران', 'متخصص قلب', '/dr/دکتر-غلامرضا-امینی-0/');
    const result = await resolveMissingPage('/dr/دکتر-غلامرضا-امینی-7/', fakeSearch({ 'ir?text=غلامرضا امینی': [live] }), { status: 410 });
    expect(result.scenario).toBe('doctor_homonyms');
    expect(result.serverAdvice.status).toBe(404);
  });

  it('broken percent-encoding and huge paths: no junk name, no giant query', async () => {
    expect(parse('/dr/%E0%A4%A').nameTokens).toEqual([]);
    const calls: string[] = [];
    const huge = '/dr/' + Array.from({ length: 20000 }, (_, i) => `نام${i}`).join('-');
    const result = await resolveMissingPage(huge, fakeSearch({}, calls));
    expect(result.scenario).toBe('doctor_gone_unknown');
    expect(Math.max(...calls.map(call => call.length))).toBeLessThan(400);
  });

  it('categories or hits with missing fields never throw', async () => {
    const odd: SearchFn = async route =>
      route === 'ir'
        ? {
            result: [],
            categories: [
              { title: undefined as any, value: 'x' },
              { title: 'قلب و عروق', value: 'cardiovascular', sub: [[null as any, 'y']] },
            ],
          }
        : { result: [{ type: 'doctor', title: 7 as any, centers: 'x' as any, display_expertise: {} as any }] };
    const result = await resolveMissingPage('/dr/دکتر-سهراب-سپهری-متخصص-قلب-تهران', odd);
    expect(result.title).toBeTruthy();
  });

  it('several doctors with that exact name → homonyms, competitors never mixed in', async () => {
    const result = await resolveMissingPage(
      '/dr/دکتر-محمد-احمدی-999/',
      fakeSearch({
        'ir?text=محمد احمدی': [
          doctor('محمد احمدی', 'یزد', 'پزشک عمومی', '/dr/1/'),
          doctor('محمد احمدی', 'تبریز', 'قلب', '/dr/2/'),
          doctor('علی احمدی', 'تهران', 'قلب', '/dr/3/'),
        ],
      }),
    );
    expect(result.scenario).toBe('doctor_homonyms');
    expect(result.sections[0].hits.map(hit => hit.url)).toEqual(['/dr/1/', '/dr/2/']);
    expect(result.serverAdvice.status).toBe(404);
  });

  it('namesakes without any specialty (test or staff accounts) are left out', async () => {
    const result = await resolveMissingPage(
      '/dr/دکتر-محمد-احمدی-999/',
      fakeSearch({
        'ir?text=محمد احمدی': [
          doctor('محمد احمدی', 'تهران', '', '/dr/staff/'),
          doctor('محمد احمدی', 'یزد', 'پزشک عمومی', '/dr/1/'),
          doctor('محمد احمدی', 'تبریز', 'قلب', '/dr/2/'),
        ],
      }),
    );
    expect(result.sections[0].hits.map(hit => hit.url)).toEqual(['/dr/1/', '/dr/2/']);
  });

  it('a city in the address picks one namesake → moved', async () => {
    const result = await resolveMissingPage(
      '/dr/دکتر-محمد-احمدی-متخصص-قلب-تبریز',
      fakeSearch({
        'ir?text=محمد احمدی': [
          doctor('محمد احمدی', 'یزد', 'پزشک عمومی', '/dr/1/'),
          doctor('محمد احمدی', 'تبریز', 'متخصص قلب و عروق', '/dr/2/'),
        ],
      }),
    );
    expect(result.scenario).toBe('doctor_moved');
    expect(result.sections[0].hits[0].url).toBe('/dr/2/');
  });

  it('gone doctor with specialty and city → up to three bookable doctors there, in the search order', async () => {
    const list = [
      doctor('الف', 'تهران', 'قلب', '/dr/a/', ['نوبت دهی تلفنی']),
      doctor('ب', 'تهران', 'قلب', '/dr/b/'),
      doctor('پ', 'تهران', 'قلب', '/dr/c/', ['ویزیت آنلاین', 'نوبت‌دهی']),
      doctor('ت', 'تهران', 'قلب', '/dr/d/'),
      doctor('ث', 'تهران', 'قلب', '/dr/e/'),
    ];
    const result = await resolveMissingPage('/dr/دکتر-سهراب-سپهری-متخصص-قلب-تهران', fakeSearch({ 'tehran/cardiovascular': list }));
    expect(result.scenario).toBe('doctor_gone_alternatives');
    expect(result.sections[0].hits.map(hit => hit.url)).toEqual(['/dr/b/', '/dr/c/', '/dr/d/']);
    expect(result.sections[0].more?.href).toBe('/s/tehran/cardiovascular/');
    expect(result.actions[0].href).toBe('/s/?text=' + encodeURIComponent('سهراب سپهری'));
  });

  it('no doctor of that specialty in a small city → online visit + the province capital, never an empty list', async () => {
    const tabas = parse('/dr/x-y-متخصص-مغز-و-اعصاب-طبس').city!;
    const capital = provinceCapital(tabas)!;
    const calls: string[] = [];
    const result = await resolveMissingPage(
      '/dr/دکتر-کاظم-مروتی-متخصص-مغز-و-اعصاب-طبس',
      fakeSearch(
        {
          // the search widens to other cities by itself when Tabas has nobody: that is not «in Tabas»
          'tabas/neurology': [doctor('دیگر', 'سبزوار', 'مغز', '/dr/s/')],
          'ir/neurology?turn_type=consult': [doctor('آنلاین', 'تهران', 'مغز', '/dr/o/', ['ویزیت آنلاین'])],
          [`${capital.slug}/neurology`]: [doctor('حضوری', capital.name, 'مغز', '/dr/p/')],
        },
        calls,
      ),
    );
    expect(calls).toContain('tabas/neurology');
    expect(result.scenario).toBe('doctor_gone_no_local');
    expect(result.sections.map(section => section.id)).toEqual(['online', 'capital']);
    expect(result.sections.every(section => section.hits.length > 0)).toBe(true);
  });

  it('gone doctor with nothing but a name → no guessed specialty: search box with the name and specialty chips', async () => {
    const result = await resolveMissingPage('/dr/دکتر-فریدون-مشرقی/', fakeSearch({}));
    expect(result.scenario).toBe('doctor_gone_unknown');
    expect(result.sections).toEqual([]);
    expect(result.searchText).toBe('فریدون مشرقی');
    expect(result.chips?.length).toBe(8);
    expect(result.chips?.some(chip => chip.text === 'کرونا ویروس')).toBe(false);
    expect(result.actions.map(action => action.text)).toEqual(['صفحه اصلی']);
  });

  it('search route with an old segment → the right route and its doctors, 301 only when certain', async () => {
    const result = await resolveMissingPage(
      '/s/tehran/heart-doctors-old/',
      fakeSearch({ 'tehran/cardiovascular': [doctor('ب', 'تهران', 'قلب', '/dr/b/')] }),
    );
    expect(result.scenario).toBe('search_fix');
    expect(result.actions[0].href).toBe('/s/tehran/cardiovascular/');
    expect(result.serverAdvice.status).toBe(404);
  });

  it('appointment link → «نوبت‌های من», no phone-number lookup', async () => {
    const result = await resolveMissingPage('/receipt/broken', fakeSearch({}));
    expect(result.scenario).toBe('appointment');
    expect(result.actions[0].href).toBe('/patient/appointments/');
  });

  it('search failing → still a usable page (general chips may be empty, never a throw)', async () => {
    const result = await resolveMissingPage('/dr/دکتر-سهراب-سپهری-متخصص-قلب-تهران', async () => {
      throw new Error('down');
    });
    expect(result.scenario).toBe('doctor_gone_unknown');
    expect(result.searchText).toBe('سهراب سپهری');
  });
});
