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

  it('gone center → no strip of other centers, the search box holds the center\'s name', async () => {
    const calls: string[] = [];
    const result = await resolveMissingPage('/center/کلینیک-فوق-تخصصی-نور-old', fakeSearch({}, calls));
    expect(result.scenario).toBe('center_gone');
    expect(result.name).toBe('کلینیک فوق تخصصی نور');
    expect(result.sections).toEqual([]);
    expect(calls.some(call => call.endsWith('centers'))).toBe(false);
    expect(result.searchText).toBe('کلینیک فوق تخصصی نور');
  });

  it('appointment links and everything else', () => {
    expect(parse('/receipt/abc').kind).toBe('appointment');
    expect(parse('/factor/x').kind).toBe('appointment');
    expect(parse('/blog/123').kind).toBe('other');
    expect(parse('/دکتر-علی-رضایی').kind).toBe('doctor');
  });
});

describe('office links (the profile address card, 2026-11-11: 96% of the profile 404s)', () => {
  it.each([
    ['/dr/مطب-دکتر-بنیامین-رحیمی/', ['بنیامین', 'رحیمی'], undefined],
    ['/dr/محل-کار-دکتر-آرش-خوش-قلب/', ['آرش', 'خوش', 'قلب'], undefined],
    ['/dr/متخصص-پزشکی-دکتر-مریم-غروی/', ['مریم', 'غروی'], undefined],
    ['/dr/دکترا-پزشکی-عمومی-دکتر-فاطمه-اشتری/', ['فاطمه', 'اشتری'], undefined],
    ['/dr/مطب-دکتر-ناصر-علیزاده-حقیقی-در-تهران/', ['ناصر', 'علیزاده', 'حقیقی'], 'tehran'],
    ['/dr/مطب-احمد-صمدی-نسب/', ['احمد', 'صمدی', 'نسب'], undefined],
    ['/center/مطب-دکتر-غلامرضا-امینی/', ['غلامرضا', 'امینی'], undefined],
  ])('%s → the doctor %j', (path, name, city) => {
    const parsed = parse(path);
    expect(parsed.kind).toBe('doctor');
    expect(parsed.office).toBe(true);
    expect(parsed.nameTokens).toEqual(name);
    expect(parsed.city?.slug).toBe(city);
    expect(parsed.specialty).toBeUndefined();
  });

  it('a specialty word inside a real name is a name («دکتر آرش خوش قلب»), not «قلب و عروق»', () => {
    const parsed = parse('/dr/دکتر-آرش-خوش-قلب/');
    expect(parsed.nameTokens).toEqual(['آرش', 'خوش', 'قلب']);
    expect(parsed.specialty).toBeUndefined();
  });

  it('an office whose doctor has namesakes: the site says which one (/center/<slug> → 301), no guessing', async () => {
    const a = doctor('محسن قاسمی', 'تهران', 'قلب', '/dr/دکتر-محسن-قاسمی-1/');
    const b = doctor('محسن قاسمی', 'مشهد', 'پوست', '/dr/دکتر-محسن-قاسمی-7/');
    const asked: string[] = [];
    const result = await resolveMissingPage('/dr/مطب-دکتر-محسن-قاسمی/', fakeSearch({ 'ir?text=محسن قاسمی': [a, b] }), {
      probeCenter: async slug => {
        asked.push(slug);
        return '/dr/%D8%AF%DA%A9%D8%AA%D8%B1-%D9%85%D8%AD%D8%B3%D9%86-%D9%82%D8%A7%D8%B3%D9%85%DB%8C-7/';
      },
    });
    expect(asked).toEqual(['مطب-دکتر-محسن-قاسمی']);
    expect(result.scenario).toBe('doctor_office');
    expect(result.sections[0].hits).toEqual([b]);
  });

  it('the site names the office doctor but the name search does not bring that page → still that page, never a namesake', async () => {
    const other = doctor('محسن قاسمی', 'تهران', 'قلب', '/dr/دکتر-محسن-قاسمی-1/');
    const result = await resolveMissingPage('/dr/مطب-دکتر-محسن-قاسمی/', fakeSearch({ 'ir?text=محسن قاسمی': [other] }), {
      probeCenter: async () => '/dr/دکتر-محسن-قاسمی-9/',
    });
    expect(result.scenario).toBe('doctor_office');
    expect(result.sections).toEqual([]);
    expect(result.actions[0].href).toBe('/dr/دکتر-محسن-قاسمی-9/');
  });

  it('the far «دکتر» of a long office slug is found («متخصص-بیماریهای-مغز-و-اعصاب-دکتر-…»)', () => {
    const parsed = parse('/dr/متخصص-بیماریهای-مغز-و-اعصاب-دکتر-امیر-بهادرزاده/');
    expect(parsed.office).toBe(true);
    expect(parsed.nameTokens).toEqual(['امیر', 'بهادرزاده']);
  });

  it('the probe failing (network, timeout): a namesake is only asked about, never «moved» or «صفحه تازه»', async () => {
    const live = doctor('بنیامین رحیمی', 'تهران', 'پوست', '/dr/دکتر-بنیامین-رحیمی/');
    const result = await resolveMissingPage('/dr/مطب-دکتر-بنیامین-رحیمی-در-تهران/', fakeSearch({ 'ir?text=بنیامین رحیمی': [live] }), {
      probeCenter: async () => {
        throw new Error('timeout');
      },
    });
    expect(result.scenario).toBe('doctor_moved');
    expect(result.markLine).toBe('این صفحه پیدا نشد');
    expect(result.title).toBe('دنبال دکتر بنیامین رحیمی بودید؟');
    expect(result.serverAdvice).toEqual({ status: 404 });
  });

  it('the site answering «no doctor» for the office is never overruled by a namesake', async () => {
    const live = doctor('بنیامین رحیمی', 'تهران', 'پوست', '/dr/دکتر-بنیامین-رحیمی/');
    const result = await resolveMissingPage('/dr/مطب-دکتر-بنیامین-رحیمی-در-تهران/', fakeSearch({ 'ir?text=بنیامین رحیمی': [live] }), {
      probeCenter: async () => undefined,
    });
    expect(result.scenario).not.toBe('doctor_office');
    expect(result.serverAdvice.status).not.toBe(301);
  });

  it('an office under /center/ (no probe there) never advises a redirect, to itself or anywhere', async () => {
    const live = doctor('بنیامین رحیمی', 'تهران', 'پوست', '/dr/دکتر-بنیامین-رحیمی/');
    const result = await resolveMissingPage('/center/مطب-دکتر-بنیامین-رحیمی-در-تهران/', fakeSearch({ 'ir?text=بنیامین رحیمی': [live] }));
    expect(result.scenario).toBe('doctor_moved');
    expect(result.serverAdvice).toEqual({ status: 404 });
  });

  it.each([
    ['/dr/sayed-ali/reviews/', 'آدرس این مطب'],
    ['/dr/dr-ali-rezaei-0/', 'آدرس این مطب'],
    ['/dr/%D8%AF%DA%A9%D8%AA%D8%B1--%D8%B9%D9%84%DB%8C-%D8%B1%D8%B6%D8%A7%DB%8C%DB%8C-3/reviews/', 'آدرس مطب دکتر علی رضایی'],
  ])('the doctor name from the site\'s target %s is clean', async (target, title) => {
    const result = await resolveMissingPage('/dr/-بیمارستان--102/', fakeSearch({}), { probeCenter: async () => target });
    expect(result.title).toBe(title);
  });

  it('courtesy words and a one-word name before a specialty: «مطب-دکتر-خانم-مریم-غروی»', () => {
    expect(parse('/dr/مطب-دکتر-خانم-مریم-غروی/').nameTokens).toEqual(['مریم', 'غروی']);
  });

  it.each([
    ['/dr/مطب-دکتر-مریم-غروی-متخصص-زنان/', undefined],
    ['/dr/مطب-دکتر-مریم-غروی-تهران/', 'tehran'],
    ['/dr/مطب-دکتر-مریم-غروی-متخصص-زنان-در-تهران/', 'tehran'],
  ])('an office slug that ends in a specialty or a city keeps only the name: %s', (path, city) => {
    const parsed = parse(path);
    expect(parsed.office).toBe(true);
    expect(parsed.nameTokens).toEqual(['مریم', 'غروی']);
    expect(parsed.city?.slug).toBe(city);
  });

  it('an extra segment after the slug (/reviews/) never becomes the probed office or the 301 target', async () => {
    const asked: string[] = [];
    const live = doctor('علی رضایی', 'تهران', 'قلب', '/dr/دکتر-علی-رضایی-3/');
    const result = await resolveMissingPage('/dr/مطب-دکتر-علی-رضایی/reviews/', fakeSearch({ 'ir?text=علی رضایی': [live] }), {
      probeCenter: async slug => {
        asked.push(slug);
        return '/dr/دکتر-علی-رضایی-3/';
      },
    });
    expect(asked).toEqual(['مطب-دکتر-علی-رضایی']);
    expect(result.serverAdvice).toEqual({ status: 301, location: '/center/مطب-دکتر-علی-رضایی/' });
  });

  it('an office link under /center/ is not probed again (the probe would fetch the very page that answered 404)', async () => {
    const asked: string[] = [];
    await resolveMissingPage('/center/مطب-دکتر-علی-رضایی/', fakeSearch({}), {
      probeCenter: async slug => {
        asked.push(slug);
        return undefined;
      },
    });
    expect(asked).toEqual([]);
  });

  it('the address names a city and the only exact namesake is elsewhere → asked, never «the same doctor»', async () => {
    const shiraz = doctor('علی رضایی', 'شیراز', 'قلب', '/dr/دکتر-علی-رضایی-3/');
    const office = await resolveMissingPage('/dr/مطب-دکتر-علی-رضایی-در-تهران/', fakeSearch({ 'ir?text=علی رضایی': [shiraz] }));
    expect(office.scenario).toBe('doctor_homonyms');
    expect(office.serverAdvice.status).toBe(404);
    expect(office.subtitle).toContain('غیر از تهران');
    const plain = await resolveMissingPage('/dr/دکتر-علی-رضایی-متخصص-قلب-تهران/', fakeSearch({ 'ir?text=علی رضایی': [shiraz] }));
    expect(plain.scenario).toBe('doctor_homonyms');
  });

  it('an oddly named office slug («-بیمارستان--102»): the site names the doctor, the name comes from that page', async () => {
    const rasouli = doctor('محمدرضا رسولی', 'تهران', 'قلب', '/dr/%D8%AF%DA%A9%D8%AA%D8%B1--%D9%85%D8%AD%D9%85%D8%AF%D8%B1%D8%B6%D8%A7-%D8%B1%D8%B3%D9%88%D9%84%DB%8C/');
    const result = await resolveMissingPage('/dr/-بیمارستان--102/', fakeSearch({ 'ir?text=محمدرضا رسولی': [rasouli] }), {
      probeCenter: async () => '/dr/دکتر--محمدرضا-رسولی/',
    });
    expect(result.scenario).toBe('doctor_office');
    expect(result.title).toBe('آدرس مطب دکتر محمدرضا رسولی');
    expect(result.sections[0].hits).toEqual([rasouli]);
    expect(result.serverAdvice).toEqual({ status: 301, location: '/center/-بیمارستان--102/' });
  });

  it('a doctor link the site does not know as a center goes on as before (moved, namesakes, gone)', async () => {
    const live = doctor('غلامرضا امینی', 'تهران', 'قلب', '/dr/دکتر-غلامرضا-امینی-7/');
    const result = await resolveMissingPage('/dr/دکتر-غلامرضا-امینی/', fakeSearch({ 'ir?text=غلامرضا امینی': [live] }), {
      probeCenter: async () => undefined,
    });
    expect(result.scenario).toBe('doctor_moved');
  });

  it('a numeric /dr/ link is never probed (no center has a bare number for a slug)', async () => {
    const asked: string[] = [];
    await resolveMissingPage('/dr/109482/', fakeSearch({}), { probeCenter: async slug => (asked.push(slug), undefined) });
    expect(asked).toEqual([]);
  });

  it('the office of one doctor the site names → that doctor, with a 301 advice to the office page under /center/', async () => {
    const live = doctor('بنیامین رحیمی', 'تهران', 'متخصص پوست', '/dr/دکتر-بنیامین-رحیمی/');
    const result = await resolveMissingPage('/dr/مطب-دکتر-بنیامین-رحیمی-در-تهران/', fakeSearch({ 'ir?text=بنیامین رحیمی': [live] }), {
      probeCenter: async () => '/dr/دکتر-بنیامین-رحیمی/',
    });
    expect(result.scenario).toBe('doctor_office');
    expect(result.title).toBe('آدرس مطب دکتر بنیامین رحیمی');
    expect(result.sections[0].hits).toEqual([live]);
    expect(result.serverAdvice).toEqual({ status: 301, location: '/center/مطب-دکتر-بنیامین-رحیمی-در-تهران/' });
  });
});

