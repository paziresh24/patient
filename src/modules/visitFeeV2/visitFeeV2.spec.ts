import {
  createVisitFeeV2Checkout,
  durationSeconds,
  fullRefundHours,
  isCheckoutPaymentMethod,
  isSafePaymentUrl,
  withPaymentMethod,
  normalizeCell,
  loadVisitFeeV2State,
  isVisitFeeV2Book,
  visitFeeV2Book,
  startVisitFeeV2,
  toTehranIso,
  visitFeeV2CenterName,
  VISIT_FEE_V2_BASES,
  VisitFeeV2Error,
  fetchQuotePayableToman,
} from './visitFeeV2';

const UC = '3c7bfc72-a09a-4882-af1e-594e7961ae10';
const CENTER = { id: 'ab1c52ce-3812-43d0-b261-96ef05a50ba5', user_center_id: UC, name: 'مطب', address: 'تهران' };
const SERVICE = { id: 'a33931bc-81d2-47b2-84a6-a4b031ed8231', alias_title: 'تست', duration: '00:15:00' };
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = (claims: object) => `${b64({ alg: 'ES256' })}.${b64(claims)}.sig`;
const FROM = Date.parse('2026-11-17T06:30:00Z') / 1000; // 10:00 تهران

type Call = { url: string; init: any };
let calls: Call[];
const reply = (status: number, body: unknown) => Promise.resolve({ status, json: () => Promise.resolve(body) } as Response);

const input = (over: Record<string, unknown> = {}) => ({
  ownerId: '330782db-15c6-11eb-9a32-005056b09c11',
  serverId: 1,
  center: CENTER,
  service: SERVICE,
  from: FROM,
  patient: { name: 'آزمون', family: 'سرتاسری', national_code: '0012345678', cell: '9120000000' },
  doctor: { name: 'دکتر آیدا اردانی', slug: 'دکتر-آیدا-اردانی-0' },
  ...over,
});

const quoteOk = {
  id: 'qt_1',
  token: 'QUOTE.TOKEN.x',
  display: { payable: { amount: 100010 }, cancellation_policy: [{ until_hours_before: 5, refund_percent: 100 }] },
};
const hold = jwt({ receipt_id: 'r-uuid', metadata: { book_id: 'c307cf631c0084c' } });

beforeEach(() => {
  calls = [];
  localStorage.clear();
});

const mockFetch = (handler: (url: string, init: any) => Promise<Response>) => {
  global.fetch = jest.fn((url: any, init: any) => {
    calls.push({ url: String(url), init });
    return handler(String(url), init);
  }) as any;
};

describe('زمان و مدت', () => {
  it('epoch ⇒ ISOِ تهران', () => expect(toTehranIso(FROM)).toBe('2026-11-17T10:00:00+03:30'));
  it('مدتِ خدمت', () => {
    expect(durationSeconds('00:20:00')).toBe(1200);
    expect(durationSeconds(null)).toBe(900);
  });
});

describe('normalizeCell', () => {
  it('۱۰ رقمیِ حساب، فارسی و +98 ⇒ 09…', () => {
    expect(normalizeCell('9131589703')).toBe('09131589703');
    expect(normalizeCell('۰۹۱۳۱۵۸۹۷۰۳')).toBe('09131589703');
    expect(normalizeCell('+989131589703')).toBe('09131589703');
    expect(normalizeCell('123')).toBeUndefined();
  });
});

