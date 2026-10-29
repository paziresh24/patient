import { search } from '@/common/apis/services/search/search';
import Card from '@/common/components/atom/card';
import Chips from '@/common/components/atom/chips';
import Skeleton from '@/common/components/atom/skeleton';
import Modal from '@/common/components/atom/modal';
import { Tab, Tabs } from '@/common/components/atom/tabs';
import Text from '@/common/components/atom/text';
import useModal from '@/common/hooks/useModal';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import ProductCard from '.plasmic/ProductCard';
import { useQueries, useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { ChevronIcon } from '@/common/components/icons/chevron';
import { ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import {
  AREA_CHIPS,
  AREA_SOURCES,
  AREA_SPECIALTIES,
  AREAS_SUBTITLE,
  CATEGORIES_TITLE,
  CATEGORIES_VISIBLE,
  HOSPITALS_POOL,
  HOSPITALS_SHOWN,
  SEE_ALL,
  AREAS_TITLE,
  blockPosition,
  consultShelves,
  DoctorShelf,
  HOSPITALS_RESULT_TYPE,
  HOSPITALS_TITLE,
  presenceShelves,
  QUALITY_EMPTY,
  QUALITY_TITLE,
  qualityTabs,
  SHELF_SIZE,
  TRUST_ONLINE,
  YOUR_DOCTORS_TITLE,
} from './landingContent';
import {
  cardUrl,
  fallbackFilter,
  firstAddress,
  fullName,
  isPersonal,
  LandingCard,
  MIN_RECOMMENDED,
  pickCards,
  primaryAction,
  qualifies,
  rankCenters,
  samePath,
  shownBadges,
} from './landingPick';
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
const cardClick =
  (onClick: Clicked, block: string, card: LandingCard, position: number, extra?: Record<string, unknown>) =>
  (event: { target: unknown }) => {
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
const FILTERED_ROW_LIMIT = 40;

const useLandingSearch = (route: string, query: Record<string, string>, enabled = true, user = '') =>
  useQuery([LANDING_QUERY_KEY, route, query, user], () => search({ route, query: { ...query, ref: LANDING_REF } }), {
    staleTime: STALE,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    enabled,
  });

const routeOf = (citySlug: string, path: string) => `${citySlug}${path ? `/${path.replace(/\/$/, '')}` : ''}`;

/**
 * One box per block, its «مشاهدهٔ همه» inside the box's own header (owner, 2026-10-29: on desktop a bare «همه»
 * between two rows read as belonging to either).
 */
export const LandingBox = ({
  title,
  subtitle,
  allHref,
  onAll,
  testId,
  className = '',
  children,
}: {
  title: string;
  subtitle?: string;
  allHref?: string;
  onAll?: () => void;
  testId?: string;
  className?: string;
  children: ReactNode;
}) => (
  <Card className={`space-y-3 min-w-0 ${className}`} data-testid={testId}>
    <div className="flex items-start justify-between gap-3">
      <div className="flex flex-col min-w-0">
        <Text as="h2" fontSize="sm" fontWeight="bold">
          {title}
        </Text>
        {subtitle && (
          <Text fontSize="xs" className="text-slate-500">
            {subtitle}
          </Text>
        )}
      </div>
      {allHref && (
        <Link href={allHref} shallow scroll className="flex items-center gap-1 text-xs font-medium shrink-0 text-primary" onClick={onAll}>
          {SEE_ALL}
          <ChevronIcon dir="left" />
        </Link>
      )}
    </div>
    {children}
  </Card>
);

/** A doctor row while it loads: the box, its title bar and grey cards of the real card's size. */
const CardsSkeleton = () => (
  <div className="flex overflow-hidden space-s-3" aria-hidden>
    {[0, 1, 2, 3].map(i => (
      <Skeleton key={i} w="85%" h="15.5rem" rounded="lg" className="shrink-0 md:!w-[20rem]" />
    ))}
  </div>
);
const RowSkeleton = () => (
  <Card className="space-y-3 min-w-0" data-testid="landing-row-pending" aria-busy>
    <Skeleton w="11rem" h="1rem" rounded="full" />
    <CardsSkeleton />
  </Card>
);
/** A list or chip box while it loads, under its real title. */
const ListSkeleton = ({ title, chips = false }: { title: string; chips?: boolean }) => (
  <Card className="space-y-3 min-w-0" data-testid="landing-box-pending" aria-busy>
    <Text as="h2" fontSize="sm" fontWeight="bold">
      {title}
    </Text>
    <div className={chips ? 'flex flex-wrap gap-2' : 'flex flex-col space-y-3'}>
      {[0, 1, 2, 3, 4, 5].map(i =>
        chips ? (
          <Skeleton key={i} w="5rem" h="2rem" rounded="full" />
        ) : (
          <Skeleton key={i} w={`${60 + (i % 3) * 12}%`} h="1rem" rounded="full" />
        ),
      )}
    </div>
  </Card>
);

/** A horizontal row; on desktop (no touch swipe, often no horizontal wheel) with previous/next buttons. */
const Scroller = ({ count, children }: { count: number; children: ReactNode }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: true, end: true });
  const update = () => {
    const el = ref.current;
    if (!el) return;
    // RTL: scrollLeft runs from 0 down to negative values.
    const x = Math.abs(el.scrollLeft);
    const start = x < 4;
    const end = x + el.clientWidth >= el.scrollWidth - 4;
    setEdges(prev => (prev.start === start && prev.end === end ? prev : { start, end }));
  };
  useEffect(update, [count]);
  useEffect(() => {
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const go = (forward: boolean) => {
    const el = ref.current;
    if (!el) return;
    const rtl = getComputedStyle(el).direction === 'rtl';
    el.scrollBy({ left: (forward === rtl ? -1 : 1) * el.clientWidth * 0.85, behavior: 'smooth' });
  };
  const arrow =
    'absolute top-1/2 z-10 hidden -translate-y-1/2 items-center justify-center w-9 h-9 bg-white rounded-full shadow-card text-slate-700 md:flex';
  return (
    <div className="relative">
      <div
        ref={ref}
        onScroll={update}
        className="flex items-stretch pb-1 overflow-x-auto no-scroll space-s-3 snap-x"
        data-testid="landing-scroller"
      >
        {children}
      </div>
      {!edges.start && (
        <button type="button" aria-label="قبلی" onClick={() => go(false)} className={`${arrow} -right-3`} data-testid="landing-scroll-back">
          <ChevronIcon dir="right" />
        </button>
      )}
      {!edges.end && (
        <button type="button" aria-label="بعدی" onClick={() => go(true)} className={`${arrow} -left-3`} data-testid="landing-scroll-next">
          <ChevronIcon dir="left" />
        </button>
      )}
    </div>
  );
};

/**
 * The search page's own ProductCard, same mapping as `OnlineDoctorsRow`, with one button (primaryAction) and
 * without the badges the row's title already says. Every card of a row is as tall as the tallest.
 */
const DoctorCards = ({
  block,
  cards,
  isConsult,
  hideBadges,
  extra,
  ctx,
}: {
  block: string;
  cards: LandingCard[];
  isConsult: boolean;
  hideBadges?: string[];
  extra?: Record<string, unknown>;
  ctx: LandingCtx;
}) => {
  const onClick = clicker(ctx);
  return (
    <Scroller count={cards.length}>
      {cards.map((card, i) => (
        <div
          key={String(card.id ?? i)}
          className="flex w-[85%] shrink-0 snap-start overflow-hidden border rounded-lg border-slate-200 md:w-[20rem] [&>*]:w-full [&>*]:h-full"
          data-testid="landing-row-card"
          onClickCapture={cardClick(onClick, block, card, i + 1, extra)}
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
            badges={shownBadges(card.badges, hideBadges)}
            actionButtons={primaryAction(card.actions, isConsult)}
            url={cardUrl(card)}
          />
        </div>
      ))}
    </Scroller>
  );
};

const DoctorRow = ({
  id,
  title,
  cards,
  allHref,
  position,
  isConsult,
  hideBadges,
  ctx,
}: {
  id: string;
  title: string;
  cards: LandingCard[];
  allHref?: string;
  position: number;
  isConsult: boolean;
  hideBadges?: string[];
  ctx: LandingCtx;
}) => {
  const onClick = clicker(ctx);
  return (
    <Impression ctx={ctx} blockId={id} position={position}>
      <section className="flex flex-col min-w-0" data-testid={`landing-row-${id}`}>
        <LandingBox title={title} allHref={allHref} onAll={() => allHref && onClick(id, 'all', 'all', 0, allHref)}>
          <DoctorCards block={id} cards={cards} isConsult={isConsult} hideBadges={hideBadges} ctx={ctx} />
        </LandingBox>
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
  // Not only this city (owner, 2026-10-29): the visitor's doctors here first, then their doctors elsewhere.
  const yours = useLandingSearch(`${citySlug}/doctor`, { ...consult, limit: String(ROW_LIMIT) }, isLogin && !!userId, userId);
  const yoursElsewhere = useLandingSearch(
    'ir/doctor',
    { ...consult, limit: String(ROW_LIMIT) },
    isLogin && !!userId && citySlug !== 'ir',
    userId,
  );
  const rows = useQueries({
    queries: shelves.map(shelf => ({
      queryKey: [LANDING_QUERY_KEY, routeOf(citySlug, shelf.path), shelf.params, shelf.only ? FILTERED_ROW_LIMIT : ROW_LIMIT],
      queryFn: () =>
        // A filtered row reads more: Tehran had 6 «منتخب» GPs and 4 psychologists among the first 20 (2026-10-29).
        search({
          route: routeOf(citySlug, shelf.path),
          query: { ...shelf.params, limit: String(shelf.only ? FILTERED_ROW_LIMIT : ROW_LIMIT), ref: LANDING_REF },
        }),
      staleTime: STALE,
      refetchOnMount: false,
      refetchOnWindowFocus: false,
    })),
  });
  const qualityQuery = useLandingSearch(citySlug, { ...consult, [quality.param]: 'true', limit: String(ROW_LIMIT) });

  const picked = useMemo(() => {
    const seen = new Set<string>();
    const result = (q: { data?: any }) => (q.data?.search?.result ?? []) as LandingCard[];
    const your = pickCards([...result(yours), ...result(yoursElsewhere)].filter(isPersonal), { size: SHELF_SIZE, seen });
    const shelfRows = shelves.map((shelf: DoctorShelf, i) => {
      // Counted after the doctors already shown are taken out: what the row can still show decides its name.
      const all = result(rows[i] ?? {}).filter(card => !seen.has(String(card.id ?? card.title ?? '')));
      const strict = all.filter(card => qualifies(card, shelf.only));
      const usesFallback = !!shelf.fallbackTitle && strict.length < MIN_RECOMMENDED;
      // Small cities: too few «منتخب» for a row with that name, so the plain row of the specialty instead.
      const pool = usesFallback ? all.filter(card => qualifies(card, fallbackFilter(shelf.only))) : strict;
      return {
        shelf,
        // a row that fell back to the plain title keeps the «منتخب» badge of the few that have it
        hideBadges: usesFallback ? [] : shelf.hideBadges,
        title: (usesFallback ? String(shelf.fallbackTitle) : shelf.title).replace('{city}', cityName).trim(),
        cards: pickCards(pool, { size: SHELF_SIZE, seen, diverse: shelf.diverse }),
      };
    });
    const qualityCards = pickCards(result(qualityQuery), { size: SHELF_SIZE, seen, diverse: true });
    return { your, shelfRows, qualityCards };
  }, [
    yours.dataUpdatedAt,
    yoursElsewhere.dataUpdatedAt,
    isLogin,
    rows.map(r => r.dataUpdatedAt).join('|'),
    qualityQuery.dataUpdatedAt,
    shelves,
    cityName,
  ]); // eslint-disable-line react-hooks/exhaustive-deps

  const qualityLoading = qualityQuery.isLoading && qualityQuery.fetchStatus !== 'idle';
  // Once it has shown doctors the box stays, tabs and all: an empty or failed tab says so instead of taking the
  // box (and the way back to the other tabs) away under the visitor's tap.
  const qualityShown = useRef(false);
  if (picked.qualityCards.length) qualityShown.current = true;
  const qualityHref = landingUrl(base, { ...consult, [quality.param]: 'true' }, 'quality', 0);
  const pos = (blockId: string) => blockPosition(isConsult, blockId);
  // The first row sits in room the pre-paint script already kept (landingSlot `ROWS`), so it is drawn only once
  // whether the visitor is signed in is known and their own doctors and the first specialty row are both in; it takes the first row that has cards,
  // so an empty or failed first row leaves no blank room above the results.
  const yoursSettled = [yours, yoursElsewhere].every(q => !q.fetchStatus || q.fetchStatus === 'idle');
  // A disabled query counts as settled, so also wait until we know whether the visitor is signed in: otherwise
  // the city row is drawn first and «پزشکان شما» pushes it down a moment later.
  // Latched: a later sign-in (Google One Tap, the header) sets `pending` again and may leave it set if it fails,
  // and the rows already on screen must not blank out and mount again for it.
  const drawn = useRef(false);
  if (!loginPending && yoursSettled && (rows[0]?.isFetched || rows[0]?.isError)) drawn.current = true;
  const firstReady = drawn.current;
  const rowFor = ({ shelf, title, cards, hideBadges }: typeof picked.shelfRows[number]) =>
    cards.length ? (
      <DoctorRow
        key={shelf.id}
        id={shelf.id}
        title={title}
        cards={cards}
        allHref={landingUrl(base + shelf.path, shelf.params, shelf.id, 0)}
        position={pos(shelf.id)}
        isConsult={isConsult}
        hideBadges={hideBadges}
        ctx={ctx}
      />
    ) : null;
  const candidates = [
    ...(picked.your.length
      ? [
          <DoctorRow
            key="your_doctors"
            id="your_doctors"
            title={YOUR_DOCTORS_TITLE}
            cards={picked.your}
            position={pos('your_doctors')}
            isConsult={isConsult}
            ctx={ctx}
          />,
        ]
      : []),
    ...picked.shelfRows.map((row, i) => (rows[i]?.isFetched ? rowFor(row) : 'pending')),
  ];
  const firstIndex = candidates.findIndex(c => c && c !== 'pending');

  return (
    <div className="flex flex-col w-full space-y-5" data-testid="landing-rows">
      <div className="min-h-[19.5rem] flex flex-col space-y-5" data-testid="landing-rows-first">
        {firstReady ? firstIndex >= 0 && candidates[firstIndex] : <RowSkeleton />}
      </div>
      {firstReady
        ? candidates.map((row, i) => {
            if (i === firstIndex) return null;
            // A later row keeps its room while it loads, so a row arriving late moves nothing on screen; an
            // empty one collapses (below the fold by then).
            if (row === 'pending') return <RowSkeleton key={`pending-${i}`} />;
            return row;
          })
        : // Before the first row is chosen: the room of the other specialty rows (what landingSlot reserves).
          picked.shelfRows.slice(1).map(({ shelf }) => <RowSkeleton key={shelf.id} />)}
      {/* No empty box (owner, 2026-10-29): gone once its answer has no doctor; a skeleton while a tab loads. */}
      {(qualityLoading || picked.qualityCards.length > 0 || qualityShown.current) && (
        <Impression ctx={ctx} blockId="quality" position={pos('quality')}>
          <section className="flex flex-col min-w-0 min-h-[23rem]" data-testid="landing-row-quality">
            <LandingBox title={QUALITY_TITLE} allHref={qualityHref} onAll={() => onClick('quality', 'all', quality.id, 0, qualityHref)}>
              <Tabs value={qualityTab} onChange={value => setQualityTab(String(value))} className="border-b border-slate-100">
                {qualityTabs.map(tab => (
                  <Tab key={tab.id} value={tab.id} label={tab.label} />
                ))}
              </Tabs>
              {qualityLoading ? (
                <CardsSkeleton />
              ) : !picked.qualityCards.length ? (
                <Text fontSize="sm" className="py-6 text-center text-slate-500" data-testid="landing-quality-empty">
                  {QUALITY_EMPTY}
                </Text>
              ) : (
                <DoctorCards
                  block="quality"
                  cards={picked.qualityCards}
                  isConsult={isConsult}
                  hideBadges={[quality.badge]}
                  extra={{ tab: quality.id }}
                  ctx={ctx}
                />
              )}
            </LandingBox>
          </section>
        </Impression>
      )}
      {!isConsult && <Hospitals citySlug={citySlug} position={pos('hospitals')} ctx={ctx} />}
      {!isConsult && <Areas categories={categories} cityName={cityName} position={pos('areas')} ctx={ctx} />}
      <Categories categories={categories} cityName={cityName} isConsult={isConsult} position={pos('categories')} ctx={ctx} />
      <TrustStrip position={pos('trust')} ctx={ctx} />
    </div>
  );
};

const Hospitals = ({ citySlug, position, ctx }: { citySlug: string; position: number; ctx: LandingCtx }) => {
  const onClick = clicker(ctx);
  const { data, isLoading } = useLandingSearch(citySlug, { result_type: HOSPITALS_RESULT_TYPE, limit: String(HOSPITALS_POOL) });
  // The most visited hospitals and clinics (owner, 2026-10-29: «بر حسب بازدید و اقبال کاربران»), offices out.
  const centers = rankCenters(
    (data?.search?.result ?? []) as { id?: string; title?: string; url?: string; display_address?: string; view?: unknown }[],
    HOSPITALS_SHOWN,
  );
  if (isLoading) return <ListSkeleton title={HOSPITALS_TITLE} />;
  if (!centers.length) return null;
  const allHref = landingUrl(`/s/${citySlug}/`, { result_type: HOSPITALS_RESULT_TYPE }, 'hospitals', 0);
  return (
    <Impression ctx={ctx} blockId="hospitals" position={position}>
      <LandingBox
        title={HOSPITALS_TITLE}
        allHref={allHref}
        onAll={() => onClick('hospitals', 'all', 'all', 0, allHref)}
        testId="landing-row-hospitals"
      >
        <div className="grid grid-cols-1 md:grid-cols-2 md:gap-x-6">
          {centers.map((center, i) => (
            <Link
              key={String(center.id ?? i)}
              href={String(center.url ?? '')}
              shallow
              scroll
              className="flex flex-col py-2 border-b border-slate-100"
              onClick={() => onClick('hospitals', 'center', String(center.id ?? ''), i + 1, String(center.url ?? ''))}
            >
              <Text fontWeight="medium" fontSize="sm" className="transition-colors hover:text-primary">
                {center.title}
              </Text>
              {firstAddress(center.display_address) && (
                <Text fontSize="xs" className="text-slate-500 line-clamp-1">
                  {firstAddress(center.display_address)}
                </Text>
              )}
            </Link>
          ))}
        </div>
      </LandingBox>
    </Impression>
  );
};

type AreaItem = { title?: string; value?: string; count?: number; href?: string };
const areasOf = (data: any): AreaItem[] =>
  ((data?.filters ?? []).find((f: { name?: string }) => f?.name === 'area')?.items ?? []).filter(
    (a: AreaItem) => a.value && /^[a-z0-9-]+$/.test(a.value),
  );

/**
 * Neighbourhood first (owner, 2026-10-29: the box showed specialties under a neighbourhood title). An area page
 * needs a specialty (DR-43) and a pair without doctors is a 404, so: the city's neighbourhoods with the most
 * doctors (from its largest specialties), then, for the chosen one, the specialties that really have doctors there.
 */
const Areas = ({
  categories,
  cityName,
  position,
  ctx,
}: {
  categories: RowsProps['categories'];
  cityName: string;
  position: number;
  ctx: LandingCtx;
}) => {
  const onClick = clicker(ctx);
  const { handleOpen, handleClose, modalProps } = useModal();
  const [area, setArea] = useState<{ value: string; title: string } | null>(null);
  const specialties = topSpecialties(categories, cityName).slice(0, AREA_SPECIALTIES);
  // Its three requests only when the box is about to be seen (most visits never scroll this far).
  const [near, nearRef] = useNearViewport();
  const routeOfUrl = (url: string) => url.replace(/^\/s\//, '').replace(/\/$/, '');
  const lists = useQueries({
    queries: specialties.map((sp, i) => ({
      queryKey: [LANDING_QUERY_KEY, routeOfUrl(sp.url), { limit: '1' }, ''],
      queryFn: () => search({ route: routeOfUrl(sp.url), query: { limit: '1', ref: LANDING_REF } }),
      staleTime: STALE,
      refetchOnMount: false,
      refetchOnWindowFocus: false,
      // The first few give the neighbourhood chips; the rest only once a neighbourhood is chosen.
      enabled: (near && i < AREA_SOURCES) || !!area,
    })),
  });
  const chips = useMemo(() => {
    const total = new Map<string, AreaItem & { count: number }>();
    lists.slice(0, AREA_SOURCES).forEach(q =>
      areasOf(q.data).forEach(a => {
        const prev = total.get(a.value as string);
        total.set(a.value as string, { ...a, count: (prev?.count ?? 0) + (a.count ?? 0) });
      }),
    );
    return Array.from(total.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, AREA_CHIPS);
  }, [
    lists
      .slice(0, AREA_SOURCES)
      .map(q => q.dataUpdatedAt)
      .join('|'),
  ]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!chips.length) {
    if (!specialties.length) return null;
    // Until it is near the screen: a marker the observer watches. Then a skeleton while its sources load, and
    // nothing at all if the city has no neighbourhood pages.
    // The marker is the box's own skeleton, so its room is there before the box: a visitor scrolling fast never
    // sees it pushed in (live 2026-10-29: CLS 0.276 once, on a cold cache). A city without neighbourhood pages
    // loses the room while it is still 600px below the screen.
    if (!near)
      return (
        <div ref={nearRef} data-testid="landing-areas-pending">
          <ListSkeleton title={AREAS_TITLE} chips />
        </div>
      );
    const sourcesLoading = lists.slice(0, AREA_SOURCES).some(q => q.isLoading && q.fetchStatus !== 'idle');
    return sourcesLoading ? <ListSkeleton title={AREAS_TITLE} chips /> : null;
  }
  const loading = !!area && lists.some(q => q.isLoading && q.fetchStatus !== 'idle');
  const failed = !!area && lists.every(q => q.isError);
  const here = area
    ? specialties
        .map((sp, i) => ({ sp, item: areasOf(lists[i]?.data).find(a => a.value === area.value) }))
        .filter((x): x is { sp: typeof specialties[number]; item: AreaItem } => !!x.item)
    : [];
  return (
    <Impression ctx={ctx} blockId="areas" position={position}>
      <LandingBox title={AREAS_TITLE} subtitle={AREAS_SUBTITLE} testId="landing-row-areas">
        <div className="flex flex-wrap gap-2">
          {chips.map((a, i) => (
            <Chips
              key={a.value}
              className="!bg-white !text-slate-700 border border-slate-200"
              onClick={() => {
                setArea({ value: a.value as string, title: String(a.title ?? '') });
                onClick('areas', 'area', String(a.value), i + 1, '');
                handleOpen();
              }}
            >
              {a.title}
            </Chips>
          ))}
        </div>
        <Modal title={area ? `پزشکان ${area.title}` : ''} {...modalProps} name="dr56-areas">
          <div className="flex flex-col divide-y divide-slate-100" data-testid="landing-areas-list">
            {loading && !here.length && <Text fontSize="sm">در حال بارگذاری…</Text>}
            {failed && <Text fontSize="sm">فهرست تخصص‌ها نیامد؛ دوباره امتحان کنید.</Text>}
            {!loading && !failed && !here.length && <Text fontSize="sm">برای این محله هنوز صفحهٔ تخصصی نداریم.</Text>}
            {here.map(({ sp, item }, i) => {
              const href = landingUrl(`${sp.url}${area?.value}/`, {}, 'areas', i + 1);
              return (
                <Link
                  key={sp.url}
                  href={href}
                  shallow
                  scroll
                  className="flex items-center justify-between py-2 min-h-[44px]"
                  onClick={() => {
                    onClick('areas', 'specialty', sp.url, i + 1, href, { area: area?.value });
                    handleClose();
                  }}
                >
                  <Text fontSize="sm">{sp.title}</Text>
                  <Text fontSize="xs" className="text-slate-500">
                    {(item.count ?? 0).toLocaleString('fa-IR')} پزشک
                  </Text>
                </Link>
              );
            })}
          </div>
        </Modal>
      </LandingBox>
    </Impression>
  );
};

const useNearViewport = (): [boolean, (node: HTMLDivElement | null) => void] => {
  const [near, setNear] = useState(typeof IntersectionObserver === 'undefined');
  const observer = useRef<IntersectionObserver | null>(null);
  const ref = (node: HTMLDivElement | null) => {
    observer.current?.disconnect();
    if (!node || near || typeof IntersectionObserver === 'undefined') return;
    observer.current = new IntersectionObserver(entries => entries.some(e => e.isIntersecting) && setNear(true), {
      rootMargin: '600px 0px',
    });
    observer.current.observe(node);
  };
  useEffect(() => () => observer.current?.disconnect(), []);
  return [near, ref];
};

/** The city's specialty groups, largest first, without the city in each name (the page is already that city's). */
const topSpecialties = (categories: RowsProps['categories'], cityName: string) =>
  categories
    .filter(c => c.url && c.title && !AREA_SKIP.some(slug => c.url!.includes(`/${slug}/`)))
    .sort((a, b) => (b.count ?? 0) - (a.count ?? 0))
    .map(c => {
      const title = String(c.title);
      return { url: c.url as string, title: cityName && title.endsWith(` ${cityName}`) ? title.slice(0, -cityName.length - 1) : title };
    });

/**
 * The specialty groups as one box like the others (owner, 2026-10-29: the old full-width list at the end was too
 * large for the new page; it stays in the HTML for crawlers and the control arm, hidden in this arm by landingSlot).
 */
const Categories = ({
  categories,
  cityName,
  isConsult,
  position,
  ctx,
}: {
  categories: RowsProps['categories'];
  cityName: string;
  isConsult: boolean;
  position: number;
  ctx: LandingCtx;
}) => {
  const onClick = clicker(ctx);
  const [open, setOpen] = useState(false);
  const all = categories
    .filter(c => c.url && c.title)
    .map(c => {
      const title = String(c.title);
      return { url: c.url as string, title: cityName && title.endsWith(` ${cityName}`) ? title.slice(0, -cityName.length - 1) : title };
    });
  if (!all.length) return null;
  const shown = open ? all : all.slice(0, CATEGORIES_VISIBLE);
  return (
    <Impression ctx={ctx} blockId="categories" position={position}>
      <LandingBox title={CATEGORIES_TITLE} testId="landing-row-categories">
        <div className="flex flex-wrap gap-2">
          {shown.map((c, i) => {
            const href = landingUrl(c.url.split('?')[0], isConsult ? { turn_type: 'consult' } : {}, 'categories', i + 1);
            return (
              <Link key={c.url} href={href} shallow scroll onClick={() => onClick('categories', 'specialty', c.url, i + 1, href)}>
                <Chips className="!bg-white !text-slate-700 border border-slate-200">{c.title}</Chips>
              </Link>
            );
          })}
          {all.length > CATEGORIES_VISIBLE && (
            <Chips className="!bg-white !text-primary" onClick={() => setOpen(v => !v)}>
              {open ? 'کمتر' : `بیشتر (${(all.length - CATEGORIES_VISIBLE).toLocaleString('fa-IR')})`}
            </Chips>
          )}
        </div>
      </LandingBox>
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
