import { __setCardExpStart, idPrint } from './experiment';
import { __resetSsrBreaker, cardSsrFor, onlineCardSlugs, readPhoneCalls, readPresence, readRisman, rismanCardIds, runPooled } from './ssr';
import { phoneCallOf } from './ssrShared';
import { CARD_FIXED_DEFAULT, __setCardFixed } from './experiment';

// the measured rollout's own path (before the fixed card, experiment.ts `cardFixed()`); the fixed card: fixedCard.spec.ts
beforeAll(() => __setCardFixed(null));
afterAll(() => __setCardFixed(CARD_FIXED_DEFAULT));

__setCardExpStart('2026-11-10T10:00:00+03:30');
const IN = Date.parse('2026-11-10T10:00:00+03:30') + 30 * 60 * 1000;

const outlined = { title: 'نوبت‌دهی', top_title: '', outline: true, url: '/dr/x/' };
const filled = { title: 'نوبت‌دهی', top_title: 'اولین نوبت: فردا', url: '/dr/y/' };
const searchData = {
  search: {
    result: [
      { _id: 'a', actions: [outlined] },
      { _id: 'b', actions: [filled] },
      { _id: 'c', actions: [{ ...outlined, top_title: 'اولین نوبت' }] },
    ],
  },
  promoted_online_visit: { items: [{ _id: 'p', actions: [outlined] }] },
};

describe('the server’s risman answers for a page drawn in an arm', () => {
  it('asks exactly the cards the browser would ask (outlined first button, nothing above it), the promoted card too', () => {
    expect(rismanCardIds(searchData).sort()).toEqual(['a', 'p']);
  });

  it('a failed or slow answer is «not external» (as in the browser after its wait), a real one is kept', async () => {
    const get = jest.fn(async (id: string) => {
      if (id === 'a') return { doctorId: 'a', destination: { url: 'https://ext/a' } };
      throw new Error('timeout');
    });
    expect(await readRisman(['a', 'p'], get)).toEqual({ a: { doctorId: 'a', destination: { url: 'https://ext/a' } }, p: null });
  });
});

describe('the server’s «تلفنی» answers', () => {
  const online = { title: 'ویزیت آنلاین', url: '/factor/x' };
  it('only doctors whose card has an online box, by plain slug (also from the profile link of the promoted card)', () => {
    const data = {
      result: [
        { slug: 'دکتر-الف', actions: [online, filled] },
        { slug: 'dr-b', actions: [filled] },
      ],
      promoted: { url: { destination: '/dr/%D8%AF%DA%A9%D8%AA%D8%B1-%D8%AC/' }, actions: [online] },
    };
    expect(onlineCardSlugs(data).sort()).toEqual(['دکتر-الف', 'دکتر-ج'].sort());
  });
  it('true only for secure_call; an error or a slow answer is false (no «تلفنی» added later, never a wrong claim)', async () => {
    const get = jest.fn(async (slug: string) => {
      if (slug === 'yes') return ['whatsapp', 'secure_call'];
      if (slug === 'no') return ['whatsapp'];
      if (slug === 'slow') return new Promise<string[]>(r => setTimeout(() => r(['secure_call']), 200));
      throw new Error('500');
    });
    __resetSsrBreaker();
    expect(await readPhoneCalls(['yes', 'no', 'slow', 'err'], get, 50)).toEqual({ yes: true, no: false, slow: false, err: false });
    expect(phoneCallOf({ 'دکتر-الف': true }, '%D8%AF%DA%A9%D8%AA%D8%B1-%D8%A7%D9%84%D9%81')).toBe(true);
    expect(phoneCallOf({ a: true }, 'b')).toBeUndefined();
  });
});

describe('presence and limits', () => {
  beforeEach(() => __resetSsrBreaker());
  it('presence: one request for every doctor, keyed by plain slug; no answer ⇒ null («نامشخص»), as in the browser', async () => {
    const get = jest.fn(async (slugs: string[]) => [{ slug: '/dr/%D8%A7%D9%84%D9%81/', online: false, last_seen: '۳ ساعت پیش آنلاین بوده' }]);
    const r = await readPresence(['الف', 'ب'], get);
    expect(get).toHaveBeenCalledTimes(1);
    expect(r).toEqual({ الف: { slug: 'الف', online: false, last_seen: '۳ ساعت پیش آنلاین بوده' }, ب: null });
    expect(await readPresence(['x'], async () => new Promise(res => setTimeout(() => res([]), 200)), 30)).toEqual({ x: null });
  });
  it('never more than 6 requests at once; nothing started after the deadline', async () => {
    let now = 0;
    let peak = 0;
    const jobs = Array.from({ length: 20 }, () => async () => {
      now++;
      peak = Math.max(peak, now);
      await new Promise(r => setTimeout(r, 5));
      now--;
    });
    await runPooled(jobs, 6, Date.now() + 10_000);
    expect(peak).toBe(6);
    const late = jest.fn(async () => undefined);
    await runPooled([late], 6, Date.now() - 1);
    expect(late).not.toHaveBeenCalled();
  });
});

