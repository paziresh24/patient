import { search } from '@/common/apis/services/search/search';
import Card from '@/common/components/atom/card';
import Chips from '@/common/components/atom/chips';
import Skeleton from '@/common/components/atom/skeleton';
import Modal from '@/common/components/atom/modal';
import Text from '@/common/components/atom/text';
import useModal from '@/common/hooks/useModal';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import ProductCard from '.plasmic/ProductCard';
import { useDoctorCardLiveFlag, useDoctorCardV2Flag } from '@/modules/search/components/productCard/doctorCardV2/config';
import { cardKind, DoctorCardV2Action, DoctorCardV2Center, mayBeExternal } from '@/modules/search/components/productCard/doctorCardV2/gate';
import { getBookmarksList } from '@/common/apis/services/bookmarks/getBookmarksList';
import { useOnlineVisitPriceWithVat } from '@/common/utils/onlineVisitPriceWithVat';
import { corporateCardPrice } from '@/modules/corporate/livePrices';
import { useCorporateMember } from '@/modules/corporate/rollout';
import { useHydrated } from '@/common/hooks/useHydrated';
import { BookmarkDoctorInfo } from '@/modules/patient/views/bookmarksList';
import { onlineVisitPriceLabel } from '@/modules/search/components/productCard/onlineVisitPrice';
import { useQueries, useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { ChevronIcon } from '@/common/components/icons/chevron';
import UsersIcon from '@/common/components/icons/users';
import { cloneElement, isValidElement, ReactElement, ReactNode, useEffect, useMemo, useRef, useState } from 'react';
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
  BOOKMARKS_TITLE,
  PATIENTS_PICK_TITLE,
  PICK_POOL,
  patientsPickSpecialties,
  consultSpecialties,
  presenceSpecialties,
  RANDOM_SKIP,
  RANDOM_SKIP_ONLINE,
  randomSpecialtyTitle,
  SHELF_SIZE,
  shelfTitle,
  TRUST_ACTIVE,
  TRUST_ONLINE,
  YOUR_DOCTORS_TITLE,
} from './landingContent';
import {
  cardActions,
  cardAddress,
  cardKey,
  cardUrl,
  fallbackFilter,
  firstAddress,
  fullName,
  isPersonal,
  LandingCard,
  MIN_RECOMMENDED,
  pickCards,
  pickRandom,
  qualifies,
  rankCenters,
  samePath,
  shownBadges,
} from './landingPick';
import { BLEED, BoxItem, CHIP, ItemsBox, LandingBox, Scroller, SheetRow, SheetSearch, faKey } from './landingTiles';
import HospitalIcon from '@/common/components/icons/hospital';
import LocationIcon from '@/common/components/icons/location';
import ElementIcon from '@/common/components/icons/element';
import { BookmarkIcon } from '@/common/components/icons/bookmark';
import { blendCards, randomRowTitle, ROW_SORTS, RowSort, sortCards, todayRow, todayRowTitle } from './landingMeasures';
import { getSpecialtyIcon } from '@/modules/search/functions/specialtyIcon';
import { Impression, LandingCtx, track } from './landingTrack';
import { isForwardedProfileClick } from '@/modules/search/components/productCard/profileClickThrough';
import { LANDING_REF, landingUrl } from './landingVariant';
import { useLandingOwnArm, useLandingOwnDesign } from './landingDesign';
import { AREA_PILL } from './landingTiles';
import { useCardView } from '@/modules/search/components/productCard/doctorCardV2/cardExperimentClient';

export interface RowsProps {
  citySlug: string;
  cityName: string;
  isConsult: boolean;
  /** The landing's own specialty cards (`group_expertise`, largest first by the API). */
  categories: { title?: string; url?: string; count?: number }[];
  /** Arm and landing of every event (landingTrack). */
  ctx: LandingCtx;
  /**
   * All Iran (`citySlug` = 'ir', no city name). Without turn_type every doctor row is an online one: an in-person
   * row of all Iran, a hospital or a neighbourhood is of no use to someone who has not said where they are.
   */
  national?: boolean;
  /** Our preview link only: drawn right after the first doctor row (the services box moves there; review 2026-11-11). */
  afterFirst?: ReactNode;
  /** Our link: right above the first doctor row («تخصص‌های پرتقاضا», owner 2026-11-15). */
  beforeFirst?: ReactNode;
  /** Our link: a block drawn right after the hospitals. */
  afterHospitals?: ReactNode;
}

export { CHIP, LandingBox };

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
    // a tap on the card's plain part was counted already; the name-link click it forwards is not a second tap
    if (isForwardedProfileClick()) return;
    const own = String(card.url ?? '');
    const anchor = (event.target as Element | null)?.closest?.('a');
    const href = anchor?.getAttribute('href') ?? own;
    onClick(block, samePath(href, own) ? 'doctor' : 'action', String(card.id ?? ''), position, href, extra);
  };

/** A card a visitor can book on paziresh24 itself: an online visit, or an in-person turn that is not another site's. */
const bookableHere = (card: LandingCard) => {
  const actions = card.actions as DoctorCardV2Action[] | undefined;
  const kind = cardKind(actions, card.centers as DoctorCardV2Center[] | undefined);
  if (kind === 'both' || kind === 'online_only') return true;
  return (kind === 'clinic' || kind === 'hospital') && !mayBeExternal(actions);
};

/**
 * Mohammad's mobile redesign of this page (2026-11-11): only in a browser that opened our own link
 * (`?doctor_card_live=`, read after mount like the card itself); everyone else keeps the page exactly as it is.
 */
export const useLandingMobilePreview = () => useLandingOwnDesign();

/** Own cache root: the profile page seeds itself from every `Search` entry, and these lists are not a search. */
const LANDING_QUERY_KEY = 'dr56-landing';
const STALE = 10 * 60 * 1000;
/** Hospitals a phone shows before «نمایش … مرکز دیگر» (mobile review 2026-11-11: eight rows stopped the scroll). */
const HOSPITALS_MOBILE = 4;
const toFa = (n: number) => String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[+d]);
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
 * A doctor row is a band of cards on the page's own background, not a white box like the chip boxes (owner,
 * 2026-10-29: «مثل اسنپ دکتر … که کاربر گیج نشه»), so a row of doctors never reads as one more list of buttons.
 */
const DOCTOR_BAND = '!bg-transparent !shadow-none !px-0 !py-1';