describe('startVisitFeeV2', () => {
  it('پیش‌فاکتور ⇒ آزادسازیِ وقتِ معلق ⇒ نگه‌داشت؛ شناسهٔ رسید از metadata.book_id و وضعیت ذخیره می‌شود', async () => {
    const order: string[] = [];
    mockFetch(url => {
      if (url.includes('/quotes')) return order.push('quote'), reply(201, quoteOk);
      if (url.endsWith('/reservations'))
        return order.push('reserve'), reply(200, { reservation_id: 'r-uuid', status: 'held', hold_token: hold, hold_expires_at: 'x' });
      throw new Error(url);
    });
    const r = await startVisitFeeV2(input({ beforeReserve: async () => order.push('unsuspend') }));
    expect(order).toEqual(['quote', 'unsuspend', 'reserve']);
    expect(r).toEqual({ kind: 'held', bookId: 'c307cf631c0084c', reservationId: 'r-uuid', remembered: true });

    const q = JSON.parse(String(calls[0].init.body));
    expect(calls[0].url).toBe(`${VISIT_FEE_V2_BASES.luthuli}/providers/p24-owner-server/330782db-15c6-11eb-9a32-005056b09c11_1/quotes`);
    expect(q).toEqual({
      user_center_id: UC,
      service_id: SERVICE.id,
      center_id: CENTER.id,
      slot_from: '2026-11-17T10:00:00+03:30',
      patient: { national_code: '0012345678', name: 'آزمون', family: 'سرتاسری' },
    });
    expect(calls[0].init.credentials).toBe('include');

    const b = JSON.parse(String(calls[1].init.body));
    expect(b).toEqual({
      quote_token: 'QUOTE.TOKEN.x',
      slot_from: '2026-11-17T10:00:00+03:30',
      slot_to: '2026-11-17T10:15:00+03:30',
      patient: { name: 'آزمون', family: 'سرتاسری', national_code: '0012345678', cell: '09120000000' },
    });
    const saved = loadVisitFeeV2State('c307cf631c0084c');
    expect(saved).toMatchObject({ book_id: 'c307cf631c0084c', center_id: CENTER.id, quote_token: 'QUOTE.TOKEN.x', hold_token: hold });
    expect(saved?.display?.payable?.amount).toBe(100010);
  });

  it('نوعِ مرکز (مطبِ شخصی) در نگه‌داشت می‌ماند تا فاکتور نامِ مرکز را مثلِ فاکتورِ قدیم بسازد', async () => {
    mockFetch(url =>
      url.includes('/quotes')
        ? reply(201, quoteOk)
        : reply(200, { reservation_id: 'r-uuid', status: 'held', hold_token: hold, hold_expires_at: 'x' }),
    );
    await startVisitFeeV2(input({ center: { ...CENTER, name: 'مطب دکتر آیدا اردانی', center_type: 1 }, doctor: { name: 'بهرام اردانی', slug: 's' } }));
    const saved = loadVisitFeeV2State('c307cf631c0084c')!;
    expect(saved.center).toMatchObject({ name: 'مطب دکتر آیدا اردانی', type: 1 });
    expect(visitFeeV2CenterName(saved)).toBe('مطب دکتر بهرام اردانی');
    expect(visitFeeV2CenterName({ ...saved, doctor: { name: 'دکتر بهرام اردانی' } })).toBe('مطب دکتر بهرام اردانی');
  });

  it('نامِ مرکز: «دکتر» تکراری و فاصله‌ها یک‌بار؛ دادهٔ غیررشته‌ای نمی‌اندازد', () => {
    const office = (name: unknown, centerName: unknown = 'رکورد') => ({ center: { type: 1, name: centerName }, doctor: { name } } as any);
    expect(visitFeeV2CenterName(office('دکتر  دکتر   بهرام   اردانی '))).toBe('مطب دکتر بهرام اردانی');
    expect(visitFeeV2CenterName(office(' دکتر\u00a0بهرام اردانی'))).toBe('مطب دکتر بهرام اردانی');
    // نامی که با «دکتر» شروع می‌شود ولی پیشوند نیست
    expect(visitFeeV2CenterName(office('دکتری‌زاده'))).toBe('مطب دکتر دکتری‌زاده');
    // فقط پیشوند ⇒ نامی نیست ⇒ نامِ ذخیره‌شده
    expect(visitFeeV2CenterName(office('دکتر'))).toBe('رکورد');
    expect(visitFeeV2CenterName(office({ x: 1 }))).toBe('رکورد');
    expect(visitFeeV2CenterName(office(42, { y: 2 }))).toBeUndefined();
    expect(visitFeeV2CenterName({ center: { type: 2, name: 7 }, doctor: { name: 'الف' } } as any)).toBeUndefined();
    expect(visitFeeV2CenterName({} as any)).toBeUndefined();
  });

  it('اگر metadata.ref_id (کد عددی) هست، همان شناسهٔ آدرس/رسید می‌شود، نه uuid', async () => {
    const h = jwt({ receipt_id: 'r-uuid', metadata: { book_id: '9f1c2d3e-4a5b-4c6d-8e7f-0a1b2c3d4e5f', ref_id: '4815162342' } });
    mockFetch(url => (url.includes('/quotes') ? reply(201, quoteOk) : reply(200, { reservation_id: 'r-uuid', status: 'held', hold_token: h, hold_expires_at: 'x' })));
    const r = await startVisitFeeV2(input());
    expect(r).toMatchObject({ kind: 'held', bookId: '4815162342' });
  });

  it('پرداخت در مطب ⇒ نوبتِ قطعی، بی صفحهٔ پرداخت', async () => {
    mockFetch(url =>
      url.includes('/quotes') ? reply(201, quoteOk) : reply(201, { reservation_id: 'r2', status: 'confirmed', book_id: 'bk2' }),
    );
    expect(await startVisitFeeV2(input())).toEqual({ kind: 'confirmed', bookId: 'bk2', reservationId: 'r2', remembered: true });
    expect(loadVisitFeeV2State('bk2')).toBeNull();
  });

  it('هر نوبتِ مسیرِ تازه (نگه‌داشت یا قطعی) علامت می‌خورد تا فاکتور و رسیدش قیمتِ واقعی بگیرند؛ نوبتِ دیگر نه', async () => {
    mockFetch(url =>
      url.includes('/quotes') ? reply(201, quoteOk) : reply(201, { reservation_id: 'r3', status: 'confirmed', book_id: 'bk3' }),
    );
    await startVisitFeeV2(input());
    expect(visitFeeV2Book('bk3')).toEqual({
      slug: 'دکتر-آیدا-اردانی-0',
      owner_server: '330782db-15c6-11eb-9a32-005056b09c11_1',
      user_center_id: UC,
      service_id: SERVICE.id,
      // «پرداخت در مطب» (قطعی): رسید باید بداند مطبی است و مبلغِ پیش‌فاکتور (۱۰۰۰۱۰ ریال) چند تومان بوده
      office: true,
      payable_toman: 10001,
    });
    expect(isVisitFeeV2Book('bk3')).toBe(true);
    expect(isVisitFeeV2Book('legacy-book')).toBe(false);
  });

  it('نام مراجع در بدنهٔ quote: trim و سقف ۵۰؛ تهی فرستاده نمی‌شود (quote نمی‌شکند)', async () => {
    mockFetch(url => (url.includes('/quotes') ? reply(201, quoteOk) : reply(201, { reservation_id: 'r', status: 'confirmed', book_id: 'bk' })));
    await startVisitFeeV2(input({ patient: { name: '  سارا  ', family: 'ا'.repeat(80), national_code: '0012345678' } }));
    const q = JSON.parse(String(calls[0].init.body));
    expect(q.patient.name).toBe('سارا');
    expect(q.patient.family).toBe('ا'.repeat(50));
    calls.length = 0;
    await startVisitFeeV2(input({ patient: { name: '   ', national_code: '0012345678' } }));
    const q2 = JSON.parse(String(calls[0].init.body));
    expect('name' in q2.patient).toBe(false);
    expect('family' in q2.patient).toBe(false);
    expect(q2.patient.cell).toBeUndefined();
  });

  it('بی کد ملی هیچ درخواستی نمی‌رود', async () => {
    mockFetch(() => reply(500, {}));
    await expect(startVisitFeeV2(input({ patient: { name: 'x' } }))).rejects.toMatchObject({ code: 'no_national_code' });
    expect(calls).toHaveLength(0);
  });

  it('وقتِ پر ⇒ پیامِ فارسی و کدِ slot_taken', async () => {
    mockFetch(url => (url.includes('/quotes') ? reply(201, quoteOk) : reply(409, { error: 'slot_taken' })));
    const e = await startVisitFeeV2(input()).catch(x => x);
    expect(e).toBeInstanceOf(VisitFeeV2Error);
    expect(e.code).toBe('slot_taken');
    expect(e.message).toMatch(/زمانِ دیگری/);
  });

  it('پیش‌فاکتورِ بی توکن (قیمت آماده نیست) ⇒ نگه‌داشت زده نمی‌شود', async () => {
    mockFetch(() => reply(201, { id: 'qt', display: {} }));
    await expect(startVisitFeeV2(input())).rejects.toMatchObject({ code: 'quote_no_token' });
    expect(calls).toHaveLength(1);
  });

  it('۴۰۱ ⇒ پیامِ ورودِ دوباره', async () => {
    mockFetch(() => reply(401, 'x'));
    await expect(startVisitFeeV2(input())).rejects.toMatchObject({ code: 'unauthorized' });
  });
});