const gbOf = (arm: 'control' | 'design1' | 'design2') => ({
  arm,
  userId: '42',
  experiment: 'doctor-card-rollout',
  variation: ['control', 'design1', 'design2'].indexOf(arm),
  hash: 0.004,
  meMs: 80,
});

describe('cardSsrFor', () => {
  const get = jest.fn(async () => null);
  const noNet = { channels: async () => [], presence: async () => [] };
  beforeEach(() => __resetSsrBreaker());
  it('everyone else: null, nothing asked', async () => {
    expect(await cardSsrFor({ host: 'www.paziresh24.com', query: {}, cookies: {}, searchData, factorModalSlugs: [], now: IN, get })).toBeNull();
    // the cookie is not read until the CDN keys /s/* on it (shipped false)
    expect(await cardSsrFor({ host: 'www.paziresh24.com', query: {}, cookies: { dcard_arm: 'design1' }, searchData, factorModalSlugs: [], now: IN, get })).toBeNull();
    expect(get).not.toHaveBeenCalled();
  });

  it('a QA page: the arm, the risman answers and the GrowthBook list the browser will draw with', async () => {
    const r = await cardSsrFor({ host: 'www.paziresh24.com', query: { dcard_qa: '2' }, searchData, factorModalSlugs: ['dr-z', 3], now: IN, get, ...noNet });
    expect(r).toMatchObject({ arm: 'design2', qa: true, risman: { a: null, p: null }, factorModalSlugs: ['dr-z'], phoneCall: {} });
  });

  it('GrowthBook not loaded on the server: never drawn on a guess (null ⇒ an entry)', async () => {
    expect(await cardSsrFor({ host: 'www.paziresh24.com', query: { dcard_qa: '1' }, searchData, factorModalSlugs: null, now: IN, get, ...noNet })).toBeNull();
  });

  it('a preview link is never drawn in an arm', async () => {
    expect(await cardSsrFor({ host: 'www.paziresh24.com', query: { dcard_qa: '1', doctor_card_live: '1' }, searchData, factorModalSlugs: [], now: IN, get, ...noNet })).toBeNull();
  });

  it('control does the very same reads (same wait as the design arms) and sends none of them', async () => {
    get.mockClear();
    const r = await cardSsrFor({ host: 'www.paziresh24.com', query: { dcard_qa: 'c' }, searchData, factorModalSlugs: [], now: IN, get, ...noNet });
    expect(r).toEqual({ arm: 'control', qa: true, risman: {}, factorModalSlugs: [], phoneCall: {}, presence: {} });
    expect(get).toHaveBeenCalledTimes(2); // a and p, as for design 1 and 2
  });

  it('a GrowthBook arm: drawn with the same reads, marked gb with the user id; control sends none of the answers', async () => {
    const d = await cardSsrFor({ host: 'www.paziresh24.com', query: {}, searchData, factorModalSlugs: [], gb: { ...gbOf('design1') }, now: IN, get, ...noNet });
    expect(d).toMatchObject({ arm: 'design1', qa: false, gb: true, uid: '42', risman: { a: null, p: null } });
    const c = await cardSsrFor({ host: 'www.paziresh24.com', query: {}, searchData, factorModalSlugs: [], gb: { ...gbOf('control') }, now: IN, get, ...noNet });
    expect(c).toEqual({
      arm: 'control',
      qa: false,
      risman: {},
      factorModalSlugs: [],
      phoneCall: {},
      presence: {},
      gb: true,
      uid: '42',
      // the browser keeps the arm for the visit bound to this user (gbSticky.spec.ts)
      gbPrint: idPrint('42'),
      gbInfo: { experiment: 'doctor-card-rollout', variation: 0, hash: 0.004, meMs: 80, drawnAt: IN },
    });
    // GrowthBook did not load on the server: never drawn
    expect(await cardSsrFor({ host: 'www.paziresh24.com', query: {}, searchData, factorModalSlugs: null, gb: { ...gbOf('design1') }, now: IN, get })).toBeNull();
    // the QA link wins over GrowthBook and is not marked gb
    const q = await cardSsrFor({ host: 'www.paziresh24.com', query: { dcard_qa: '2' }, searchData, factorModalSlugs: [], gb: { ...gbOf('design1') }, now: IN, get, ...noNet });
    expect(q).toMatchObject({ arm: 'design2', qa: true });
    expect(q && 'gb' in q).toBe(false);
  });

  it('never throws: anything wrong ⇒ today’s page', async () => {
    const bad = { get search() { throw new Error('x'); } };
    expect(await cardSsrFor({ host: 'www.paziresh24.com', query: { dcard_qa: '1' }, searchData: bad, factorModalSlugs: [], now: IN, get })).toBeNull();
  });
});
