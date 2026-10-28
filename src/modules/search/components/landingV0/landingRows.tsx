import { search } from '@/common/apis/services/search/search';
import Card from '@/common/components/atom/card';
import Chips from '@/common/components/atom/chips';
import Modal from '@/common/components/atom/modal';
import { Tab, Tabs } from '@/common/components/atom/tabs';
import Text from '@/common/components/atom/text';
import useModal from '@/common/hooks/useModal';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import ProductCard from '.plasmic/ProductCard';
import { useQueries, useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useMemo, useRef, useState } from 'react';
import {
  AREA_SPECIALTIES,
  AREAS_SUBTITLE,
  AREAS_TITLE,
  blockPosition,
  consultShelves,
  DoctorShelf,
  HOSPITALS_RESULT_TYPE,
  HOSPITALS_TITLE,
  presenceShelves,
  QUALITY_TITLE,
  qualityTabs,
  SHELF_SIZE,
  TRUST_ONLINE,
  YOUR_DOCTORS_TITLE,
} from './landingContent';
import { cardUrl, fullName, isPersonal, LandingCard, MIN_RECOMMENDED, pickCards, qualifies } from './landingPick';
import { Impression, LandingCtx, track } from './landingTrack';
import { LANDING_REF, landingUrl } from './landingVariant';

export interface RowsProps {
  citySlug: string;
  cityName: string;
  isConsult: boolean;
  /** The landing's own specialty cards (`group_expertise`, largest first by the API). */
  categories: { title?: string; url?: string; count?: number }[];
  /** Arm and landing of every event (landingTrack). */
  ctx: LandingCtx;
}

type Clicked = (block: string, itemType: string, itemId: string, position: number, href: string, extra?: Record<string, unknown>) => void;
const clicker =
  (ctx: LandingCtx): Clicked =>
  (block, itemType, itemId, position, href, extra) =>
    track('landing_item_click', {
      ...ctx,
      block_id: block,
      item_type: itemType,
      item_id: itemId,
      item_position: position,
      target_url: href,
      ...extra,
    });

/**
 * A card holds its own links (profile, «نوبت‌دهی», «ویزیت آنلاین»): the click is on the doctor only when it
 * goes to the card's own page; a button is an `action` with its own target.
 */
/** `/dr/x/`, `/dr/x` and `https://www.paziresh24.com/dr/x/` are the same profile. */
const samePath = (a: string, b: string) => {
  const path = (u: string) => u.replace(/^https?:\/\/[^/]+/, '').replace(/\/+$/, '');
  return path(a) === path(b);
};
const cardClick = (onClick: Clicked, block: string, card: LandingCard, position: number, extra?: Record<string, unknown>) => (event: { target: unknown }) => {
  const own = String(card.url ?? '');
  const anchor = (event.target as Element | null)?.closest?.('a');
  const href = anchor?.getAttribute('href') ?? own;
  onClick(block, samePath(href, own) ? 'doctor' : 'action', String(card.id ?? ''), position, href, extra);
};

/** Own cache root: the profile page seeds itself from every `Search` entry, and these lists are not a search. */
const LANDING_QUERY_KEY = 'dr56-landing';
const STALE = 10 * 60 * 1000;
/** A group with many doctors but no neighbourhood need of its own (a 2020 group the API still lists). */
const AREA_SKIP = ['corona-virus'];
const ROW_LIMIT = 20;

const useLandingSearch = (route: string, query: Record<string, string>, enabled = true, user = '') =>
  useQuery([LANDING_QUERY_KEY, route, query, user], () => search({ route, query: { ...query, ref: LANDING_REF } }), {
    staleTime: STALE,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    enabled,
  });

const routeOf = (citySlug: string, path: string) => `${citySlug}${path ? `/${path.replace(/\/$/, '')}` : ''}`;