describe('نگه‌داشتِ ناقص', () => {
  it('held بی hold_token ⇒ خطا، نه «قطعی»', async () => {
    mockFetch(url => (url.includes('/quotes') ? reply(201, quoteOk) : reply(200, { reservation_id: 'r', status: 'held' })));
    await expect(startVisitFeeV2(input())).rejects.toMatchObject({ code: 'bad_reservation' });
  });
  it('held بی شناسهٔ نوبت ⇒ خطا (رسیدِ uuid ساخته نمی‌شود)', async () => {
    mockFetch(url =>
      url.includes('/quotes')
        ? reply(201, quoteOk)
        : reply(200, { reservation_id: 'r', status: 'held', hold_token: jwt({ receipt_id: 'r' }) }),
    );
    await expect(startVisitFeeV2(input())).rejects.toMatchObject({ code: 'bad_reservation' });
  });
  it('پرداخت در مطب: confirmed فقط با reservation_id ⇒ همان کدِ پیگیری شناسهٔ نوبت است (نه خطای no_book_id)', async () => {
    mockFetch(url => (url.includes('/quotes') ? reply(201, quoteOk) : reply(201, { reservation_id: 'c7e6eac8d4a7292', status: 'confirmed', payment_mode: 'at_site' })));
    await expect(startVisitFeeV2(input())).resolves.toMatchObject({ kind: 'confirmed', bookId: 'c7e6eac8d4a7292' });
  });
  it('confirmed با book_id ⇒ همان book_id می‌ماند، نه reservation_id', async () => {
    mockFetch(url => (url.includes('/quotes') ? reply(201, quoteOk) : reply(201, { reservation_id: 'r', status: 'confirmed', book_id: 'bk9' })));
    await expect(startVisitFeeV2(input())).resolves.toMatchObject({ kind: 'confirmed', bookId: 'bk9' });
  });
  it('confirmed بی هیچ شناسه‌ای (نه book_id نه reservation_id) ⇒ همچنان خطای no_book_id', async () => {
    mockFetch(url => (url.includes('/quotes') ? reply(201, quoteOk) : reply(201, { status: 'confirmed' })));
    await expect(startVisitFeeV2(input())).rejects.toMatchObject({ code: 'no_book_id' });
  });
});

