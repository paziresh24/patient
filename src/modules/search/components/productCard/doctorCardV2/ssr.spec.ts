import { idPrint } from './experiment';
import { __resetSsrBreaker, cardSsrFor, onlineCardSlugs, readPhoneCalls, readPresence, readRisman, rismanCardIds, runPooled } from './ssr';
import { phoneCallOf } from './ssrShared';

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


  it('GrowthBook not loaded on the server: never drawn on a guess (null ⇒ an entry)', async () => {
    expect(await cardSsrFor({ host: 'www.paziresh24.com', query: { dcard_qa: '1' }, searchData, factorModalSlugs: null, now: IN, get, ...noNet })).toBeNull();
  });

  it('a preview link is never drawn in an arm', async () => {
    expect(await cardSsrFor({ host: 'www.paziresh24.com', query: { dcard_qa: '1', doctor_card_live: '1' }, searchData, factorModalSlugs: [], now: IN, get, ...noNet })).toBeNull();
  });



  it('never throws: anything wrong ⇒ today’s page', async () => {
    const bad = { get search() { throw new Error('x'); } };
    expect(await cardSsrFor({ host: 'www.paziresh24.com', query: { dcard_qa: '1' }, searchData: bad, factorModalSlugs: [], now: IN, get })).toBeNull();
  });
});
