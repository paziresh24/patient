import {
  __resetRealPrice,
  getRealInquiry,
  getRealService,
  getRealShare,
  inquiryToIns,
  insToCoverage,
  parseServices,
  registerVisitFeeV2Doctor,
  setRealService,
  verifiedIns,
} from './realPrice';

const SLUG = 'دکتر-آیدا-اردانی-0';
const UC = '3c7bfc72-a09a-4882-af1e-594e7961ae10';
const OWNER = '330782db-15c6-11eb-9a32-005056b09c11';
const SUPP: [string, string][] = [
  ['asia', 'بیمه آسیا'],
  ['day', 'بیمه دی'],
  ['iran', 'بیمه ایران'],
  ['iran-moein', 'بیمه ایران معین'],
];
const priceList = {
  centers: [
    {
      user_center_id: UC,
      rollout: true,
      services: [
        {
          service_id: 'visit-a',
          list_price: { amount: 110000 },
          category: 'in_person_visit',
          payment_method: 'online',
          pricing_rules: [
            { status: 'active', conditions: [{ attribute: 'secondary_coverage', operator: 'eq', value: { payer: 'asia' } }] },
          ],
        },
        {
          service_id: 'treat-b',
          list_price: { amount: 5000000 },
          category: 'treatment',
          payment_method: 'at_clinic',
          pricing_rules: [
            { status: 'active', conditions: [{ attribute: 'primary_coverage', operator: 'eq', value: { payer: 'tamin' } }] },
            { status: 'active', conditions: [{ attribute: 'primary_coverage', operator: 'eq', value: { payer: 'niruhaye-mosalah' } }] },
            { status: 'paused', conditions: [{ attribute: 'primary_coverage', operator: 'eq', value: { payer: 'salamat' } }] },
          ],
        },
        { service_id: 'visit-c', list_price: { amount: 100010 }, category: 'in_person_visit', payment_method: 'online', pricing_rules: [] },
      ],
    },
  ],
};

const flush = () => new Promise(r => setTimeout(r, 0));
let calls: string[];
beforeEach(() => {
  __resetRealPrice();
  sessionStorage.clear();
  calls = [];
});
const mockFetch = (handler: (url: string) => any) => {
  global.fetch = jest.fn((url: any) => {
    calls.push(String(url));
    const body = handler(String(url));
    return Promise.resolve({ ok: body !== undefined, status: body !== undefined ? 200 : 500, json: () => Promise.resolve(body) });
  }) as any;
};

describe('parseServices', () => {
  it('قیمت، جای پرداخت و بیمه‌های طرفِ قرارداد از قاعده‌های فعال', () => {
    const s = parseServices(priceList, UC);
    expect(s.map(x => [x.id, x.list_rial, x.place])).toEqual([
      ['visit-a', 110000, 'online'],
      ['treat-b', 5000000, 'office'],
      ['visit-c', 100010, 'online'],
    ]);
    expect(s[0].supp).toEqual(['asia']);
    expect(s[1].base).toEqual(['tamin', 'mosalah']); // niruhaye-mosalah ⇒ mosalah؛ قاعدهٔ متوقف حساب نمی‌شود
  });
});

describe('getRealService', () => {
  it('بی انتخاب: ارزان‌ترین ویزیتِ حضوری؛ با انتخاب: همان خدمت', async () => {
    mockFetch(u => (u.includes('/price-list') ? priceList : undefined));
    registerVisitFeeV2Doctor(SLUG, OWNER, 1);
    expect(getRealService(SLUG)).toBeNull(); // درخواست رفت
    await flush();
    expect(getRealService(SLUG)?.id).toBe('visit-c');
    setRealService(SLUG, 'treat-b', UC);
    expect(getRealService(SLUG)?.id).toBe('visit-c'); // پروفایل و جستجو: خدمتِ نوبتِ قبلی نمی‌چسبد
    window.history.pushState({}, '', '/factor/c/b/');
    expect(getRealService(SLUG)?.place).toBe('office');
    window.history.pushState({}, '', '/');
    expect(calls.filter(u => u.includes('/price-list'))).toHaveLength(1);
  });
  it('پزشکِ ثبت‌نشده ⇒ هیچ درخواستی', () => {
    mockFetch(() => priceList);
    expect(getRealService('دکتر-دیگر')).toBeNull();
    expect(calls).toHaveLength(0);
  });
});