describe('جلسهٔ پرداختِ هم‌زمان', () => {
  const state = { v: 1 as const, book_id: 'bk9', center_id: 'c1', reservation_id: 'r', quote_token: 'Q', hold_token: 'H', slot_from: 's' };
  const ok = { checkout_id: '77', amount: { total: 100010 }, payment_url: 'https://apigw.paziresh24.com/katibe/v1/topups?x' };
  it('دو فراخوانِ هم‌زمان در یک تب ⇒ یک درخواست', async () => {
    mockFetch(() => reply(201, ok));
    const [a, b] = await Promise.all([createVisitFeeV2Checkout(state, []), createVisitFeeV2Checkout(state, [])]);
    expect(a.id).toBe('77');
    expect(b.id).toBe('77');
    expect(calls).toHaveLength(1);
  });
  it('quote_used (تبِ دیگر) ⇒ صبر و تکرار ⇒ همان جلسه', async () => {
    let n = 0;
    mockFetch(() => (n++ === 0 ? reply(409, { code: 'quote_used' }) : reply(200, ok)));
    expect((await createVisitFeeV2Checkout(state, [1])).id).toBe('77');
    expect(calls).toHaveLength(2);
  });
  it('quote_used پشتِ سرِ هم ⇒ بعد از تکرارها خطا', async () => {
    mockFetch(() => reply(409, { code: 'quote_used' }));
    await expect(createVisitFeeV2Checkout(state, [1, 1])).rejects.toMatchObject({ code: 'quote_used' });
    expect(calls).toHaveLength(3);
  });
});