/** A doctor row while it loads: the box, its title bar and grey cards of the real card's size. */
const CardsSkeleton = () => (
  <div className="flex overflow-hidden space-s-3" aria-hidden>
    {[0, 1, 2, 3].map(i => (
      <Skeleton key={i} w="85%" h="19.25rem" rounded="lg" className="shrink-0 md:!w-[20rem]" />
    ))}
  </div>
);
const RowSkeleton = () => (
  <Card className={`space-y-3 min-w-0 ${DOCTOR_BAND}`} data-testid="landing-row-pending" aria-busy>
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

/** Our design: the neighbourhood line at the top while its sources load (same height, nothing moves when it arrives). */
const AreasBarSkeleton = () => (
  <div className="flex items-center gap-2.5 h-11 -me-2 md:me-0" data-testid="landing-box-pending" aria-busy>
    <Text as="h2" fontSize="sm" fontWeight="bold" className="shrink-0">
      {AREAS_LINE_LABEL}
    </Text>
    <span aria-hidden className="w-px h-5 shrink-0 bg-slate-200" />
    {[0, 1, 2, 3].map(i => (
      <Skeleton key={i} w="3.5rem" h="0.875rem" rounded="full" className="shrink-0" />
    ))}
  </div>
);

/**
 * Mohammad 2026-11-11: «میخوام دیزاین جدید کارت ها در طرح دوم رو روی این کارد ها پیاده کنی». The rows' doctor cards are
 * drawn as design 2 of the new search card. It needs the card's slug and its raw buttons (the online-visit button
 * pointing at the factor page, exactly as the search list does); a card without them keeps today's card.
 * Only in a browser that opened one of our preview links (`?doctor_card_live=` or `?doctor_card_v2=`, read after mount from
 * this browser's storage); every other visitor gets exactly today's row (Mohammad: «برای کسی نشه … فقط خودمون با اون باز کردن لینکه»).
 */
export const LANDING_CARD_DESIGN = 'stack' as const;
export const hasV2Data = (card: LandingCard) =>
  typeof card.slug === 'string' && !!card.slug && Array.isArray(card.actions) && card.actions.length > 0;
export const v2Actions = (card: LandingCard) =>
  (card.actions as Array<{ title?: string; url?: string }>).map(a => {
    if (a?.title !== 'ویزیت آنلاین' || a !== (card.actions as unknown[])[0]) return a;
    const serviceId = String(a.url ?? '').match(/serviceId=([^&]+)/)?.[1];
    return serviceId ? { ...a, url: `https://www.paziresh24.com/factor/v2/${card.slug}/${serviceId}/` } : a;
  });

/**
 * The search page's own ProductCard with the search results' buttons (online first, `cardActions`) and online-visit
 * price line, without the badges the row's title already says (`noBadges`: none at all). Every card of a row is as
 * tall as the tallest.
 */
/** our design, «درمانگران آنلاین»: the card's online-visit button alone (never an in-person one that happened to come first) */
const onlineAction = <T extends { title?: string }>(actions: T[]) => {
  const online = actions.filter(a => String(a?.title ?? '').includes('آنلاین'));
  return online.length ? online.slice(0, 1) : actions.slice(0, 1);
};

/** our link: the line under the title of a row's last card (owner 2026-11-15: psychologists' line is his) */
const END_ALL_SUBTITLES: Record<string, string> = {
  recommended_psychologist: 'متخصصان سلامت روان را متناسب با نیازتان پیدا کنید',
  online_psychologist: 'متخصصان سلامت روان را متناسب با نیازتان پیدا کنید',
  recommended_gp: 'پزشک عمومی مناسب خود را برای ویزیت آنلاین یا حضوری پیدا کنید',
  online_gp: 'پزشک عمومی مناسب خود را برای ویزیت آنلاین پیدا کنید',
  online_top: 'پزشک مناسب خود را برای ویزیت آنلاین پیدا کنید',
  patients_pick: 'همه پزشکانی را که بیماران انتخاب کرده‌اند یکجا ببینید',
  random_specialty: 'همه متخصصان این رشته را در شهر خود ببینید و انتخاب کنید',
};
const endAllSubtitle = (id: string) => END_ALL_SUBTITLES[id] ?? 'همه پزشکان این فهرست را ببینید و مناسب‌ترین را انتخاب کنید';

/** our link: the neighbourhoods box title (owner 2026-11-15: «پزشک در محله شما» → «محله شما») */
const AREAS_TITLE_PREVIEW = 'محله شما';
/** our design, the line under the banner (owner 2026-11-17, second round: «محله») */
const AREAS_LINE_LABEL = 'محله:';

const DoctorCards = ({
  block,
  cards,
  hideBadges,
  noBadges,
  showAddress,
  hereCity,
  extra,
  ctx,
  endAll,
  onlineOnly = false,
}: {
  /** our design, «درمانگران آنلاین»: only the online-visit button, so the card draws the online box alone */
  onlineOnly?: boolean;
  /** our link: «مشاهده همه» as the carousel's last card instead of the header link (owner 2026-11-14) */
  endAll?: { id: string; href: string; title: string; total?: number; onAll: () => void };
  block: string;
  cards: LandingCard[];
  hideBadges?: string[];
  noBadges?: boolean;
  /** The visitor's own doctors may be in another city: say where, city and all (owner, 2026-10-29). */
  showAddress?: boolean;
  /** In-person rows of a city: the first line of the address, without the city (owner, 2026-10-30). */
  hereCity?: string;
  extra?: Record<string, unknown>;
  ctx: LandingCtx;
}) => {
  const onClick = clicker(ctx);
  const preview = useLandingMobilePreview();
  const liveLink = useDoctorCardLiveFlag();
  const v2Link = useDoctorCardV2Flag();
  // Mohammad's arm (`v0m`) draws the same card as our link (design 2, `cardDesign` below), without any browser flag — except
  // for a visitor of the doctor-card experiment, whose landing rows keep today's card as in `v0` (ProductCard: «never the
  // DR-56 landing rows»), so that experiment's arms are not mixed by this one.
  const ownArm = useLandingOwnArm();
  const { arm: cardArm } = useCardView();
  const ownCard = ownArm && !cardArm;
  const v2On = (card: LandingCard) => !!(liveLink ?? v2Link ?? (ownCard || null)) && hasV2Data(card);
  const withVat = useOnlineVisitPriceWithVat('search');
  const corporateMember = useCorporateMember();
  // the price fallback after mount only, as on the server (onlineVisitPrice.tsx `clientReady`)
  const priceClientReady = useHydrated();
  const priceOf = (card: LandingCard) => {
    try {
      return corporateCardPrice(onlineVisitPriceLabel(card as never, withVat, priceClientReady), card as never, withVat, corporateMember);
    } catch {
      return undefined;
    }
  };
  return (
    <Scroller count={cards.length + (endAll ? 1 : 0)}>
      {cards.map((card, i) => (
        <div
          key={String(card.id ?? i)}
          // The card is a column with its buttons pushed to the bottom: every card of a row has them on one line
          // whatever it shows above (owner, 2026-10-30).
          className={`${onlineOnly ? 'self-start [&>*]:!h-auto ' : ''}${
            v2On(card)
              ? // the row's frame stays (a card the new design does not cover falls back to today's card inside it); the new
                // card drops its own border and its search-list margins (-mx/-my), and keeps its own layout
                'flex w-[85%] shrink-0 snap-start overflow-hidden border rounded-lg border-slate-200 md:w-[20rem] [&>*]:w-full [&>*]:h-full [&>*:not([data-doctor-card-v2])]:flex [&>*:not([data-doctor-card-v2])]:flex-col [&_[class*=actionButtonsContainer]]:mt-auto [&>[data-doctor-card-v2]]:!m-0 [&>[data-doctor-card-v2]]:!w-full [&>[data-doctor-card-v2]]:!border-0'
              : 'flex w-[85%] shrink-0 snap-start overflow-hidden border rounded-lg border-slate-200 md:w-[20rem] [&>*]:w-full [&>*]:h-full [&>*]:flex [&>*]:flex-col [&_[class*=actionButtonsContainer]]:mt-auto'
          }`}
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
            price={priceOf(card)}
            badges={noBadges ? [] : shownBadges(card.badges, hideBadges)}
            actionButtons={
              onlineOnly
                ? onlineAction(v2On(card) ? v2Actions(card) : cardActions(card.actions, ctx.cta === 'outline'))
                : v2On(card)
                ? v2Actions(card)
                : cardActions(card.actions, ctx.cta === 'outline')
            }
            address={
              (showAddress ? cardAddress(card.display_address) : hereCity ? cardAddress(card.display_address, hereCity) : '') || undefined
            }
            url={cardUrl(card)}
            {...(v2On(card)
              ? ({
                  // design 2 of the new search card (doctorCardV2 `stack`), drawn from the same data the search list gives it
                  cardDesign: LANDING_CARD_DESIGN,
                  slug: card.slug,
                  centers: card.centers,
                  // «اولین نوبت: …» in the online box, as on the search list (Mohammad 2026-11-19)
                  consultFreeturn: card.consult_freeturn as number | string | undefined,
                  // the search list's own id (`_id`, e.g. doctor_<uuid>_1): risman looks the doctor up by it
                  searchCardId: card._id ?? card.id,
                  // semantic-search: this doctor is in the free-visit-fee rollout ⇒ the card asks Luthuli for the price
                  feeLiberationStatus: card.fee_liberation_status,
                  keywordTags: { user_priority_1: (card.keyword_tags_user_priority_1 as string[] | undefined) ?? [] },
                  avatarVerifiedTick: !card.is_bulk && card.is_bulk !== undefined,
                  ...(onlineOnly ? { onlineBoxOnly: true } : {}),
                } as object)
              : {})}
          />
        </div>
      ))}
      {endAll && (
        // our link: the row ends on a card that leads on to the whole list (owner 2026-11-14), as tall as the doctor cards
        <a
          href={endAll.href}
          onClick={endAll.onAll}
          data-testid="landing-row-end-all"
          className={
            onlineOnly
              ? // the «online» row's cards are short (one box): a compact end card, so it never makes the row taller than them
                'relative flex flex-col items-center justify-center overflow-hidden text-center border shrink-0 snap-start w-[70%] md:w-[16rem] rounded-lg border-[#DBE6FF] bg-gradient-to-b from-[#F3F7FF] via-white to-white px-5 py-3 [&>span:nth-of-type(5)]:hidden [&>span:last-child]:!mt-3'
              : 'relative flex flex-col items-center justify-center overflow-hidden text-center border shrink-0 snap-start w-[70%] md:w-[16rem] rounded-lg border-[#DBE6FF] bg-gradient-to-b from-[#F3F7FF] via-white to-white px-5 py-6'
          }
        >
          {/* two soft blue circles behind the photos: the card reads as the row's end, not one more doctor */}
          <span aria-hidden className="absolute rounded-full -top-16 -end-12 w-44 h-44 bg-primary/[0.07]" />
          <span aria-hidden className="absolute rounded-full -top-8 -start-16 w-36 h-36 bg-primary/[0.05]" />
          <span className="relative flex flex-row-reverse">
            {cards
              .filter(card => card.image)
              .slice(-3)
              .map((card, i) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={i}
                  src={String(card.image)}
                  alt=""
                  className={`object-cover border-[3px] border-white rounded-full shadow-md -ms-4 ${i === 1 ? 'w-16 h-16 z-10' : 'w-14 h-14 mt-1'}`}
                />
              ))}
          </span>
          <span className="relative mt-4 text-base font-bold leading-7 text-slate-900 line-clamp-2">{endAll.title}</span>
          <span className="relative mt-1.5 text-xs leading-5 text-slate-500">{endAllSubtitle(endAll.id)}</span>
          <span className="relative flex items-center justify-center w-full gap-2 py-3 mt-6 text-sm font-bold text-white rounded-full shadow-md bg-primary shadow-primary/30">
            مشاهده همه
            <span className="block w-2 h-2 border-b-2 border-l-2 border-white rotate-45" />
          </span>
        </a>
      )}
    </Scroller>
  );
};

