import axios from 'axios';
import { cardFixed, CARD_QA_RING_PARAM, idPrint, isCardRing, ssrCardArm, type GlobalCard } from './experiment';
import type { GbArm } from './gbArm';
import { mayBeExternal, type DoctorCardV2Action, type RismanDoctor } from './gate';
import type { CardSsr } from './cardExperimentClient';
import type { DoctorPresence } from '@/modules/search/hooks/useDoctorPresence';
import { firstTurnDoctor, plainSlug } from './ssrShared';

/**
 * The server's reads for a page it draws in an arm: what the card would otherwise wait for in the browser, so the
 * browser draws the same cards and nothing on the page changes after it appears. All reads end by this deadline;
 * an answer not in by then is «not external» / no «تلفنی» / no presence (each the card's own rule for a slow answer).
 */
export const SSR_READS_WAIT_MS = 1200;
/** At most this many cards asked (a page has ~20; the promoted card included). */
const SSR_MAX_CARDS = 40;
/** At most this many requests at once from one render. */
export const SSR_MAX_IN_FLIGHT = 6;
/** Per process: after this many failed reads in a row, the server stops asking for a minute (a sick service is left alone). */
const SSR_BREAKER_FAILURES = 10;
const SSR_BREAKER_MS = 60_000;
let failuresInRow = 0;
let breakerUntil = 0;
/** tests only */
export const __resetSsrBreaker = () => {
  failuresInRow = 0;
  breakerUntil = 0;
};
const breakerOpen = () => Date.now() < breakerUntil;
const noteResult = (ok: boolean) => {
  if (ok) failuresInRow = 0;
  else if (++failuresInRow >= SSR_BREAKER_FAILURES) {
    breakerUntil = Date.now() + SSR_BREAKER_MS;
    failuresInRow = 0;
  }
};

/** Runs `jobs` at most `limit` at a time; a job not started before `deadline` (epoch ms) is skipped. Never rejects. */
export const runPooled = async (jobs: Array<() => Promise<void>>, limit: number, deadline: number) => {
  let next = 0;
  const worker = async () => {
    while (next < jobs.length) {
      const job = jobs[next++];
      if (Date.now() >= deadline || breakerOpen()) return;
      await job().catch(() => undefined);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, jobs.length) }, worker));
};