describe('getRealShare', () => {
  it('برآوردِ لوتولی با بیمهٔ مراجعه‌کننده در query', async () => {
    mockFetch(u =>
      u.includes('/price-estimates')
        ? { centers: [{ user_center_id: UC, services: [{ service_id: 'treat-b', patient_responsibility: { amount: 3500000 } }] }] }
        : priceList,
    );
    registerVisitFeeV2Doctor(SLUG, OWNER, 1);
    await flush();
    calls = [];
    expect(getRealShare(SLUG, 'treat-b', { base: 'mosalah', supp: 'asia' })).toBeUndefined();
    await flush();
    expect(getRealShare(SLUG, 'treat-b', { base: 'mosalah', supp: 'asia' })).toBe(3500000);
    expect(calls[0]).toMatch(/patient\.primary_coverage\.payer=niruhaye-mosalah/);
    expect(calls[0]).toMatch(/patient\.secondary_coverage\.payer=asia/);
  });
  it('بی بیمه ⇒ بی درخواست (قیمتِ فهرست)', async () => {
    mockFetch(() => priceList);
    registerVisitFeeV2Doctor(SLUG, OWNER, 1);
    await flush();
    calls = [];
    expect(getRealShare(SLUG, 'treat-b', { base: 'none', supp: 'none' })).toBeUndefined();
    expect(calls).toHaveLength(0);
  });
});

describe('استعلامِ بیمه', () => {
  it('نامِ بیمه ⇒ کلید', () => {
    expect(inquiryToIns({ Insurance: 'تامین اجتماعی', insurername: 'بیمه تکمیلی یافت نشد' }, SUPP)).toEqual({
      base: 'tamin',
      supp: 'none',
    });
    expect(inquiryToIns({ Insurance: 'خدمات درمانی', insurername: 'آسیا' }, SUPP)).toEqual({ base: 'salamat', supp: 'asia' });
    expect(inquiryToIns({ Insurance: 'نیروهای مسلح' }, SUPP).base).toBe('mosalah');
    expect(inquiryToIns({}, SUPP)).toEqual({ base: 'none', supp: 'none' });
    // تاریخ تولدِ پاسخ استعلام نگه داشته می‌شود
    expect(inquiryToIns({ Insurance: 'تامین اجتماعی', birthDate: '2018-06-02' }, SUPP)).toEqual({ base: 'tamin', supp: 'none', birth: '2018-06-02' });
    expect(inquiryToIns({ Insurance: 'سلامت', insurername: 'بیمه ایران معین' }, SUPP).supp).toBe('iran-moein');
  });
  it('یک بار برای هر کد ملی؛ کد نادرست ⇒ failed بی درخواست', async () => {
    mockFetch(u => (u.endsWith('/v1/luthuli/insurance-inquiries') ? { Insurance: 'تامین اجتماعی' } : undefined));
    expect(getRealInquiry('123', SUPP)).toBe('failed');
    expect(getRealInquiry('0012345678', SUPP)).toBeUndefined();
    getRealInquiry('0012345678', SUPP);
    await flush();
    expect(getRealInquiry('0012345678', SUPP)).toEqual({ base: 'tamin', supp: 'none' });
    expect(calls).toEqual(['https://apigw.paziresh24.com/v1/luthuli/insurance-inquiries']);
    expect(verifiedIns('0012345678')).toEqual({ base: 'tamin', supp: 'none' });
    expect(verifiedIns('0099999999')).toBeNull();
  });
  it('بیمه ⇒ attributesِ پیش‌فاکتور', () => {
    expect(insToCoverage({ base: 'mosalah', supp: 'day' })).toEqual({
      primary_coverage: { payer: 'niruhaye-mosalah' },
      secondary_coverage: { payer: 'day' },
    });
    expect(insToCoverage({ base: 'none', supp: 'none' })).toEqual({});
    expect(insToCoverage(null)).toEqual({});
    // بی پیش‌نمایش شخصی: سن هرگز فرستاده نمی‌شود (رزرو و رول‌اوت مثل قبل)
    window.localStorage.removeItem('filter_sheet_navid');
    expect(insToCoverage({ base: 'tamin', supp: 'none', birth: '2010-12-31' })).toEqual({ primary_coverage: { payer: 'tamin' } });
    // پیش‌نمایش شخصی (?filter_sheet_navid=1): سنِ مراجعه‌کننده از تاریخ تولد ⇒ patient_age (قاعدهٔ سنیِ لوتولی)، با بیمه یا بی آن
    window.localStorage.setItem('filter_sheet_navid', 'on');
    const age = new Date().getUTCFullYear() - 2010 - 1;
    expect(insToCoverage({ base: 'tamin', supp: 'none', birth: '2010-12-31' })).toEqual({ primary_coverage: { payer: 'tamin' }, patient_age: age });
    expect(insToCoverage({ base: 'none', supp: 'none', birth: '2010-12-31' })).toEqual({ patient_age: age });
    expect(insToCoverage({ base: 'none', supp: 'none', birth: 'نامعتبر' })).toEqual({});
    window.localStorage.removeItem('filter_sheet_navid');
  });
});