describe('only what the site really has (audit 2026-11-12)', () => {
  it.each(['/ap/x/', '/turn/x/', '/appointments/', '/track/x/'])('%s is not an appointment link (no such pages on the site)', async path => {
    const result = await resolveMissingPage(path, fakeSearch({}));
    expect(result.scenario).toBe('general');
  });

  it('a factor link → «نوبت‌های من», without promising an office address or every booking', async () => {
    const result = await resolveMissingPage('/factor/x/y/', fakeSearch({}));
    expect(result.scenario).toBe('appointment');
    expect(result.markLine).toBe('این صفحه نوبت باز نشد');
    expect(result.subtitle).not.toMatch(/آدرس|نشانی مطب|همه نوبت/);
  });

  it('a gone doctor never reads as «online booking is off» (a doctor without booking keeps a page)', async () => {
    const result = await resolveMissingPage('/dr/دکتر-فریدون-مشرقی/', fakeSearch({}));
    expect(result.markLine).toBe('این صفحه پیدا نشد');
    expect(result.subtitle).not.toContain('نوبت');
  });

  it('only an office the site itself named reads «جابه‌جا شده»', async () => {
    const office = await resolveMissingPage('/dr/-بیمارستان--102/', fakeSearch({}), { probeCenter: async () => '/dr/دکتر-علی-رضایی/' });
    expect(office.markLine).toBe('این صفحه جابه‌جا شده است');
    const live = doctor('غلامرضا امینی', 'تهران', 'قلب', '/dr/دکتر-غلامرضا-امینی-0/');
    const namesake = await resolveMissingPage('/dr/دکتر-غلامرضا-امینی-7/', fakeSearch({ 'ir?text=غلامرضا امینی': [live] }));
    expect(namesake.markLine).toBe('این صفحه پیدا نشد');
  });
});