type Walkable = { _id?: unknown; slug?: unknown; url?: unknown; actions?: unknown };
/** Every search card in the search answer (results and the promoted card). */
const searchCards = (searchData: unknown): Walkable[] => {
  const out: Walkable[] = [];
  const seen = new Set<unknown>();
  const walk = (node: unknown, depth: number): void => {
    if (!node || typeof node !== 'object' || depth > 6 || seen.has(node)) return;
    seen.add(node);
    if (Array.isArray(node)) {
      node.forEach(n => walk(n, depth + 1));
      return;
    }
    const item = node as Walkable;
    if (Array.isArray(item.actions)) out.push(item);
    Object.values(node as Record<string, unknown>).forEach(v => walk(v, depth + 1));
  };
  walk(searchData, 0);
  return out;
};
const slugOf = (item: Walkable) => {
  const fromUrl = /\/dr\/([^/?#]+)/.exec(String((item.url as { destination?: string })?.destination ?? item.url ?? ''))?.[1];
  const slug = typeof item.slug === 'string' && item.slug ? item.slug : fromUrl;
  return slug ? plainSlug(slug) : undefined;
};

/** Every card whose button risman may still change (the browser card asks exactly these). */
export const rismanCardIds = (searchData: unknown): string[] => {
  const ids = new Set<string>();
  searchCards(searchData).forEach(item => {
    if (typeof item._id === 'string' && mayBeExternal(item.actions as DoctorCardV2Action[])) ids.add(item._id);
  });
  return Array.from(ids).slice(0, SSR_MAX_CARDS);
};

const ONLINE_TITLE = 'ویزیت آنلاین';
/** The doctors (plain slug) whose card has an online-visit box: «تلفنی» is read for them (the card's own rule). */
export const onlineCardSlugs = (searchData: unknown): string[] => {
  const slugs = new Set<string>();
  searchCards(searchData).forEach(item => {
    if (!(item.actions as DoctorCardV2Action[]).some(a => a?.title === ONLINE_TITLE)) return;
    const slug = slugOf(item);
    if (slug) slugs.add(slug);
  });
  return Array.from(slugs).slice(0, SSR_MAX_CARDS);
};
/** Every doctor on the page (plain slug): presence is read for all of them in one request, as the browser does. */
export const cardSlugs = (searchData: unknown): string[] => {
  const slugs = new Set<string>();
  searchCards(searchData).forEach(item => {
    const slug = slugOf(item);
    // a doctor showing «اولین نوبت» needs no presence (today: every doctor, so no request)
    if (slug && !firstTurnDoctor(slug)) slugs.add(slug);
  });
  return Array.from(slugs).slice(0, SSR_MAX_CARDS);
};

type RismanGet = (id: string, timeoutMs: number) => Promise<RismanDoctor | null>;
const rismanGet: RismanGet = async (id, timeoutMs) => {
  const { data } = await axios.get(`https://apigw.paziresh24.com/v1/risman/doctors/`, { params: { doctor_id: id }, timeout: timeoutMs });
  return data?.data?.doctorId ? (data.data as RismanDoctor) : null;
};

/** Same request the card makes in the browser; a failed or slow answer is «not external» (as in the browser after its wait). */
export const readRisman = async (ids: string[], get: RismanGet = rismanGet, waitMs = SSR_READS_WAIT_MS) => {
  const out: Record<string, RismanDoctor | null> = {};
  ids.forEach(id => (out[id] = null));
  const deadline = Date.now() + waitMs;
  await runPooled(
    ids.map(id => async () => {
      try {
        out[id] = await get(id, Math.max(1, deadline - Date.now()));
        noteResult(true);
      } catch {
        noteResult(false);
      }
    }),
    SSR_MAX_IN_FLIGHT,
    deadline,
  );
  return out;
};

type ChannelsGet = (slug: string, timeoutMs: number) => Promise<string[]>;
/** The same drprofile resource and normalizer the site's shared reader uses (`getDoctorOnlineChannels`), with this render's deadline. */
const channelsGet: ChannelsGet = async (slug, timeoutMs) => {
  const [{ drProfileClient }, { normalizeDoctorOnlineChannels }] = await Promise.all([
    import('@/common/apis/client'),
    import('@/common/apis/services/doctor/normalizeDoctorOnlineChannels'),
  ]);
  const { data } = await drProfileClient.get(`/api/doctors/${encodeURIComponent(slug)}/online-channels`, { timeout: timeoutMs });
  return normalizeDoctorOnlineChannels(data);
};
/**
 * «تلفنی» per doctor: true only when the doctor's channels say `secure_call`; an error or a slow answer is false (never a
 * wrong claim), so the browser never adds «تلفنی» later.
 */
export const readPhoneCalls = async (slugs: string[], get: ChannelsGet = channelsGet, waitMs = SSR_READS_WAIT_MS) => {
  const out: Record<string, boolean> = {};
  slugs.forEach(s => (out[s] = false));
  const deadline = Date.now() + waitMs;
  await runPooled(
    slugs.map(slug => async () => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const left = Math.max(1, deadline - Date.now());
      const late = new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new Error('timeout')), left)));
      try {
        const list = await Promise.race([get(slug, left), late]);
        out[slug] = Array.isArray(list) && list.includes('secure_call');
        noteResult(true);
      } catch (e) {
        // a 404 is a fact about that doctor (no channels), not the service failing
        noteResult((e as { response?: { status?: number } })?.response?.status === 404);
      } finally {
        clearTimeout(timer);
      }
    }),
    SSR_MAX_IN_FLIGHT,
    deadline,
  );
  return out;
};

type PresenceGet = (slugs: string[], timeoutMs: number) => Promise<DoctorPresence[]>;
/** The very request the browser sends (`useDoctorPresence`: one POST with every slug of the page). */
const presenceGet: PresenceGet = async (slugs, timeoutMs) => {
  const { presenceEndpoint } = await import('@/modules/search/hooks/useDoctorPresence');
  const { data } = await axios.post(presenceEndpoint(), { slugs }, { timeout: timeoutMs, headers: { 'Content-Type': 'application/json' } });
  return Array.isArray(data) ? data : [];
};
/**
 * Presence per doctor (plain slug), as the browser hook resolves it: the service's answer, or null (no record, or no
 * answer in time — the card then shows «نامشخص», as the browser does after a failed request).
 */