describe('isSafePaymentUrl', () => {
  it('فقط https روی پذیرش۲۴', () => {
    expect(isSafePaymentUrl('https://apigw.paziresh24.com/katibe/v1/topups?x=1')).toBe(true);
    expect(isSafePaymentUrl('javascript:alert(1)')).toBe(false);
    expect(isSafePaymentUrl('http://apigw.paziresh24.com/x')).toBe(false);
    expect(isSafePaymentUrl('https://paziresh24.com.evil.io/x')).toBe(false);
    expect(isSafePaymentUrl(undefined)).toBe(false);
  });
});

describe('createVisitFeeV2Checkout', () => {
  it('دو توکن و return_urlِ همین صفحه؛ جلسه ذخیره می‌شود', async () => {
    mockFetch(() =>
      reply(201, {
        checkout_id: '15814102',
        amount: { base: 100010, platform_vat: 0, total: 100010 },
        payment_url: 'https://apigw.paziresh24.com/katibe/v1/topups?x',
      }),
    );
    const state = { v: 1 as const, book_id: 'bk', center_id: 'c1', reservation_id: 'r', quote_token: 'Q', hold_token: 'H', slot_from: 's' };
    const c = await createVisitFeeV2Checkout(state);
    expect(c.id).toBe('15814102');
    expect(calls[0].url).toBe(`${VISIT_FEE_V2_BASES.katibe}/checkouts`);
    expect(JSON.parse(String(calls[0].init.body))).toEqual({
      quote_token: 'Q',
      hold_token: 'H',
      return_url: `${window.location.origin}/visit-fee/c1/bk/`,
    });
    expect(loadVisitFeeV2State('bk')?.checkout?.id).toBe('15814102');
  });
});

describe('fullRefundHours', () => {
  it('پلهٔ بازگشتِ کامل', () => {
    expect(
      fullRefundHours([
        { until_hours_before: 5, refund_percent: 100 },
        { until_hours_before: 0, refund_percent: 0 },
      ]),
    ).toBe(5);
    expect(fullRefundHours([{ until_hours_before: 0, refund_percent: 0 }])).toBeNull();
  });
});

describe('درگاهِ بانکی روی نشانیِ کتیبه', () => {
  const url = 'https://apigw.paziresh24.com/katibe/v1/topups?amount=100010&receipt_id=r';
  it('درگاه‌های بانکی و بلو بانک؛ نه اسنپ‌پی یا روشِ ناشناخته', () => {
    expect(isCheckoutPaymentMethod('mellat')).toBe(true);
    expect(isCheckoutPaymentMethod('blue')).toBe(true);
    expect(withPaymentMethod(url, 'blue')).toBe(`${url}&payment_method=blue`);
    expect(isCheckoutPaymentMethod('snapppay')).toBe(false);
    expect(isCheckoutPaymentMethod('blu')).toBe(false);
    expect(withPaymentMethod(url, 'mellat')).toBe(`${url}&payment_method=mellat`);
    expect(withPaymentMethod(url, 'link')).toBe(url);
    expect(withPaymentMethod(url, undefined)).toBe(url);
    // returnlinkِ رمزشده و + دست نمی‌خورند؛ payment_methodِ قبلی جایگزین می‌شود
    const raw = 'https://apigw.paziresh24.com/katibe/v1/topups?returnlink=https%3A%2F%2Fa%2Fb%3Fx%3D1&sig=ab+c/d=&payment_method=saman';
    expect(withPaymentMethod(raw, 'mellat')).toBe(
      'https://apigw.paziresh24.com/katibe/v1/topups?returnlink=https%3A%2F%2Fa%2Fb%3Fx%3D1&sig=ab+c/d=&payment_method=mellat',
    );
  });
});