describe('a removed doctor whose own data the site still has (Mohammad 2026-11-12)', () => {
  const office = { id: 'c1', type: 'center', title: 'مطب دکتر رضا آقاجانی', url: '/center/x/', display_address: '|تهران . الهیه . خیابان فرشته' } as SearchHit;
  const derm = [doctor('الف', 'تهران', 'پوست', '/dr/a/'), doctor('ب', 'تهران', 'پوست', '/dr/b/')];
  const routes = {
    'ir?text=رضا آقاجانی': [office],
    'tehran/dermatology': derm,
    'ir/dermatology?turn_type=consult': [doctor('آنلاین', 'رشت', 'پوست', '/dr/o/', ['ویزیت آنلاین'])],
  };

  it('its specialty in the city of its office, the city first; never a guess from the link', async () => {
    const result = await resolveMissingPage('/dr/دکتر-رضا-آقاجانی/', fakeSearch(routes), { lastKnown: async () => ({ specialty: 'متخصص پوست' }) });
    expect(result.scenario).toBe('doctor_deleted');
    expect(result.known).toEqual({ specialty: 'متخصص پوست', city: 'تهران' });
    expect(result.title).toBe('صفحه دکتر رضا آقاجانی برداشته شده است');
    expect(result.sections.map(section => section.id)).toEqual(['alternatives', 'online']);
    expect(result.sections[0].more?.href).toBe('/s/tehran/dermatology/');
    expect(result.serverAdvice.status).toBe(410);
  });

  it('the city is never read from another doctor whose office name only contains this name', async () => {
    const other = { ...office, id: 'c2', title: 'مطب دکتر علیرضا آقاجانی', display_address: '|شیراز . خیابان زند' } as SearchHit;
    const result = await resolveMissingPage('/dr/دکتر-رضا-آقاجانی/', fakeSearch({ ...routes, 'ir?text=رضا آقاجانی': [other] }), {
      lastKnown: async () => ({ specialty: 'متخصص پوست' }),
    });
    expect(result.scenario).toBe('doctor_deleted');
    expect(result.known?.city).toBeUndefined();
  });

  it('a live page of the very same doctor and specialty wins over «removed»', async () => {
    const live = doctor('رضا آقاجانی', 'تهران', 'متخصص پوست، مو و زیبایی', '/dr/دکتر-رضا-آقاجانی-1/');
    const result = await resolveMissingPage('/dr/دکتر-رضا-آقاجانی/', fakeSearch({ ...routes, 'ir?text=رضا آقاجانی': [office, live] }), {
      lastKnown: async () => ({ specialty: 'متخصص پوست' }),
    });
    expect(result.scenario).toBe('doctor_moved');
  });

  it('a link that never existed (no data) is not «removed»: the usual scenarios', async () => {
    const result = await resolveMissingPage('/dr/دکتر-رضا-آقاجانی/', fakeSearch(routes), { lastKnown: async () => undefined });
    expect(result.scenario).not.toBe('doctor_deleted');
  });

  it('the profile service failing is never a crash', async () => {
    const result = await resolveMissingPage('/dr/دکتر-رضا-آقاجانی/', fakeSearch(routes), {
      lastKnown: async () => {
        throw new Error('timeout');
      },
    });
    expect(result.scenario).not.toBe('doctor_deleted');
  });
});