export const readPresence = async (slugs: string[], get: PresenceGet = presenceGet, waitMs = SSR_READS_WAIT_MS) => {
  const out: Record<string, DoctorPresence | null> = {};
  slugs.forEach(s => (out[s] = null));
  if (!slugs.length || breakerOpen()) return out;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new Error('timeout')), waitMs)));
  try {
    const list = await Promise.race([get(slugs, waitMs), late]);
    list.forEach(item => {
      const key = item?.slug ? plainSlug(String(item.slug).replace(/^\/dr\//, '').replace(/\/$/, '')) : '';
      if (key && key in out) out[key] = { ...item, slug: key };
    });
  } catch {
    // the card shows «نامشخص», as in the browser when the request fails
  } finally {
    clearTimeout(timer);
  }
  return out;
};

/**
 * What /s/* getServerSideProps adds for a page drawn in a rollout arm (see `ssrCardArm`), or null — the page exactly as
 * for everyone (also when GrowthBook did not load on the server: never drawn on a guess, the page is then an entry).
 * Control does the very same reads (and draws today's card), so every arm's page takes the same time to arrive.
 * Never throws: any failure ⇒ null (today's page).
 */
export const cardSsrFor = async ({
  host,
  query,
  cookies,
  searchData,
  factorModalSlugs,
  gb,
  anon,
  now = Date.now(),
  get,
  channels,
  presence,
}: {
  host?: string | null;
  query: Record<string, unknown>;
  cookies?: Record<string, string | undefined>;
  searchData: unknown;
  /** the factor-modal list from the server's GrowthBook; null/undefined when GrowthBook did not load */
  factorModalSlugs: unknown;
  /** the arm GrowthBook gave this logged-in phone visitor (`gbCardArm`), or null */
  gb?: GbArm | null;
  /** whole-platform mode on a logged-out request (`gbAnonGlobal`): the page is drawn with both cards */
  anon?: GlobalCard | null;
  now?: number;
  get?: RismanGet;
  channels?: ChannelsGet;
  presence?: PresenceGet;
}): Promise<CardSsr | null> => {
  try {
    const decided = ssrCardArm({
      host,
      qaParam: query?.dcard_qa,
      cookie: cookies?.dcard_arm,
      now,
      query,
      gbArm: gb?.arm ?? null,
      anonGlobalArm: gb ? null : anon?.arm ?? null,
    });
    if (!decided) return null;
    if (!Array.isArray(factorModalSlugs)) return null;
    const slugs = factorModalSlugs.filter((s): s is string => typeof s === 'string');
    const [risman, phoneCall, presenceBySlug] = await Promise.all([
      readRisman(rismanCardIds(searchData), get),
      readPhoneCalls(onlineCardSlugs(searchData), channels),
      readPresence(cardSlugs(searchData), presence),
    ]);
    // control draws today's card: the answers are read (the same wait as the design arms) and not sent
    // a GrowthBook arm carries its user id (the page is this user's own: the CDN keys it on the login cookie)
    const viaGb =
      decided.gb && gb
        ? {
            gb: true as const,
            uid: gb.userId,
            // the browser keeps this arm for the visit (dcard_gb), bound to this user without ever seeing the login cookie
            gbPrint: idPrint(gb.userId),
            gbInfo: { experiment: gb.experiment, variation: gb.variation, hash: gb.hash, meMs: gb.meMs, drawnAt: now },
          }
        : {};
    // the ring colour (design arms only): GrowthBook's for a GrowthBook arm, `?dcard_qa_ring=` on a QA look; none = today's card
    const qaRing = query?.[CARD_QA_RING_PARAM];
    const ring =
      decided.arm === 'control'
        ? undefined
        : decided.fixed
        ? cardFixed()?.ring
        : decided.gb
        ? gb?.ring
        : decided.dual && !decided.qa
        ? anon?.ring ?? undefined
        : decided.qa && isCardRing(qaRing)
        ? qaRing
        : undefined;
    // whole-platform mode: a logged-out copy holds both cards (the browser shows one); a logged-in page is marked only
    const mode = {
      ...(decided.fixed && { fixed: true as const }),
      ...(decided.dual && { dual: true as const }),
      ...(((decided.dual && !decided.qa) || gb?.global) && { global: true as const }),
    };
    if (decided.arm === 'control')
      return { arm: decided.arm, qa: decided.qa, risman: {}, factorModalSlugs: slugs, phoneCall: {}, presence: {}, ...viaGb, ...mode };
    return {
      arm: decided.arm,
      qa: decided.qa,
      risman,
      factorModalSlugs: slugs,
      phoneCall,
      presence: presenceBySlug,
      drawnAt: now,
      ...viaGb,
      ...mode,
      ...(ring && { ring }),
    };
  } catch {
    return null;
  }
};