/** A horizontal row of the search page's own ProductCard, same mapping as `OnlineDoctorsRow`. */
const DoctorRow = ({
  id,
  title,
  cards,
  allHref,
  position,
  ctx,
}: {
  id: string;
  title: string;
  cards: LandingCard[];
  allHref?: string;
  position: number;
  ctx: LandingCtx;
}) => {
  const onClick = clicker(ctx);
  return (
    <Impression ctx={ctx} blockId={id} position={position}>
      <section className="flex flex-col min-w-0 space-y-2" data-testid={`landing-row-${id}`}>
        <div className="flex items-center justify-between">
          <Text as="h2" fontSize="sm" fontWeight="bold">
            {title}
          </Text>
          {allHref && (
            <Link href={allHref} shallow scroll className="text-sm text-primary" onClick={() => onClick(id, 'all', 'all', 0, allHref)}>
              همه
            </Link>
          )}
        </div>
        <div className="flex items-start overflow-x-auto no-scroll space-s-3 pb-1">
          {cards.map((card, i) => (
            <div
              key={String(card.id ?? i)}
              className="w-[85%] shrink-0 md:w-[22rem]"
              data-testid="landing-row-card"
              onClickCapture={cardClick(onClick, id, card, i + 1)}
            >
              <ProductCard
                title={fullName(card)}
                subTitle={card.display_expertise}
                avatarSrc={card.image as string | undefined}
                avatarAltText={[fullName(card), card.display_expertise].filter(Boolean).join(' ')}
                avatarRingColor="blue"
                satisfactionPercent={card.satisfaction as number | undefined}
                rateCount={card.rates_count as number | undefined}
                price={card.price as string | undefined}
                badges={card.badges as unknown[]}
                actionButtons={card.actions as unknown[]}
                url={cardUrl(card)}
              />
            </div>
          ))}
        </div>
      </section>
    </Impression>
  );
};

/**
 * Everything below the services box (DR-56 v1–v3): the visitor's own doctors, the specialty rows, the
 * patients' choice tabs, hospitals, neighbourhoods. Each row is one no-text search on today's API; a
 * doctor shown in one row is not repeated in a later one.
 */