describe('alternatives title', () => {
  it('phone-only doctors are never listed under «با نوبت اینترنتی»', async () => {
    const phone = doctor('رضا کریمی', 'تهران', 'قلب', '/dr/x/', ['تماس']);
    const result = await resolveMissingPage(
      '/dr/دکتر-سهراب-سپهری-متخصص-قلب-تهران',
      fakeSearch({ 'tehran/cardiovascular': [phone] }),
    );
    expect(result.scenario).toBe('doctor_gone_alternatives');
    expect(result.sections[0].title).not.toContain('نوبت اینترنتی');
  });

  it('city match is spelling-safe and looks at every center of the doctor', async () => {
    const twoCenters: SearchHit = {
      ...doctor('رضا کریمی', 'کرج', 'قلب', '/dr/y/'),
      centers: [{ city_name: 'کرج' }, { city_name: 'تهران' }],
    };
    const result = await resolveMissingPage(
      '/dr/دکتر-سهراب-سپهری-متخصص-قلب-تهران',
      fakeSearch({ 'tehran/cardiovascular': [twoCenters] }),
    );
    expect(result.scenario).toBe('doctor_gone_alternatives');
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
  it('one exact namesake with another number → asked («دنبال … بودید؟»), never a 301: the number is a namesake\'s, not a renumbering', async () => {
    const live = doctor('غلامرضا امینی', 'تهران', 'متخصص قلب', '/dr/دکتر-غلامرضا-امینی-0/');
    const result = await resolveMissingPage(
      '/dr/دکتر-غلامرضا-امینی-7/',
      fakeSearch({ 'ir?text=غلامرضا امینی': [live, doctor('آناهیتا امینی', 'شیراز', 'روانپزشک', '/dr/a/')] }),
    );
    expect(result.scenario).toBe('doctor_moved');
    expect(result.sections[0].hits).toEqual([live]);
    expect(result.title).toBe('دنبال دکتر غلامرضا امینی بودید؟');
    expect(result.serverAdvice).toEqual({ status: 404 });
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
    expect(renamed.title).toBe('دنبال دکتر غلامرضا امینی بودید؟');
    expect(renamed.serverAdvice).toEqual({ status: 404 });
  });

  it('a surname one letter away is never «moved» (علی محمدی ≠ علی احمدی)', async () => {
    const result = await resolveMissingPage(
      '/dr/دکتر-علی-محمدی/',
      fakeSearch({ 'ir?text=علی محمدی': [doctor('علی احمدی', 'تهران', 'قلب', '/dr/x/')] }),
    );
    expect(result.scenario).toBe('doctor_homonyms');
    expect(result.title).toBe('منظورتان یکی از این پزشکان است؟');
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

  it('gone doctor with specialty and city → online visit first (ghane §9.1), then three bookable doctors there, in the search order', async () => {
    const list = [
      doctor('الف', 'تهران', 'قلب', '/dr/a/', ['نوبت دهی تلفنی']),
      doctor('ب', 'تهران', 'قلب', '/dr/b/'),
      doctor('پ', 'تهران', 'قلب', '/dr/c/', ['ویزیت آنلاین', 'نوبت‌دهی']),
      doctor('ت', 'تهران', 'قلب', '/dr/d/'),
      doctor('ث', 'تهران', 'قلب', '/dr/e/'),
    ];
    const online = [doctor('آنلاین', 'شیراز', 'قلب', '/dr/o/', ['ویزیت آنلاین'])];
    const result = await resolveMissingPage(
      '/dr/دکتر-سهراب-سپهری-متخصص-قلب-تهران',
      fakeSearch({ 'tehran/cardiovascular': list, 'ir/cardiovascular?turn_type=consult': online }),
    );
    expect(result.scenario).toBe('doctor_gone_alternatives');
    expect(result.sections.map(section => section.id)).toEqual(['online', 'alternatives']);
    expect(result.sections[0].lead).toContain('اگر بخواهید');
    expect(result.sections[1].hits.map(hit => hit.url)).toEqual(['/dr/b/', '/dr/c/', '/dr/d/']);
    expect(result.sections[1].more?.href).toBe('/s/tehran/cardiovascular/');
    expect(result.actions[0].href).toBe('/s/?text=' + encodeURIComponent('سهراب سپهری'));
  });

  it('no doctor of that specialty in a small city → online visit only; no «province capital» row (the site has none)', async () => {
    const calls: string[] = [];
    const result = await resolveMissingPage(
      '/dr/دکتر-کاظم-مروتی-متخصص-مغز-و-اعصاب-طبس',
      fakeSearch(
        {
          // the search widens to other cities by itself when Tabas has nobody: that is not «in Tabas»
          'tabas/neurology': [doctor('دیگر', 'سبزوار', 'مغز', '/dr/s/')],
          'ir/neurology?turn_type=consult': [doctor('آنلاین', 'تهران', 'مغز', '/dr/o/', ['ویزیت آنلاین'])],
        },
        calls,
      ),
    );
    expect(calls).toContain('tabas/neurology');
    expect(result.scenario).toBe('doctor_gone_no_local');
    expect(result.sections.map(section => section.id)).toEqual(['online']);
    expect(result.subtitle).not.toContain('نداریم');
    expect(result.sections.every(section => section.hits.length > 0)).toBe(true);
  });

  it('gone doctor with nothing but a name → no guessed specialty: search box with the name and specialty chips', async () => {
    const result = await resolveMissingPage('/dr/دکتر-فریدون-مشرقی/', fakeSearch({}));
    expect(result.scenario).toBe('doctor_gone_unknown');
    expect(result.sections).toEqual([]);
    expect(result.searchText).toBe('فریدون مشرقی');
    expect(result.chips?.length).toBe(CATEGORIES.length - 1); // every group but «کرونا ویروس», in the site's order
    expect(result.chips?.[0].text).toBe(CATEGORIES[0].title);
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