const DoctorRow = ({
  id,
  title,
  cards,
  total,
  allHref,
  position,
  hideBadges,
  noBadges,
  showAddress,
  hereCity,
  extra,
  ctx,
  sortable = false,
  blend = false,
  onlineOnly = false,
}: {
  id: string;
  title: string;
  cards: LandingCard[];
  /** the search's count for the row's query, on the row's last card when larger than the row */
  total?: number;
  allHref?: string;
  position: number;
  hideBadges?: string[];
  noBadges?: boolean;
  showAddress?: boolean;
  hereCity?: string;
  extra?: Record<string, unknown>;
  ctx: LandingCtx;
  /** our link, the first row only: three sort chips over the same cards */
  sortable?: boolean;
  /** our design, the first row only: the soonest online visit blended with quality, no chips (`blendCards`) */
  blend?: boolean;
  /** our design, «درمانگران آنلاین»: the cards show the online-visit box only */
  onlineOnly?: boolean;
}) => {
  const onClick = clicker(ctx);
  // the online visit first by default (owner 2026-11-12, our link: the page leads to the online visit, not the office)
  const [sort, setSort] = useState<RowSort | null>(sortable ? 'online' : null);
  const blended = useMemo(() => (blend ? blendCards(cards) : cards), [blend, cards]);
  const shown = blend ? blended : sortable && sort ? sortCards(cards, sort) : cards;
  const rowPreview = useLandingMobilePreview();
  return (
    <Impression ctx={ctx} blockId={id} position={position} extra={extra}>
      <section className="flex flex-col min-w-0" data-testid={`landing-row-${id}`}>
        <LandingBox
          title={title}
          allHref={rowPreview ? undefined : allHref}
          // a row without a page of its own has no «مشاهده همه» (a button that goes nowhere)
          onAll={allHref && !rowPreview ? () => onClick(id, 'all', 'all', 0, allHref, extra) : undefined}
          className={DOCTOR_BAND}
        >
          {sortable && (
            <div className="flex pb-1 overflow-x-auto no-scroll space-s-2" data-testid="landing-row-sort">
              {/* «زودترین ویزیت آنلاین» chosen first (our link); «پیشنهادی» = the search's own order */}
              {[ROW_SORTS[ROW_SORTS.length - 1], { id: null, label: 'پیشنهادی' } as { id: RowSort | null; label: string }, ...ROW_SORTS.slice(0, -1)].map(option => (
                <button
                  key={option.id ?? 'default'}
                  type="button"
                  aria-pressed={sort === option.id}
                  onClick={() => {
                    if (sort === option.id) return;
                    setSort(option.id);
                    track('landing_item_click', { ...ctx, block_id: id, item_type: 'sort', item_id: option.id ?? 'default' });
                  }}
                  className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold ${
                    sort === option.id ? 'bg-primary/10 text-primary border-primary/30' : 'bg-white text-slate-700 border-slate-200'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          )}
          <DoctorCards
            block={id}
            cards={shown}
            hideBadges={hideBadges}
            noBadges={noBadges}
            showAddress={showAddress}
            hereCity={hereCity}
            extra={extra}
            ctx={ctx}
            onlineOnly={onlineOnly}
            endAll={rowPreview && allHref ? { id, href: allHref, title, total, onAll: () => onClick(id, 'all', 'all', 0, allHref, extra) } : undefined}
          />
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
export const LandingRows = ({ citySlug, cityName, isConsult, categories, ctx, national = false, afterFirst, beforeFirst, afterHospitals }: RowsProps) => {
  const preview = useLandingMobilePreview();
  const consult: Record<string, string> = isConsult ? { turn_type: 'consult' } : {};
  // general = all Iran without turn_type: the online rows (they need no city), nothing that needs one
  const general = national && !isConsult;
  const online = isConsult || general;
  const onlineParams: Record<string, string> = online ? { turn_type: 'consult' } : {};
  // All Iran: the root is /s/ (the server redirects /s/ir/ there); a specialty page stays /s/ir/exp-<slug>/.
  const base = national ? '/s/' : `/s/${citySlug}/`;
  const pageBase = `/s/${citySlug}/`;
  const shelves = online ? consultShelves : presenceShelves;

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
  // «منتخب بیماران»: one small request per specialty, only once the row is about to be seen (see PICK_POOL).
  const pickSpecialties = useMemo(() => patientsPickSpecialties(online), [online]);
  const [pickNear, pickNearRef] = useNearViewport();
  const [pickDraw] = useState(() => drawPick(pickSpecialties.length, `${citySlug}:${online}`));
  const pickRows = useQueries({
    queries: pickSpecialties.map(sp => ({
      queryKey: [LANDING_QUERY_KEY, citySlug, { ...onlineParams, text: sp.text, limit: String(PICK_POOL) }],
      queryFn: () => search({ route: citySlug, query: { ...onlineParams, text: sp.text, limit: String(PICK_POOL), ref: LANDING_REF } }),
      // our design shows «online now» there instead (tenth round): no «منتخب بیماران» requests
      enabled: pickNear && !preview,
      staleTime: STALE,
      refetchOnMount: false,
      refetchOnWindowFocus: false,
    })),
  });

  // Our design (owner 2026-11-19, tenth round): instead of «منتخب بیماران», doctors free for an online visit right now —
  // any specialty, free within 30 minutes, 50+ ratings and 95%+ satisfaction, in the blended order of the first row.
  // One request (the city's online list), asked only when the row is about to be seen.
  // the visitor's bookmarks (the box lower on the page asks for them; this only reads that cache)
  const bookmarkList = useQuery([LANDING_QUERY_KEY, 'bookmarks', userId], () => getBookmarksList(), { enabled: false });
  // Our design (Mohammad 2026-11-22): «نوبت امروز» in place of «درمانگران آنلاین» — the list of the «نوبت امروز» quick action
  // (earliest free turn), online and in-person alternating (`todayRow`). One request, only when the row is about to be seen.
  const todayQuery = useLandingSearch(citySlug, { ...TODAY_PARAMS, limit: String(TODAY_POOL) }, preview && pickNear);
  // A specialty drawn once per visit and kept for the tab: Back from one of its doctors finds the same row
  // (the rows remount on the way back). Asked only when the row is about to be seen (it is near the bottom).
  const [randomSpecialty] = useState(() =>
    drawSpecialty(
      (online ? consultSpecialties : presenceSpecialties).filter(
        sp => !RANDOM_SKIP.includes(sp.text) && !(online && RANDOM_SKIP_ONLINE.includes(sp.label)),
      ),
      `${citySlug}:${online}`,
    ),
  );
  const [randomNear, randomNearRef] = useNearViewport();
  const randomQuery = useLandingSearch(
    citySlug,
    { ...onlineParams, text: String(randomSpecialty?.text ?? ''), limit: String(ROW_LIMIT) },
    !!randomSpecialty && randomNear,
  );

  const picked = useMemo(() => {
    const seen = new Set<string>();
    const result = (q: { data?: any }) => (q.data?.search?.result ?? []) as LandingCard[];
    const your = pickCards([...result(yours), ...result(yoursElsewhere)].filter(isPersonal), { size: SHELF_SIZE, seen });
    const shelfRows = shelves.map((shelf: DoctorShelf, i) => {
      // Counted after the doctors already shown are taken out: what the row can still show decides its name.
      const all = result(rows[i] ?? {}).filter(card => !seen.has(cardKey(card)));
      const strict = all.filter(card => qualifies(card, shelf.only));
      const usesFallback = !!shelf.fallbackTitle && strict.length < MIN_RECOMMENDED;
      // Small cities: too few «منتخب» for a row with that name, so the plain row of the specialty instead.
      const pool = usesFallback ? all.filter(card => qualifies(card, fallbackFilter(shelf.only))) : strict;
      return {
        shelf,
        // the search's own count for the row's query: the number on the row's last card (our link)
        total: Number(rows[i]?.data?.search?.total) || 0,
        // a row that fell back to the plain title keeps the «منتخب» badge of the few that have it
        hideBadges: usesFallback ? [] : shelf.hideBadges,
        title: shelfTitle(usesFallback ? String(shelf.fallbackTitle) : shelf.title, cityName, online),
        cards: pickCards(pool, { size: SHELF_SIZE, seen, diverse: shelf.diverse }),
      };
    });
    // one doctor of each specialty, drawn from its first three (not already shown above)
    const pick = pickSpecialties.flatMap((sp, i) => {
      const top = pickCards(result(pickRows[i] ?? {}), { size: PICK_POOL, seen: new Set(seen) });
      const card = top[pickDraw[i] % Math.max(top.length, 1)];
      if (!card) return [];
      seen.add(cardKey(card));
      return [card];
    });
    // Our link only (live 2026-11-12, «گفتاردرمانی کودکان»: four of five cards were «آدرس و اطلاعات بیشتر» or another site):
    // the day's specialty row shows only doctors who can be booked here, online or in person.
    const random = pickCards(preview ? result(randomQuery).filter(bookableHere) : result(randomQuery), { size: SHELF_SIZE, seen });
    // every doctor shown anywhere else on the page, collected first: the «online» row never repeats one (eleventh round)
    const elsewhere = new Set<string>([
      ...your.map(cardKey),
      ...shelfRows.flatMap(row => row.cards.map(cardKey)),
      ...pick.map(cardKey),
      ...random.map(cardKey),
      ...((bookmarkList.data?.data?.result ?? []) as LandingCard[]).map(b => cardKey({ url: (b as { doctor_url?: string }).doctor_url } as LandingCard)),
    ]);
    const today = preview ? todayRow(result(todayQuery), elsewhere, SHELF_SIZE, bookableHere) : [];
    return { your, shelfRows, pick, random, today };
  }, [
    yours.dataUpdatedAt,
    yoursElsewhere.dataUpdatedAt,
    isLogin,
    rows.map(r => r.dataUpdatedAt).join('|'),
    pickRows.map(r => r.dataUpdatedAt).join('|'),
    randomQuery.dataUpdatedAt,
    todayQuery.dataUpdatedAt,
    bookmarkList.dataUpdatedAt,
    shelves,
    cityName,
    preview,
  ]); // eslint-disable-line react-hooks/exhaustive-deps

  const pos = (blockId: string) => blockPosition(isConsult, blockId, national);
  // The first row sits in room the pre-paint script already kept (landingSlot `FIRST_ROW`), so it is drawn only once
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
  const rowFor = ({ shelf, title, cards, hideBadges, total }: typeof picked.shelfRows[number]) =>
    cards.length ? (
      <DoctorRow
        key={shelf.id}
        id={shelf.id}
        title={title}
        cards={cards}
        allHref={landingUrl(base + shelf.path, shelf.params, shelf.id, 0)}
        position={pos(shelf.id)}
        hideBadges={hideBadges}
        hereCity={online ? undefined : cityName}
        total={total}
        ctx={ctx}
      />
    ) : null;
  // our link (owner 2026-11-15): no «پزشکان شما» — there is no data yet to make it personal
  const yourCards = preview ? [] : picked.your;
  const candidates = [
    ...(yourCards.length
      ? [
          <DoctorRow
            key="your_doctors"
            id="your_doctors"
            title={YOUR_DOCTORS_TITLE}
            cards={yourCards}
            position={pos('your_doctors')}
            showAddress
            ctx={ctx}
          />,
        ]
      : []),
    ...picked.shelfRows.map((row, i) => (rows[i]?.isFetched ? rowFor(row) : 'pending')),
  ];
  const firstIndex = candidates.findIndex(c => c && c !== 'pending');

  // Below the first row, in page order: «تخصص‌های پرتقاضا», the other doctor rows, then the chip and list boxes.
  const later = firstReady
    ? candidates.map((row, i) => {
        if (i === firstIndex) return null;
        // A later row keeps its room while it loads, so a row arriving late moves nothing on screen; an
        // empty one collapses (below the fold by then).
        if (row === 'pending') return <RowSkeleton key={`pending-${i}`} />;
        return row;
      })
    : // Before the first row is chosen: the room of the other specialty rows (what landingSlot reserves).
      picked.shelfRows.slice(1).map(({ shelf }) => <RowSkeleton key={shelf.id} />);

  return (
    // Wide gaps between the rows (owner, 2026-10-30: with 1.25rem a row's «مشاهده همه» read as the next row's; white
    // space rather than rules, which would crowd the page).
    // our link: 24px, the same rhythm as the boxes above (36px read as an empty grey band under a white box; mobile
    // review 2026-11-11)
    <div className={`flex flex-col w-full ${preview ? 'space-y-6' : 'space-y-9'}`} data-testid="landing-rows">
      {/* Our link: neighbourhoods first, above the doctors (review 2026-11-11, second pass: between two doctor rows it read
          as an island; a visitor looks for «where» before «who»). */}
      {/* our design: the neighbourhoods are at the top of the page now, under the search box (landingV0, owner 2026-11-17) */}
      {preview && beforeFirst}
      {/* The room is kept until the first row is chosen, and dropped if no row has a doctor (no blank under the
          symptoms). */}
      <div
        // the room is held only while the row is chosen: once it is drawn the row is as tall as its cards (a shorter
        // card, e.g. design 2 of the new card at 322px, left a grey band of ~86px under it; mobile review 2026-11-11)
        className={`flex flex-col space-y-9 ${!firstReady || (!preview && firstIndex >= 0) ? 'min-h-[23.25rem]' : ''}`}
        data-testid="landing-rows-first"
      >
        {firstReady ? (
          firstIndex >= 0 &&
          (preview && isValidElement(candidates[firstIndex])
            ? // our design (owner 2026-11-17): no sort chips; the soonest online visit blended with quality (landingMeasures)
              cloneElement(candidates[firstIndex] as ReactElement, { blend: true })
            : candidates[firstIndex])
        ) : (
          <RowSkeleton />
        )}
      </div>
      {preview && afterFirst}
      {later}
      {/* «منتخب بیماران»: one doctor per most wanted specialty (owner, 2026-11-06); room kept while it loads. */}
      {preview ? (
        <div ref={pickNearRef} data-testid="landing-pick-slot" className={picked.today.length || !pickNear ? '' : '!mt-0'}>
          {picked.today.length > 0 ? (
            <DoctorRow
              id="today_turns"
              title={todayRowTitle(picked.today)}
              cards={picked.today}
              allHref={landingUrl(base, TODAY_PARAMS, 'today_turns', 0)}
              position={pos('patients_pick')}
              hereCity={online ? undefined : cityName}
              ctx={ctx}
            />
          ) : (
            pickNear && todayQuery.isLoading && todayQuery.fetchStatus !== 'idle' && <RowSkeleton />
          )}
        </div>
      ) : (
      <div ref={pickNearRef} data-testid="landing-pick-slot" className={picked.pick.length || !pickNear ? '' : '!mt-0'}>
        {picked.pick.length > 0 ? (
          <DoctorRow
            id="patients_pick"
            title={PATIENTS_PICK_TITLE}
            cards={picked.pick}
            position={pos('patients_pick')}
            noBadges
            hereCity={online ? undefined : cityName}
            ctx={ctx}
          />
        ) : (
          pickNear && pickRows.some(q => q.isLoading && q.fetchStatus !== 'idle') && <RowSkeleton />
        )}
      </div>
      )}
      {!online && !national && <Hospitals citySlug={citySlug} position={pos('hospitals')} ctx={ctx} preview={preview} />}
      {preview && afterHospitals}
      {!preview && !online && !national && <Areas categories={categories} cityName={cityName} position={pos('areas')} ctx={ctx} />}
      {randomSpecialty && (
        // no gap of its own while it is empty (the next box keeps the usual one)
        <div
          ref={randomNearRef}
          data-testid="landing-random-slot"
          className={picked.random.length || (randomQuery.isLoading && randomQuery.fetchStatus !== 'idle') ? '' : '!mt-0'}
        >
          {picked.random.length > 0 ? (
            <DoctorRow
              id="random_specialty"
              title={
                // our design (owner 2026-11-19): no «پیشنهاد امروز: » before the specialty
                preview
                  ? randomRowTitle(randomSpecialty.label, cityName, online)
                  : randomSpecialtyTitle(randomSpecialty.label, cityName, online)
              }
              cards={picked.random}
              allHref={
                randomSpecialty.slug
                  ? landingUrl(`${pageBase}exp-${randomSpecialty.slug}/`, onlineParams, 'random_specialty', 0)
                  : landingUrl(base, { text: randomSpecialty.text, ...onlineParams }, 'random_specialty', 0)
              }
              position={pos('random_specialty')}
              hereCity={online ? undefined : cityName}
              extra={{ specialty: randomSpecialty.text }}
              ctx={ctx}
            />
          ) : (
            randomQuery.isLoading && randomQuery.fetchStatus !== 'idle' && <RowSkeleton />
          )}
        </div>
      )}
      <Bookmarks position={pos('bookmarks')} ctx={ctx} />
      {!general && (
        <Categories
          categories={categories}
          cityName={cityName}
          isConsult={isConsult}
          position={pos('categories')}
          ctx={ctx}
          preview={preview}
        />
      )}
    </div>
  );
};

/** The random row's specialty for this landing in this tab (sessionStorage), drawn once. */
const drawPick = (count: number, key: string): number[] => {
  const storeKey = `dr56_pick:${key}`;
  try {
    const kept = JSON.parse(window.sessionStorage.getItem(storeKey) ?? 'null');
    if (Array.isArray(kept) && kept.length === count) return kept;
  } catch {
    // no storage: a draw per mount
  }
  const drawn = Array.from({ length: count }, () => Math.floor(Math.random() * PICK_POOL));
  try {
    window.sessionStorage.setItem(storeKey, JSON.stringify(drawn));
  } catch {
    // ignore
  }
  return drawn;
};

const drawSpecialty = <T extends { text: string }>(list: T[], key: string): T | undefined => {
  const storeKey = `dr56_random:${key}`;
  try {
    const kept = window.sessionStorage.getItem(storeKey);
    const hit = list.find(sp => sp.text === kept);
    if (hit) return hit;
  } catch {
    // no storage: a draw per mount
  }
  const drawn = pickRandom(list);
  try {
    if (drawn) window.sessionStorage.setItem(storeKey, drawn.text);
  } catch {
    // ignore
  }
  return drawn;
};

/** the «نوبت امروز» quick action's own list (landingContent, presenceQuickActions) */
const TODAY_PARAMS = { sortBy: 'clinic_first_freeturn' };
const TODAY_POOL = 40;
const BOOKMARKS_SHOWN = 6;
/**
 * our design (owner 2026-11-17): four; a list of four or five is shown whole, a longer one shows four and «مشاهده همه» (text: owner 2026-11-22)
 * (so the button never hides a single doctor)
 */
const BOOKMARKS_PREVIEW = 4;
const BOOKMARKS_WHOLE = 5;
export const bookmarksShown = (total: number, opened: boolean) => (opened || total <= BOOKMARKS_WHOLE ? total : BOOKMARKS_PREVIEW);
const BOOKMARKS_ALL = '/patient/bookmarks/';

/**
 * The doctors the visitor bookmarked (owner, 2026-10-29), low on the page and only when there are some: the same
 * list and rows as «پزشکان ذخیره‌شده» of the patient panel. Asked only when signed in, cached per user.
 */
const BOOKMARKS_DEMO: { id?: string; doctor_url?: string; [key: string]: unknown }[] = [
  ['۱', 'روناک', 'جلالی', 'پزشک عمومی', '15872522'],
  ['۲', 'مهدیه', 'دولت آبادی فراهانی', 'کارشناس ارشد روانشناسی عمومی', '144790'],
  ['۳', 'سید مصطفی', 'سیدی شمیرانی', 'پزشک عمومی', '4611573'],
  ['۴', 'محمدمهدی', 'ظهوری', 'پزشک عمومی', '4454923'],
].map(([id, name, family, expertise, pic]) => ({
  id,
  name,
  family,
  doctor_url: '/',
  image: `https://pic.paziresh24.com/api/image/${pic}`,
  expertises: [{ alias_title: expertise, expertise: { name: expertise } }],
}));

const Bookmarks = ({ position, ctx }: { position: number; ctx: LandingCtx }) => {
  const onClick = clicker(ctx);
  const preview = useLandingMobilePreview();
  const [bmMore, setBmMore] = useState(false);
  const isLogin = useUserInfoStore(state => state.isLogin);
  const userId = useUserInfoStore(state => String(state.info?.id ?? ''));
  const { data } = useQuery([LANDING_QUERY_KEY, 'bookmarks', userId], () => getBookmarksList(), {
    enabled: isLogin && !!userId,
    // a doctor bookmarked a minute ago is on the list when the visitor comes back
    refetchOnMount: 'always',
    refetchOnWindowFocus: false,
  });
  // development only: `?dr56demo=1` shows the box as if signed in, to see its design
  const demo =
    preview && process.env.NODE_ENV === 'development' && typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('dr56demo');
  const demoCount = demo ? Number(new URLSearchParams(window.location.search).get('dr56demo')) || BOOKMARKS_DEMO.length : 0;
  const items = (
    demo
      ? Array.from({ length: demoCount }, (_, i) => ({ ...BOOKMARKS_DEMO[i % BOOKMARKS_DEMO.length], id: String(i + 1) }))
      : ((data?.data?.result ?? []) as { id?: string; doctor_url?: string; [key: string]: unknown }[])
  )
    .filter(item => item?.doctor_url)
    .slice(0, preview ? 30 : BOOKMARKS_SHOWN);
  if ((!isLogin && !demo) || !items.length) return null;
  // our link (owner 2026-11-15): no «مشاهده همه»; the first three, and the rest open under them like the hospitals
  const shown = preview ? items.slice(0, bookmarksShown(items.length, bmMore)) : items;
  return (
    <Impression ctx={ctx} blockId="bookmarks" position={position}>
      <LandingBox
        title={BOOKMARKS_TITLE}
        titleIcon={preview ? <BookmarkIcon fill className="w-4 h-4 text-primary" /> : undefined}
        allHref={preview ? undefined : BOOKMARKS_ALL}
        onAll={preview ? undefined : () => onClick('bookmarks', 'all', 'all', 0, BOOKMARKS_ALL)}
        testId="landing-row-bookmarks"
      >
        <div className="grid grid-cols-1 md:grid-cols-2 md:gap-x-6">
          {shown.map((item, i) => (
            <Link
              key={String(item.id ?? i)}
              href={String(item.doctor_url)}
              className={
                preview
                  ? // our link (owner 2026-11-15): smaller photos, one line of specialty, a bookmark mark instead of a chevron
                    'flex items-center justify-between gap-3 py-2.5 border-b border-slate-100 last:border-b-0 [&_img]:!w-11 [&_img]:!h-11 [&_img]:!min-w-[2.75rem] [&_[data-testid=doctor-info__expertise]]:!line-clamp-1 [&_[data-testid=doctor-info__expertise]]:!mt-0.5 [&_[data-testid=doctor-info__expertise]]:text-slate-500'
                  : 'flex items-center justify-between py-1 border-b border-slate-100'
              }
              onClick={() => onClick('bookmarks', 'doctor', String(item.id ?? ''), i + 1, String(item.doctor_url))}
            >
              <BookmarkDoctorInfo item={item as never} />
              {!preview && <ChevronIcon dir="left" className="shrink-0 text-slate-400" />}
            </Link>
          ))}
        </div>
        {preview && shown.length < items.length && (
          <button
            type="button"
            className="flex items-center justify-center w-full gap-1 pt-2 text-xs font-medium text-primary"
            aria-expanded={false}
            onClick={() => {
              setBmMore(true);
              track('landing_expand', { ...ctx, block_id: 'bookmarks' });
            }}
            data-testid="landing-bookmarks-more"
          >
            مشاهده همه
            <ChevronIcon dir="bottom" />
          </button>
        )}
      </LandingBox>
    </Impression>
  );
};
const Hospitals = ({
  citySlug,
  position,
  ctx,
  preview = false,
}: {
  citySlug: string;
  position: number;
  ctx: LandingCtx;
  preview?: boolean;
}) => {
  const onClick = clicker(ctx);
  // Mobile: the first four, the rest one tap away (still links on the page); desktop: all of them in two columns.
  const [more, setMore] = useState(false);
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
        // our link (owner 2026-11-15): «مشاهده همه» at the foot, and on a phone only once «نمایش … مرکز دیگر» was opened
        // desktop: the header link as everywhere; phones: none in the header (it is at the foot, after the expand)
        // our design (owner 2026-11-17): never a «مشاهده همه» beside the title; it is at the foot — on a phone only once
        // «نمایش … مرکز دیگر» was opened, so the two buttons are never on screen together; on desktop (all rows shown) always
        allHref={preview ? undefined : allHref}
        onAll={preview ? undefined : () => onClick('hospitals', 'all', 'all', 0, allHref)}
        testId="landing-row-hospitals"
        // round 17 (owner 2026-11-22): on a phone the side air of the symptoms card (FLAT takes every padding off)
        className={preview ? '!px-3 md:!px-0' : ''}
      >
        <div className="grid grid-cols-1 md:grid-cols-2 md:gap-x-6">
          {centers.map((center, i) => (
            <Link
              key={String(center.id ?? i)}
              href={String(center.url ?? '')}
              shallow
              scroll
              className={`${preview && i >= HOSPITALS_MOBILE && !more ? 'hidden md:flex' : 'flex'} ${
                preview
                  ? 'items-center justify-between py-3.5 border-b gap-3 border-slate-200/70'
                  : 'items-center justify-between py-2 border-b gap-3 border-slate-100'
              }`}
              onClick={() => onClick('hospitals', 'center', String(center.id ?? ''), i + 1, String(center.url ?? ''))}
            >
              {preview && (
                // our link: a small building mark, so four two-line rows read as four places, not one block of text
                <span className="flex items-center justify-center w-9 h-9 rounded-lg shrink-0 bg-primary/10 text-primary">
                  <HospitalIcon className="w-5 h-5" />
                </span>
              )}
              <div className={preview ? 'flex flex-col flex-1 min-w-0' : 'flex flex-col min-w-0'}>
                <Text fontWeight="medium" fontSize="sm" className="transition-colors hover:text-primary">
                  {center.title}
                </Text>
                {firstAddress(center.display_address) && (
                  <Text fontSize="xs" className="text-slate-500 line-clamp-1">
                    {firstAddress(center.display_address)}
                  </Text>
                )}
              </div>
              {/* A row is a link (UX review 2026-10-29: plain text rows did not look tappable). */}
              <ChevronIcon dir="left" className="shrink-0 text-slate-400" />
            </Link>
          ))}
        </div>
        {preview && !more && centers.length > HOSPITALS_MOBILE && (
          <button
            type="button"
            className="flex items-center justify-center w-full gap-1 pt-1 text-xs font-medium text-primary md:hidden"
            aria-expanded={false}
            onClick={() => {
              setMore(true);
              track('landing_expand', { ...ctx, block_id: 'hospitals' });
            }}
            data-testid="landing-hospitals-more"
          >
            {`نمایش ${toFa(centers.length - HOSPITALS_MOBILE)} مرکز دیگر`}
            <ChevronIcon dir="bottom" />
          </button>
        )}
        {preview && (
          <Link
            href={allHref}
            shallow
            scroll
            onClick={() => onClick('hospitals', 'all', 'all', 0, allHref)}
            className={`${
              !more && centers.length > HOSPITALS_MOBILE ? 'hidden' : 'flex'
            } md:flex items-center justify-center w-full gap-1 pt-2 text-xs font-medium text-primary`}
            data-testid="landing-hospitals-all"
          >
            مشاهده همه
            <ChevronIcon dir="left" />
          </Link>
        )}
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
export const Areas = ({
  categories,
  cityName,
  position,
  ctx,
  preview = false,
}: {
  categories: RowsProps['categories'];
  cityName: string;
  position: number;
  ctx: LandingCtx;
  preview?: boolean;
}) => {
  const onClick = clicker(ctx);
  const { handleOpen, handleClose, modalProps } = useModal();
  // «مشاهده همه»: every neighbourhood of the sources in a sheet; a tap there opens that neighbourhood's specialties
  const all = useModal();
  const [allOpened, setAllOpened] = useState(false);
  const openLater = useRef<number | undefined>(undefined);
  // On a phone the list's own closing is a history step (useSheetHistory): that one pop is expected and must not
  // cancel the opening it leads to (review 2026-10-30); a later Back does.
  const ownPop = useRef(false);
  useEffect(() => {
    const drop = (event?: Event) => {
      if (event && ownPop.current) {
        ownPop.current = false;
        return;
      }
      window.clearTimeout(openLater.current);
    };
    window.addEventListener('popstate', drop);
    return () => {
      drop();
      window.removeEventListener('popstate', drop);
    };
  }, []);
  const [area, setArea] = useState<{ value: string; title: string } | null>(null);
  const [areaQuery, setAreaQuery] = useState('');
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
    return Array.from(total.values()).sort((a, b) => b.count - a.count);
  }, [
    lists
      .slice(0, AREA_SOURCES)
      .map(q => q.dataUpdatedAt)
      .join('|'),
  ]); // eslint-disable-line react-hooks/exhaustive-deps
  const strip = chips.slice(0, AREA_CHIPS);
  const choose = (a: AreaItem, position: number, fromAll: boolean) => {
    setArea({ value: a.value as string, title: String(a.title ?? '') });
    onClick('areas', 'area', String(a.value), position, '', fromAll ? { via: 'all' } : undefined);
    if (!fromAll) return handleOpen();
    // one sheet at a time: the list closes, then the neighbourhood's own sheet opens; dropped if the visitor goes
    // Back or leaves meanwhile (it would open over another page, review 2026-10-30)
    window.clearTimeout(openLater.current);
    ownPop.current = true;
    all.handleClose();
    const from = window.location.pathname;
    openLater.current = window.setTimeout(() => {
      ownPop.current = false;
      if (window.location.pathname === from) handleOpen();
    }, 350);
  };
  if (!chips.length) {
    if (!specialties.length) return null;
    // Until it is near the screen: a marker the observer watches. Then a skeleton while its sources load, and
    // nothing at all if the city has no neighbourhood pages.
    // The marker is the box's own skeleton, so its room is there before the box: a visitor scrolling fast never
    // sees it pushed in (live 2026-10-29: CLS 0.276 once, on a cold cache). A city without neighbourhood pages
    // loses the room while it is still 600px below the screen.
    // our design: one line at the top of the page, so its room is one line too
    const pending = preview ? <AreasBarSkeleton /> : <ListSkeleton title={AREAS_TITLE} chips />;
    if (!near)
      return (
        <div ref={nearRef} data-testid="landing-areas-pending">
          {pending}
        </div>
      );
    const sourcesLoading = lists.slice(0, AREA_SOURCES).some(q => q.isLoading && q.fetchStatus !== 'idle');
    return sourcesLoading ? pending : null;
  }
  const loading = !!area && lists.some(q => q.isLoading && q.fetchStatus !== 'idle');
  const failed = !!area && lists.every(q => q.isError);
  const here = area
    ? specialties
        .map((sp, i) => ({ sp, item: areasOf(lists[i]?.data).find(a => a.value === area.value) }))
        .filter((x): x is { sp: typeof specialties[number]; item: AreaItem } => !!x.item)
    : [];
  const openAll = () => {
    track('landing_expand', { ...ctx, block_id: 'areas' });
    setAllOpened(true);
    all.handleOpen();
  };
  const areaSheets = (
    <>
      {allOpened && (
        <Modal title={AREAS_TITLE_PREVIEW} {...all.modalProps} fullScreen bodyClassName="!pt-0" name="dr56-areas-all">
          <SheetSearch value={areaQuery} onChange={setAreaQuery} placeholder={`جستجو در ${chips.length.toLocaleString('fa-IR')} محله`} />
          <div className="flex flex-col" data-testid="landing-row-areas-all">
            {chips
              .map((a, i) => ({ a, i }))
              .filter(({ a }) => !faKey(areaQuery) || faKey(a.title ?? '').includes(faKey(areaQuery)))
              .map(({ a, i }) => (
                <SheetRow key={a.value} label={a.title ?? ''} icon={<LocationIcon className="w-4 h-4" />} onClick={() => choose(a, i + 1, true)} />
              ))}
            {chips.every(a => faKey(areaQuery) && !faKey(a.title ?? '').includes(faKey(areaQuery))) && (
              <Text className="py-6 text-sm text-center text-slate-500">محله‌ای با «{areaQuery}» پیدا نشد</Text>
            )}
          </div>
        </Modal>
      )}
      <Modal title={area ? `پزشکان ${area.title}` : ''} {...modalProps} name="dr56-areas">
        <div className="flex flex-col divide-y divide-slate-100" data-testid="landing-areas-list">
          {loading && !here.length && <Text fontSize="sm">در حال بارگذاری…</Text>}
          {failed && <Text fontSize="sm">فهرست تخصص‌ها نیامد؛ دوباره امتحان کنید.</Text>}
          {!loading && !failed && !here.length && <Text fontSize="sm">برای این محله هنوز صفحه تخصصی نداریم.</Text>}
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
    </>
  );
  if (preview)
    // Our design (owner 2026-11-17: «محله شما» right under the search box, minimal and beautiful; no «اطراف من»): one white
    // line — the title, a hairline, then the neighbourhoods as plain words that scroll sideways and «مشاهده همه» at the end.
    return (
      <Impression ctx={ctx} blockId="areas" position={position}>
        <nav
          aria-label={AREAS_TITLE_PREVIEW}
          className="flex items-center gap-2.5 h-11 -me-2 md:me-0"
          data-testid="landing-row-areas"
        >
          <h2 className="flex items-center gap-1 text-sm font-bold shrink-0 text-slate-800">
            <LocationIcon className="w-4 h-4 text-primary" />
            {AREAS_LINE_LABEL}
          </h2>
          <div className="flex-1 min-w-0">
            <Scroller count={strip.length + 1} inner="flex items-center gap-2 overflow-x-auto h-11 no-scroll pe-2">
              {/* «همه»: the city as a whole — the page already is that (no neighbourhood filter), so it is the chosen state */}
              <span
                aria-current="true"
                className="flex items-center h-9 px-3 text-sm font-medium border rounded-lg shrink-0 bg-[#EEF3FF] border-primary/40 text-primary"
                data-testid="landing-area-all"
              >
                همه
              </span>
              {strip.map((a, i) => (
                <button
                  type="button"
                  key={a.value}
                  className={AREA_PILL}
                  aria-haspopup="dialog"
                  onClick={() => choose(a, i + 1, false)}
                  data-testid="landing-area"
                >
                  {a.title}
                </button>
              ))}
              <button
                type="button"
                aria-haspopup="dialog"
                onClick={openAll}
                // desktop (owner 2026-11-23: «چرا مشاهده همه جلو چشمه انقد»): quiet grey text, and gone when the line
                // already holds every neighbourhood; the phone keeps it exactly as it was
                className={`flex items-center h-9 gap-0.5 px-2 text-sm font-medium whitespace-nowrap shrink-0 text-primary md:text-xs md:font-normal md:text-slate-500 ${
                  chips.length > strip.length ? '' : 'md:hidden'
                }`}
                data-testid="landing-areas-see-all"
              >
                {SEE_ALL}
                <ChevronIcon dir="left" className="w-3.5 h-3.5" />
              </button>
            </Scroller>
          </div>
        </nav>
        {areaSheets}
      </Impression>
    );
  return (
    <Impression ctx={ctx} blockId="areas" position={position}>
      <LandingBox
        title={preview ? AREAS_TITLE_PREVIEW : AREAS_TITLE}
        titleIcon={preview ? <LocationIcon className="w-4 h-4 text-primary" /> : undefined}
        // our link: the chips say what to do; the two-line hint only pushed the doctors down (mobile review 2026-11-11)
        subtitle={preview ? undefined : AREAS_SUBTITLE}
        className={preview ? BLEED : undefined}
        testId="landing-row-areas"
        // our link: «مشاهده همه» is the strip's last chip, not a header link (owner 2026-11-15)
        onAll={preview ? undefined : openAll}
      >
        {/* one sideways row, like the specialty box (owner, 2026-10-30) */}
        <Scroller count={strip.length} inner="flex pb-1 overflow-x-auto no-scroll space-s-2">
          {strip.map((a, i) => (
            // a real button: reachable by keyboard, now that the strip scrolls sideways
            <button
              type="button"
              key={a.value}
              className="text-right shrink-0"
              aria-haspopup="dialog"
              onClick={() => choose(a, i + 1, false)}
            >
              <Chips className={`!bg-white !text-slate-700 border border-slate-200 ${CHIP}`}>{a.title}</Chips>
            </button>
          ))}
          {preview && (
            <button type="button" aria-haspopup="dialog" onClick={openAll} className="shrink-0" data-testid="landing-areas-see-all">
              <Chips className={`!bg-primary/10 !text-primary border border-primary/30 ${CHIP}`}>
                <span className="flex items-center gap-1">
                  مشاهده همه
                  <ChevronIcon dir="left" className="w-3 h-3" />
                </span>
              </Chips>
            </button>
          )}
        </Scroller>
        {allOpened && (
          preview ? (
            // our link: every neighbourhood, searched like the site's city picker (owner 2026-11-15)
            <Modal title={AREAS_TITLE_PREVIEW} {...all.modalProps} fullScreen bodyClassName="!pt-0" name="dr56-areas-all">
              <SheetSearch value={areaQuery} onChange={setAreaQuery} placeholder={`جستجو در ${chips.length.toLocaleString('fa-IR')} محله`} />
              <div className="flex flex-col" data-testid="landing-row-areas-all">
                {chips
                  .map((a, i) => ({ a, i }))
                  .filter(({ a }) => !faKey(areaQuery) || faKey(a.title ?? "").includes(faKey(areaQuery)))
                  .map(({ a, i }) => (
                    <SheetRow key={a.value} label={a.title ?? ""} icon={<LocationIcon className="w-4 h-4" />} onClick={() => choose(a, i + 1, true)} />
                  ))}
                {chips.every(a => faKey(areaQuery) && !faKey(a.title ?? "").includes(faKey(areaQuery))) && (
                  <Text className="py-6 text-sm text-center text-slate-500">محله‌ای با «{areaQuery}» پیدا نشد</Text>
                )}
              </div>
            </Modal>
          ) : (
            <Modal title={AREAS_TITLE} {...all.modalProps} name="dr56-areas-all">
              <div className="flex flex-wrap gap-2" data-testid="landing-row-areas-all">
                {chips.map((a, i) => (
                  <button type="button" key={a.value} className="text-right" onClick={() => choose(a, i + 1, true)}>
                    <Chips className={`!bg-white !text-slate-700 border border-slate-200 ${CHIP}`}>{a.title}</Chips>
                  </button>
                ))}
              </div>
            </Modal>
          )
        )}
        <Modal title={area ? `پزشکان ${area.title}` : ''} {...modalProps} name="dr56-areas">
          <div className="flex flex-col divide-y divide-slate-100" data-testid="landing-areas-list">
            {loading && !here.length && <Text fontSize="sm">در حال بارگذاری…</Text>}
            {failed && <Text fontSize="sm">فهرست تخصص‌ها نیامد؛ دوباره امتحان کنید.</Text>}
            {!loading && !failed && !here.length && <Text fontSize="sm">برای این محله هنوز صفحه تخصصی نداریم.</Text>}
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
  preview = false,
}: {
  categories: RowsProps['categories'];
  cityName: string;
  isConsult: boolean;
  position: number;
  ctx: LandingCtx;
  preview?: boolean;
}) => {
  const onClick = clicker(ctx);
  const items: BoxItem[] = categories
    .filter(c => c.url && c.title)
    .map((c, i) => {
      const title = String(c.title);
      return {
        id: c.url as string,
        label: ((t: string) => (preview ? t.replace(/\s*\([^)]*\)\s*/g, ' ').trim() : t))(
          cityName && title.endsWith(` ${cityName}`) ? title.slice(0, -cityName.length - 1) : title,
        ),
        href: landingUrl(String(c.url).split('?')[0], isConsult ? { turn_type: 'consult' } : {}, 'categories', i + 1),
        // the curated specialty icons of home (specialtyIcon), a letter where a group has none
        icon: getSpecialtyIcon(c.url),
      };
    });
  if (!items.length) return null;
  return (
    <Impression ctx={ctx} blockId="categories" position={position}>
      <ItemsBox
        // our link (owner 2026-11-15): «گروه‌های تخصصی» again, «تخصص‌های پرتقاضا» is its own strip on top; one line a name
        title={CATEGORIES_TITLE}
        titleIcon={preview ? <ElementIcon className="w-4 h-4 text-primary" /> : undefined}
        className={
          preview
            ? '[&_[data-testid=landing-list-item]]:min-h-[2.75rem] [&_[data-testid=landing-list-item]]:px-2 [&_[data-testid=landing-list-item]]:gap-1.5 [&_[data-testid=landing-list-item]>span:first-child]:w-8 [&_[data-testid=landing-list-item]>span:first-child]:h-8 [&_[data-testid=landing-list-item]_img]:w-6 [&_[data-testid=landing-list-item]_img]:h-6 [&_[data-testid=landing-list-item]>*:last-child]:!line-clamp-none [&_[data-testid=landing-list-item]>*:last-child]:truncate [&_[data-testid=landing-list-item]>*:last-child]:text-[11.5px] min-[400px]:[&_[data-testid=landing-list-item]>*:last-child]:text-xs'
            : undefined
        }
        items={items}
        kind={preview ? 'list' : 'tiles'}
        visible={CATEGORIES_VISIBLE}
        testId="landing-row-categories"
        onItem={(item, i, fromAll) => onClick('categories', 'specialty', item.id, i, item.href, fromAll ? { via: 'all' } : undefined)}
        onOpenAll={() => track('landing_expand', { ...ctx, block_id: 'categories' })}
      />
    </Impression>
  );
};

/**
 * The trust line under the quick actions (owner, 2026-10-31; it replaces the strip at the bottom, which 1.6% of
 * visitors reached): true claims only (landingContent `TRUST_ONLINE`, `TRUST_ACTIVE`). Online: the platform-wide count
 * of doctors with an online visit, as the search API returns it, in whole thousands. In person and the general all-Iran
 * landing: the nationwide figure of who is active, a constant.
 * Its one line of room (`h-5`, landingSlot `TRUST_LINE`) is always there, so nothing moves when the count arrives or
 * fails; an online count that does not arrive (an error, no total, under 1,000) leaves the room blank, never a 0, and
 * only a claim actually shown counts as an impression.
 */
export const trustText = (isConsult: boolean, onlineTotal: number): string => {
  if (!isConsult) return TRUST_ACTIVE;
  const thousands = Number.isFinite(onlineTotal) && onlineTotal > 0 ? Math.floor(onlineTotal / 1000) : 0;
  return thousands > 0 ? TRUST_ONLINE.replace('{n}', thousands.toLocaleString('fa-IR')) : '';
};

export const TrustLine = ({ isConsult, position, ctx }: { isConsult: boolean; position?: number; ctx: LandingCtx }) => {
  const { data } = useLandingSearch('ir', { turn_type: 'consult', limit: '1' }, isConsult);
  const text = trustText(isConsult, Number(data?.search?.total));
  return (
    <div className="flex items-center justify-center h-5 text-xs leading-5 text-slate-600" data-testid="landing-trust-room">
      {!!text && (
        <Impression ctx={ctx} blockId="trust" position={position ?? blockPosition(isConsult, 'trust')} className="min-w-0">
          <span className="flex items-center gap-1 min-w-0" data-testid="landing-trust">
            <UsersIcon className="w-4 h-4 shrink-0 text-primary" aria-hidden />
            <span className="truncate">{text}</span>
          </span>
        </Impression>
      )}
    </div>
  );
};