export const LandingRows = ({ citySlug, cityName, isConsult, categories, ctx }: RowsProps) => {
  const onClick = clicker(ctx);
  const consult: Record<string, string> = isConsult ? { turn_type: 'consult' } : {};
  const base = `/s/${citySlug}/`;
  const shelves = isConsult ? consultShelves : presenceShelves;
  const [qualityTab, setQualityTab] = useState(qualityTabs[0].id);
  const quality = qualityTabs.find(t => t.id === qualityTab) ?? qualityTabs[0];

  // DR-02: the no-text list is personal for a signed-in visitor with history; only those cards are kept.
  // Asked only when signed in, and cached per user: a shared device must never show the last visitor's doctors.
  const isLogin = useUserInfoStore(state => state.isLogin);
  const loginPending = useUserInfoStore(state => state.pending);
  const userId = useUserInfoStore(state => String(state.info?.id ?? ''));
  const yours = useLandingSearch(`${citySlug}/doctor`, { ...consult, limit: String(ROW_LIMIT) }, isLogin && !!userId, userId);
  const rows = useQueries({
    queries: shelves.map(shelf => ({
      queryKey: [LANDING_QUERY_KEY, routeOf(citySlug, shelf.path), shelf.params],
      queryFn: () =>
        search({ route: routeOf(citySlug, shelf.path), query: { ...shelf.params, limit: String(ROW_LIMIT), ref: LANDING_REF } }),
      staleTime: STALE,
      refetchOnMount: false,
      refetchOnWindowFocus: false,
    })),
  });
  const qualityQuery = useLandingSearch(citySlug, { ...consult, [quality.param]: 'true', limit: String(ROW_LIMIT) });

  const picked = useMemo(() => {
    const seen = new Set<string>();
    const result = (q: { data?: any }) => (q.data?.search?.result ?? []) as LandingCard[];
    const your = pickCards(result(yours).filter(isPersonal), { size: SHELF_SIZE, seen });
    const shelfRows = shelves.map((shelf: DoctorShelf, i) => {
      // Counted after the doctors already shown are taken out: what the row can still show decides its name.
      const all = result(rows[i] ?? {}).filter(card => !seen.has(String(card.id ?? card.title ?? '')));
      const strict = all.filter(card => qualifies(card, shelf.only));
      const usesFallback = !!shelf.fallbackTitle && strict.length < MIN_RECOMMENDED;
      // Small cities: too few «منتخب» for a row with that name, so the plain row of the specialty instead.
      const pool = usesFallback
        ? all.filter(card => qualifies(card, shelf.only === 'recommended_psychologist' ? 'psychologist' : undefined))
        : strict;
      return {
        shelf,
        title: usesFallback ? String(shelf.fallbackTitle).replace('{city}', cityName) : shelf.title,
        cards: pickCards(pool, { size: SHELF_SIZE, seen, diverse: shelf.diverse }),
      };
    });
    const qualityCards = pickCards(result(qualityQuery), { size: SHELF_SIZE, seen, diverse: true });
    return { your, shelfRows, qualityCards };
  }, [yours.dataUpdatedAt, isLogin, rows.map(r => r.dataUpdatedAt).join('|'), qualityQuery.dataUpdatedAt, shelves, cityName]); // eslint-disable-line react-hooks/exhaustive-deps

  const qualityHref = landingUrl(base, { ...consult, [quality.param]: 'true' }, 'quality', 0);
  const pos = (blockId: string) => blockPosition(isConsult, blockId);
  // The first row sits in room the pre-paint script already kept (landingSlot `ROWS`), so it is drawn only once
  // whether the visitor is signed in is known and their own doctors and the first specialty row are both in; it takes the first row that has cards,
  // so an empty or failed first row leaves no blank room above the results.
  const yoursSettled = !yours.fetchStatus || yours.fetchStatus === 'idle';
  // A disabled query counts as settled, so also wait until we know whether the visitor is signed in: otherwise
  // the city row is drawn first and «پزشکان شما» pushes it down a moment later.
  // Latched: a later sign-in (Google One Tap, the header) sets `pending` again and may leave it set if it fails,
  // and the rows already on screen must not blank out and mount again for it.
  const drawn = useRef(false);
  if (!loginPending && yoursSettled && (rows[0]?.isFetched || rows[0]?.isError)) drawn.current = true;
  const firstReady = drawn.current;
  const rowFor = ({ shelf, title, cards }: typeof picked.shelfRows[number]) =>
    cards.length ? (
      <DoctorRow
        key={shelf.id}
        id={shelf.id}
        title={title}
        cards={cards}
        allHref={landingUrl(base + shelf.path, shelf.params, shelf.id, 0)}
        position={pos(shelf.id)}
        ctx={ctx}
      />
    ) : null;
  const candidates = [
    ...(picked.your.length ? [<DoctorRow key="your_doctors" id="your_doctors" title={YOUR_DOCTORS_TITLE} cards={picked.your} position={pos('your_doctors')} ctx={ctx} />] : []),
    ...picked.shelfRows.map((row, i) => (rows[i]?.isFetched ? rowFor(row) : 'pending')),
  ];
  const firstIndex = candidates.findIndex(c => c && c !== 'pending');

  return (
    <div className="flex flex-col w-full space-y-5" data-testid="landing-rows">
      <div className="min-h-[19.5rem] flex flex-col space-y-5" data-testid="landing-rows-first">
        {firstReady && firstIndex >= 0 && candidates[firstIndex]}
      </div>
      {firstReady
        ? candidates.map((row, i) => {
            if (i === firstIndex) return null;
            // A later row keeps its room while it loads, so a row arriving late moves nothing on screen; an
            // empty one collapses (below the fold by then).
            if (row === 'pending') return <div key={`pending-${i}`} className="min-h-[19.5rem]" data-testid="landing-row-pending" />;
            return row;
          })
        : // Before the first row is chosen: the room of the other specialty rows (what landingSlot reserves).
          picked.shelfRows.slice(1).map(({ shelf }) => <div key={shelf.id} className="min-h-[19.5rem]" data-testid="landing-row-pending" />)}
      <Impression ctx={ctx} blockId="quality" position={pos('quality')}>
        <section className="flex flex-col min-w-0 space-y-2 min-h-[23rem]" data-testid="landing-row-quality">
          <div className="flex items-center justify-between">
            <Text as="h2" fontSize="sm" fontWeight="bold">
              {QUALITY_TITLE}
            </Text>
            <Link
              href={qualityHref}
              shallow
              scroll
              className="text-sm text-primary"
              onClick={() => onClick('quality', 'all', quality.id, 0, qualityHref)}
            >
              همه
            </Link>
          </div>
          <Tabs value={qualityTab} onChange={value => setQualityTab(String(value))} className="border-b border-slate-100">
            {qualityTabs.map(tab => (
              <Tab key={tab.id} value={tab.id} label={tab.label} />
            ))}
          </Tabs>
          <div className="flex items-start overflow-x-auto no-scroll space-s-3 pb-1">
            {picked.qualityCards.map((card, i) => (
              <div
                key={String(card.id ?? i)}
                className="w-[85%] shrink-0 md:w-[22rem]"
                data-testid="landing-row-card"
                onClickCapture={cardClick(onClick, 'quality', card, i + 1, { tab: quality.id })}
              >
                <ProductCard
                  title={fullName(card)}
                  subTitle={card.display_expertise}
                  avatarSrc={card.image as string | undefined}
                  avatarAltText={[fullName(card), card.display_expertise].filter(Boolean).join(' ')}
                  avatarRingColor="blue"
                  satisfactionPercent={card.satisfaction as number | undefined}
                  rateCount={card.rates_count as number | undefined}
                  price={card.price as string | undefined}
                  badges={card.badges as unknown[]}
                  actionButtons={card.actions as unknown[]}
                  url={cardUrl(card)}
                />
              </div>
            ))}
          </div>
        </section>
      </Impression>
      {!isConsult && <Hospitals citySlug={citySlug} position={pos('hospitals')} ctx={ctx} />}
      {!isConsult && <Areas categories={categories} cityName={cityName} position={pos('areas')} ctx={ctx} />}
      <TrustStrip position={pos('trust')} ctx={ctx} />
    </div>
  );
};