describe('«ثبت نوبت»: راهِ برگشت به مسیرِ امروز (visitFeeV2Next)', () => {
  const { visitFeeV2Next } = require('./visitFeeV2');
  const run = (officePaid = false) => {
    const beforeReserve = jest.fn(async () => undefined);
    return { beforeReserve, next: visitFeeV2Next(() => startVisitFeeV2(input({ beforeReserve })), { centerId: CENTER.id, officePaid: () => officePaid }) };
  };
  it.each([
    [403, { code: 'center_not_in_rollout' }],
    [404, { code: 'list_price_not_set' }],
    [403, { code: 'not_enrolled' }],
    [422, { code: 'whatever' }],
    [502, {}],
  ])('پیش‌فاکتورِ رد شده (%s) پیش از آزادسازیِ وقت ⇒ مسیرِ امروز؛ وقتِ معلق دست نخورده', async (status, body) => {
    mockFetch(url => (url.includes('/quotes') ? reply(status, body) : reply(500, {})));
    const { beforeReserve, next } = run();
    await expect(next).resolves.toEqual({ kind: 'legacy' });
    expect(beforeReserve).not.toHaveBeenCalled();
    expect(calls.filter(c => c.url.endsWith('/reservations'))).toHaveLength(0);
  });
  it('پیش‌فاکتورِ بی توکن ⇒ مسیرِ امروز', async () => {
    mockFetch(() => reply(201, { id: 'qt', display: {} }));
    await expect(run().next).resolves.toEqual({ kind: 'legacy' });
  });
  it('۴۰۱ در پیش‌فاکتور ⇒ پیامِ ورود، نه مسیرِ امروز', async () => {
    mockFetch(() => reply(401, {}));
    await expect(run().next).resolves.toMatchObject({ kind: 'error', toTime: false });
  });
  it('نگه‌داشت رد شد (commerce خاموش) بعد از آزادسازیِ وقت ⇒ پیام و برگشت به انتخابِ زمان', async () => {
    mockFetch(url => (url.includes('/quotes') ? reply(201, quoteOk) : reply(400, { code: 'invalid', message: 'commerce_mode off' })));
    const { beforeReserve, next } = run();
    const r = await next;
    expect(beforeReserve).toHaveBeenCalled();
    expect(r).toMatchObject({ kind: 'error', toTime: true });
  });
  it('پرداخت در مطب، قطعی ⇒ رسید (کدِ پیگیری فاکتور ندارد)، چه علامتِ نوبت ذخیره شود چه نه', async () => {
    mockFetch(url => (url.includes('/quotes') ? reply(201, quoteOk) : reply(201, { reservation_id: 'r9', status: 'confirmed', book_id: 'bk9' })));
    const want = { kind: 'go', url: `/receipt/${CENTER.id}/bk9`, held: false, bookId: 'bk9' };
    await expect(run(true).next).resolves.toEqual(want);
    await expect(run(false).next).resolves.toEqual(want);
    const spy = jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    try {
      await expect(run(true).next).resolves.toEqual(want);
    } finally {
      spy.mockRestore();
    }
  });
  it('نگه‌داشت ⇒ فاکتورِ پرداخت', async () => {
    mockFetch(url =>
      url.includes('/quotes') ? reply(201, quoteOk) : reply(200, { reservation_id: 'r-uuid', status: 'held', hold_token: hold, hold_expires_at: 'x' }),
    );
    await expect(run().next).resolves.toEqual({ kind: 'go', url: `/factor/${CENTER.id}/c307cf631c0084c`, held: true, bookId: 'c307cf631c0084c' });
  });
});

describe('fetchQuotePayableToman — مبلغِ رسیدِ پرداخت در مطب از لوتولی', () => {
  it('پیش‌فاکتور خوانده شد: ریال ⇒ تومان؛ آدرس owner_server و quote_id را دارد', async () => {
    mockFetch(() => reply(200, { display: { payable: { amount: 1500000 } } }));
    expect(await fetchQuotePayableToman('own', 1, 'qt_abc')).toBe(150000);
    expect(calls[0].url).toContain('/providers/p24-owner-server/own_1/quotes/qt_abc');
  });
  it('خطا، ۴۰۴، مبلغ نامعتبر یا شناسهٔ ناجور ⇒ null (عددی ساخته نمی‌شود)', async () => {
    mockFetch(() => reply(404, {}));
    expect(await fetchQuotePayableToman('own', 1, 'qt_abc')).toBeNull();
    mockFetch(() => reply(200, { display: { payable: { amount: 'x' } } }));
    expect(await fetchQuotePayableToman('own', 1, 'qt_abc')).toBeNull();
    expect(await fetchQuotePayableToman('own', 1, '../x')).toBeNull();
    expect(await fetchQuotePayableToman(undefined, 1, 'qt')).toBeNull();
  });
});