const Hospitals = ({ citySlug, position, ctx }: { citySlug: string; position: number; ctx: LandingCtx }) => {
  const onClick = clicker(ctx);
  const { data } = useLandingSearch(citySlug, { result_type: HOSPITALS_RESULT_TYPE, limit: '8' });
  const centers: { id?: string; title?: string; url?: string; display_address?: string }[] = data?.search?.result ?? [];
  if (!centers.length) return null;
  const allHref = landingUrl(`/s/${citySlug}/`, { result_type: HOSPITALS_RESULT_TYPE }, 'hospitals', 0);
  return (
    <Impression ctx={ctx} blockId="hospitals" position={position}>
      <Card className="space-y-2" data-testid="landing-row-hospitals">
        <div className="flex items-center justify-between">
          <Text as="h2" fontSize="sm" fontWeight="bold">
            {HOSPITALS_TITLE}
          </Text>
          <Link
            href={allHref}
            shallow
            scroll
            className="text-sm text-primary"
            onClick={() => onClick('hospitals', 'all', 'all', 0, allHref)}
          >
            همه
          </Link>
        </div>
        <div className="flex flex-col divide-y divide-slate-100">
          {centers.map((center, i) => (
            <Link
              key={String(center.id ?? i)}
              href={String(center.url ?? '')}
              shallow
              scroll
              className="flex flex-col py-2"
              onClick={() => onClick('hospitals', 'center', String(center.id ?? ''), i + 1, String(center.url ?? ''))}
            >
              <Text fontWeight="medium" fontSize="sm" className="transition-colors hover:text-primary">
                {center.title}
              </Text>
              {center.display_address && (
                <Text fontSize="xs" className="text-slate-500 line-clamp-1">
                  {center.display_address}
                </Text>
              )}
            </Link>
          ))}
        </div>
      </Card>
    </Impression>
  );
};

/** An area page needs a specialty (DR-43), and a pair with no doctor is a 404: specialty first, then its areas. */
const Areas = ({ categories, cityName, position, ctx }: { categories: RowsProps['categories']; cityName: string; position: number; ctx: LandingCtx }) => {
  const onClick = clicker(ctx);
  const { handleOpen, handleClose, modalProps } = useModal();
  const [specialty, setSpecialty] = useState<{ title: string; url: string } | null>(null);
  const specialties = categories
    .filter(c => c.url && c.title && !AREA_SKIP.some(slug => c.url!.includes(`/${slug}/`)))
    .sort((a, b) => (b.count ?? 0) - (a.count ?? 0))
    .slice(0, AREA_SPECIALTIES)
    // «زنان، زایمان و نازایی تهران» ⇒ «زنان، زایمان و نازایی»: the city is already the page's
    .map(c => {
      const title = String(c.title);
      return { url: c.url as string, title: cityName && title.endsWith(` ${cityName}`) ? title.slice(0, -cityName.length - 1) : title };
    });
  const route = specialty ? specialty.url.replace(/^\/s\//, '').replace(/\/$/, '') : '';
  const { data, isLoading, isError } = useLandingSearch(route, { limit: '1' }, !!specialty);
  const areas: { title?: string; value?: string; count?: number; href?: string }[] =
    (data?.filters ?? []).find((f: { name?: string }) => f?.name === 'area')?.items ?? [];
  if (!specialties.length) return null;
  return (
    <Impression ctx={ctx} blockId="areas" position={position}>
      <Card className="space-y-2" data-testid="landing-row-areas">
        <div className="flex flex-col">
          <Text as="h2" fontSize="sm" fontWeight="bold">
            {AREAS_TITLE}
          </Text>
          <Text fontSize="xs" className="text-slate-500">
            {AREAS_SUBTITLE}
          </Text>
        </div>
        <div className="flex flex-wrap gap-2">
          {specialties.map((s, i) => (
            <Chips
              key={s.url}
              className="!bg-white !text-slate-700 border border-slate-100"
              onClick={() => {
                setSpecialty(s);
                onClick('areas', 'specialty', s.url, i + 1, s.url);
                handleOpen();
              }}
            >
              {s.title}
            </Chips>
          ))}
        </div>
        <Modal title={specialty?.title} {...modalProps} name="dr56-areas">
          <div className="flex flex-col divide-y divide-slate-100" data-testid="landing-areas-list">
            {isLoading && <Text fontSize="sm">در حال بارگذاری…</Text>}
            {isError && <Text fontSize="sm">فهرست محله‌ها نیامد؛ دوباره امتحان کنید.</Text>}
            {!isLoading && !isError && !areas.length && <Text fontSize="sm">برای این تخصص صفحهٔ محله‌ای نیست.</Text>}
            {areas
              .filter(a => a.value && /^[a-z0-9-]+$/.test(a.value))
              .map((area, i) => {
                const href = landingUrl(`${specialty?.url}${area.value}/`, {}, 'areas', i + 1);
                return (
                  <Link
                    key={area.value}
                    href={href}
                    shallow
                    scroll
                    className="flex items-center justify-between py-2 min-h-[44px]"
                    onClick={() => {
                      onClick('areas', 'area', String(area.value), i + 1, href);
                      handleClose();
                    }}
                  >
                    <Text fontSize="sm">{area.title}</Text>
                    <Text fontSize="xs" className="text-slate-500">
                      {(area.count ?? 0).toLocaleString('fa-IR')} پزشک
                    </Text>
                  </Link>
                );
              })}
          </div>
        </Modal>
      </Card>
    </Impression>
  );
};

/**
 * The trust strip, in the only form that is checked: one count the search API itself returns, platform-wide
 * (a city's own total widens small cities to their province). The four written claims of the plan
 * («فقط ویزیت‌شده نظر می‌دهد», refunds, …) stay out until checked against today's product rules.
 */
const TrustStrip = ({ position, ctx }: { position: number; ctx: LandingCtx }) => {
  const { data } = useLandingSearch('ir', { turn_type: 'consult', limit: '1' });
  const online: number | undefined = data?.search?.total;
  if (!online) return null;
  return (
    <Impression ctx={ctx} blockId="trust" position={position}>
      <div className="flex justify-center py-2 text-xs text-slate-600" data-testid="landing-trust">
        <span>{TRUST_ONLINE.replace('{n}', online.toLocaleString('fa-IR'))}</span>
      </div>
    </Impression>
  );
};
