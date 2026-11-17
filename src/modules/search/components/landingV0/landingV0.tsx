import AwardIcon from '@/common/components/icons/award';
import Card from '@/common/components/atom/card';
import Chips from '@/common/components/atom/chips';
import Text from '@/common/components/atom/text';
import CalenderIcon from '@/common/components/icons/calender';
import ChatIcon from '@/common/components/icons/chat';
import HospitalIcon from '@/common/components/icons/hospital';
import LocationIcon from '@/common/components/icons/location';
import MoneyIcon from '@/common/components/icons/money';
import OfficeIcon from '@/common/components/icons/office';
import PhoneIcon from '@/common/components/icons/phone';
import SearchIcon from '@/common/components/icons/search';
import DoctorIcon from '@/common/components/icons/doctor';
import SmileIcon from '@/common/components/icons/smile';
import SparkleIcon from '@/common/components/icons/sparkle';
import { splunkInstance } from '@/common/services/splunk';
import { isNativeWebView } from '@/common/utils/isNativeWebView';
import { isPWA } from '@/common/utils/isPwa';
import { useSearch } from '@/modules/search/hooks/useSearch';
import { useSearchRouter } from '@/modules/search/hooks/useSearchRouter';
import { getCookie } from 'cookies-next';
import getConfig from 'next/config';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { ComponentType, ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronIcon } from '@/common/components/icons/chevron';
import { useGetBaseInfo } from '@/common/apis/services/config/baseInfo';
import {
  CITIES_TITLE,
  CITIES_VISIBLE,
  generalQuickActions,
  LANDING_CITIES,
  nationalConsultQuickActions,
  consultQuickActions,
  consultSymptoms,
  blockPosition,
  DOCTOR_SIGNUP,
  landingBlocks,
  LANDING_CONFIG_VERSION,
  presenceQuickActions,
  previewPresenceQuickActions,
  presenceSymptoms,
  NEAR_ME_DENIED,
  NEAR_ME_FAILED,
  NEAR_ME_WAIT,
  QuickActionIcon,
  consultSpecialties,
  presenceSpecialties,
  serviceGroups,
  SPECIALTIES_TITLE,
  SPECIALTIES_VISIBLE,
  SYMPTOM_STRIP,
  SYMPTOM_TITLE,
  SEE_ALL,
} from './landingContent';
import { Areas, LandingRows, TrustLine } from './landingRows';
import { useDoctorCardLiveFlag, useDoctorCardV2Flag } from '@/modules/search/components/productCard/doctorCardV2/config';
import { setLandingOwnArm, useLandingOwnDesign } from './landingDesign';
import { BLEED, BoxItem, ItemsBox, ItemsSheet, Scroller } from './landingTiles';
import { TriageSheet } from './landingTriage';
import { Impression, LandingCtx, rememberClick, track, useBackReport } from './landingTrack';
import { LANDING_HTML_ATTR } from './landingSlot';
import {
  applyPreviewParam,
  CTA_COOKIE,
  ctaStyle,
  isLandingHost,
  isLandingPreview,
  LANDING_PREVIEW_COOKIE,
  LandingArm,
  landingTemplate,
  landingUrl,
  landingShown,
  landingVariant,
  parseOwnShare,
  parseLandingPercent,
} from './landingVariant';
import { getSpecialtyIcon } from '@/modules/search/functions/specialtyIcon';
import { useSearchStore } from '@/modules/search/store/search';
import useCustomize from '@/common/hooks/useCustomize';

const StethoscopeIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M6 3v6a4 4 0 0 0 8 0V3" />
    <path d="M10 13v2a5 5 0 0 0 10 0v-2" />
    <circle cx="20" cy="11" r="2" />
  </svg>
);

const { publicRuntimeConfig } = getConfig() ?? { publicRuntimeConfig: {} };

/** our design: one small line icon per service group (imaging, tests, care) */
const SERVICE_ICONS: Record<'paraclinic' | 'diagnostic' | 'treatment', ComponentType<{ className?: string }>> = {
  paraclinic: ({ className }) => (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3" />
      <circle cx="12" cy="12" r="3.5" />
    </svg>
  ),
  diagnostic: ({ className }) => (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M9 3h6M10 3v6.5L5.5 18a2 2 0 0 0 1.8 3h9.4a2 2 0 0 0 1.8-3L14 9.5V3" />
      <path d="M7.5 15h9" />
    </svg>
  ),
  treatment: ({ className }) => <StethoscopeIcon className={className} />,
};

const ICONS: Record<QuickActionIcon, ComponentType<{ className?: string }>> = {
  phone: PhoneIcon,
  smile: SmileIcon,
  calender: CalenderIcon,
  hospital: HospitalIcon,
  sparkle: SparkleIcon,
  chat: ChatIcon,
  money: MoneyIcon,
  office: OfficeIcon,
  location: LocationIcon,
  doctor: DoctorIcon,
};

const useLandingContext = () => {
  const { isLanding, isLoading, searchCity, result } = useSearch();
  const {
    query: { params, ...query },
  } = useSearchRouter();
  const isConsult = query.turn_type === 'consult';
  // The city comes from the URL only: the store would hand /s/?turn_type=consult the visitor's saved city.
  const urlCity = (params as string[] | undefined)?.[0];
  const partnerKey = useCustomize(state => state.customize?.partnerKey);
  const mainSite = typeof window !== 'undefined' && isLandingHost(window.location.hostname) && !partnerKey;
  const storeCity = useSearchStore(state => state.city);
  const geoLocation = useSearchStore(state => state.geoLocation);
  // All Iran is the landing only of a visitor the page keeps there: a saved city (cookie or store, read before the
  // search box copies the cookie into the store) or «اطراف من» sends /s/ on to that city or to the list around them.
  const savedCity =
    !!getCookie('new-city') || (!!storeCity?.en_slug && storeCity.en_slug !== 'ir') || !!storeCity?.is_aroundme || !!geoLocation;
  const template = landingTemplate({ params, query, isLanding, savedCity });
  const national = template === 'general_ir' || template === 'consult_ir';
  const eligiblePage = mainSite && !isLoading && !!template;
  // Every request of a nationwide landing goes to `ir` (the API's all-Iran route, the same answer as no route).
  const citySlug = national ? 'ir' : String(urlCity ?? '');
  const categories = ((result ?? []) as unknown as { type?: string; title?: string; url?: string; count?: number }[]).filter(
    r => r?.type === 'group_expertise',
  );
  // Titles say the city («پزشکان عمومی منتخب تهران»). The city table comes from a separate request; until it
  // arrives, the saved city of the same slug, or the name every specialty card of this landing ends with.
  // All Iran names no city anywhere.
  const cityName = national
    ? ''
    : String(
        searchCity?.name ||
          (storeCity?.en_slug === citySlug ? storeCity?.name : '') ||
          commonSuffix(categories.map(c => String(c.title ?? ''))),
      ).trim();
  return {
    // the search's own city id (our link: the symptoms sheet searches the site within this city)
    cityId: national ? undefined : searchCity?.id ? String(searchCity.id) : undefined,
    eligiblePage,
    isLoading,
    isConsult,
    national,
    citySlug,
    template: (template ?? (isConsult ? 'consult_city' : 'presence_city')) as string,
    cityName,
    categories,
  };
};

/** «قلب و عروق تهران», «پوست و مو تهران» ⇒ «تهران» (whole words only; '' when they share none). */
export const commonSuffix = (titles: string[]): string => {
  const words = titles.filter(Boolean).map(t => t.trim().split(/\s+/));
  if (words.length < 2) return '';
  const out: string[] = [];
  for (let i = 1; ; i++) {
    const w = words[0][words[0].length - i];
    if (!w || words.some(ws => ws.length <= i || ws[ws.length - i] !== w)) break;
    out.unshift(w);
  }
  return out.join(' ');
};

/** The arm is decided in the browser (the CDN shares the HTML of /s/*); the hash makes it the same on every call. */
const useLandingArm = (eligiblePage: boolean, isLoading: boolean): LandingArm | null | undefined => {
  const [arm, setArm] = useState<LandingArm | null | undefined>(undefined);
  useEffect(() => {
    if (!eligiblePage) {
      // Not a landing we serve (a partner site, all-Iran, a list): never leave the pre-paint room open, nor Mohammad's
      // design on a page outside the test (the SEO box reads it).
      if (!isLoading) {
        document.documentElement.removeAttribute(LANDING_HTML_ATTR);
        setLandingOwnArm(false);
      }
      return;
    }
    // A shared link with ?dr56=1 (or 0) turns the preview on (off) for this browser, also on a client-side visit.
    applyPreviewParam();
    const decided = landingVariant({
      terminalId: getCookie('terminal_id') as string | undefined,
      percent: parseLandingPercent(publicRuntimeConfig?.SEARCH_LANDING_V0_PERCENT),
      isApp: isPWA() || isNativeWebView(),
      preview: isLandingPreview(getCookie(LANDING_PREVIEW_COOKIE)),
      ownShare: parseOwnShare(publicRuntimeConfig?.SEARCH_LANDING_V0M_SHARE),
    });
    // Mohammad's design for the whole page (rows, tiles, SEO box) before the blocks mount
    setLandingOwnArm(decided === 'v0m');
    // The pre-paint script opened the slot already; this keeps it right after a client-side visit or
    // if the two ever disagree (a hidden slot is better than empty room).
    document.documentElement.toggleAttribute(LANDING_HTML_ATTR, landingShown(decided));
    setArm(decided);
  }, [eligiblePage, isLoading]);
  return eligiblePage ? arm : undefined;
};

/** A coarse (touch) pointer; unknown (no matchMedia) counts as yes, so nothing is hidden on a guess. */
export const hasTouchLocation = () =>
  typeof window === 'undefined' || typeof window.matchMedia !== 'function' || window.matchMedia('(pointer: coarse)').matches;

/**
 * The arm an event is counted in: the drawn one, except in a browser that opened a card preview link (`?doctor_card_live=`,
 * `?doctor_card_v2=`),
 * which is a tester and counts in no arm (`preview`) — it sees Mohammad's design whatever its terminal drew.
 */
export const reportedArm = (arm: LandingArm | null | undefined, liveLink: boolean): LandingArm | null | undefined =>
  arm && liveLink ? 'preview' : arm;

/** The visitor's card-button style (landingVariant `ctaStyle`): the look link's cookie, else the terminal's half. */
const currentCtaStyle = (arm?: LandingArm | null) =>
  ctaStyle({ terminalId: getCookie('terminal_id') as string | undefined, override: getCookie(CTA_COOKIE), preview: arm === 'preview' });

/** Same transition as the category cards today: next/link, shallow, scroll to top. */
const LandingLink = ({
  ctx,
  href,
  block,
  itemType,
  itemId,
  position,
  extra,
  className,
  children,
}: {
  ctx: LandingCtx;
  href: string;
  block: string;
  itemType: string;
  itemId: string;
  position: number;
  extra?: Record<string, unknown>;
  className?: string;
  children: ReactNode;
}) => (
  <Link
    href={href}
    shallow
    scroll
    className={className}
    onClick={() =>
      track('landing_item_click', {
        ...ctx,
        block_id: block,
        item_type: itemType,
        item_id: itemId,
        item_position: position,
        target_url: href,
        ...extra,
      })
    }
  >
    {children}
  </Link>
);

export const LandingV0Top = () => {
  const { eligiblePage, isLoading, isConsult, national, citySlug, template, cityName, categories, cityId } = useLandingContext();
  const arm = useLandingArm(eligiblePage, isLoading);
  // Mohammad's design: his arm (`v0m`) or our preview link; Mr. Ghane's arm (`v0`) keeps his page exactly as it is
  const liveLink = !!useDoctorCardLiveFlag();
  const v2Link = !!useDoctorCardV2Flag();
  const preview = liveLink || arm === 'v0m';
  // Our link only: the visitor's own last searches, kept by the search box in this browser (localStorage `history`, the
  // same list the home page shows). Read after mount and only with the link, guarded: nobody else reads storage here.
  const [serviceAll, setServiceAll] = useState([0, 0, 0]);
  const [specialtySheet, setSpecialtySheet] = useState(0);
  // development only: `?dr56sym=B|C` and `?dr56spec=B|C` draw the other looks for Mohammad to choose; A everywhere else
  const [symOption, setSymOption] = useState<'A' | 'B' | 'C'>('A');
  const [specOption, setSpecOption] = useState<'A' | 'B' | 'C'>('A');
  useEffect(() => {
    if (process.env.NODE_ENV !== 'development') return;
    const params = new URLSearchParams(window.location.search);
    const pick = (v: string | null) => (v === 'B' || v === 'C' ? v : 'A');
    setSymOption(pick(params.get('dr56sym')));
    setSpecOption(pick(params.get('dr56spec')));
  }, []);
  const [symptomAll, setSymptomAll] = useState(0);
  const [triage, setTriage] = useState<{ symptom: string; href: string } | null>(null);
  const [recent, setRecent] = useState<{ name: string; url?: string | null; absolute_url?: boolean; image?: string | null }[]>([]);
  useEffect(() => {
    if (!preview) return;
    try {
      const all = JSON.parse(window.localStorage.getItem('history') ?? '[]');
      if (!Array.isArray(all)) return;
      const seen = new Set<string>();
      const list = all
        .reverse()
        .filter(item => {
          const name = typeof item?.name === 'string' ? item.name.trim() : '';
          if (!name || seen.has(name)) return false;
          seen.add(name);
          return true;
        })
        .slice(0, 4)
        .map(item => ({
          name: String(item.name).trim(),
          url: typeof item.url === 'string' ? item.url : null,
          absolute_url: !!item.absolute_url,
          image: typeof item.image === 'string' && /^https:\/\//.test(item.image) ? item.image : null,
        }));
      setRecent(list);
    } catch {
      // storage blocked or a broken value: no box
    }
  }, [preview]);
  const router = useRouter();
  // general = all Iran without turn_type: no city, so the online rows and a box that asks for the city
  const general = national && !isConsult;
  const [citySheet, setCitySheet] = useState(0);
  const geoPending = useRef(false);
  const [geoState, setGeoState] = useState<'idle' | 'wait' | 'denied' | 'failed'>('idle');
  const setCity = useSearchStore(state => state.setCity);
  const setGeoLocation = useSearchStore(state => state.setGeoLocation);
  // The key goes null while the same landing reloads (isLoading) and React StrictMode runs effects
  // twice in dev: the ref keeps it to one landing_view per landing.
  const sent = useRef<string | null>(null);

  const actions = national
    ? isConsult
      ? nationalConsultQuickActions
      : generalQuickActions
    : isConsult
    ? consultQuickActions
    : preview
    ? previewPresenceQuickActions
    : presenceQuickActions;
  const symptoms = isConsult ? consultSymptoms : presenceSymptoms;
  const blocks = landingBlocks(isConsult, national);
  // A browser with our preview link is a tester: counted in no arm, whatever its terminal drew (it may see the other design)
  const variant = reportedArm(arm, liveLink || v2Link);
  const viewKey = variant ? `${variant}:${template}:${citySlug}` : null;
  const cta = currentCtaStyle(arm);

  useEffect(() => {
    if (!viewKey || sent.current === viewKey) return;
    sent.current = viewKey;
    track('landing_view', {
      variant,
      template,
      city: citySlug,
      turn_type: isConsult ? 'consult' : null,
      // what was on screen: the drawn arm decides it (a tester in control saw today's list)
      blocks: landingShown(arm) ? blocks : [],
      ...(landingShown(arm) ? { cta } : {}),
    });
  }, [viewKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useBackReport(landingShown(arm));

  if (!landingShown(arm) || !variant) return null;
  const ctx: LandingCtx = { variant, template, city: citySlug, cta };

  // All Iran: links to its root go to /s/ (the server sends /s/ir/ there with a redirect); a specialty page is
  // /s/ir/exp-<slug>/ (live 2026-10-31: «ارتوپد» 3,747 doctors in person, 143 online).
  const base = national ? '/s/' : `/s/${citySlug}/`;
  const pageBase = `/s/${citySlug}/`;
  const pos = (blockId: string) => blockPosition(isConsult, blockId, national);
  const consultParams: Record<string, string> = isConsult ? { turn_type: 'consult' } : {};
  // The specialties people ask for most (by search volume), right under the first doctor row (owner, 2026-10-29: the
  // first doctor right after the symptoms); who knows what they need picks it here, who does not starts above.
  // A tap anywhere in a list box is the same click event; `via: 'all'` when it came from the «مشاهدهٔ همه» sheet.
  const clickOf = (block: string, itemType: string) => (item: BoxItem, position: number, fromAll: boolean) =>
    track('landing_item_click', {
      ...ctx,
      block_id: block,
      item_type: itemType,
      item_id: item.id,
      item_position: position,
      target_url: item.href,
      ...(fromAll ? { via: 'all' } : {}),
    });
  const expandOf = (block: string) => () => track('landing_expand', { ...ctx, block_id: block });
  const specialtyItems: BoxItem[] = (isConsult ? consultSpecialties : presenceSpecialties).map((sp, i) => ({
    id: sp.text,
    label: sp.label,
    // its own page when it has one (a `?text=` search canonicalises to the city root); online keeps turn_type
    href: sp.slug
      ? landingUrl(`${pageBase}exp-${sp.slug}/`, consultParams, 'specialties', i + 1)
      : landingUrl(base, { text: sp.text, ...consultParams }, 'specialties', i + 1),
    // our link only: «غدد کودکان» right after «غدد» drew the same gland twice side by side (mobile review 2026-11-11)
    icon: preview && sp.label === 'غدد کودکان' ? '/specialties/diabetes.webp' : sp.icon,
  }));
  // «مشاهده همه» lists every specialty group of the city, not only the curated ones (owner, 2026-11-06: «ما تعداد زیادی
  // تخصص داریم»); the curated strip stays first, the rest follow largest first.
  // The city's groups are group pages (/s/<city>/cardiovascular/), the curated tiles are expertise pages, so a group
  // already covered is known by its icon (the group's slug) or its name.
  const groupSlug = (url?: string) =>
    String(url ?? '')
      .split('?')[0]
      .split('/')
      .filter(Boolean)
      .pop() ?? '';
  const stripCity = (title: string) => (cityName && title.endsWith(` ${cityName}`) ? title.slice(0, -cityName.length - 1) : title);
  const coveredSlugs = new Set(
    (isConsult ? consultSpecialties : presenceSpecialties).map(sp => sp.icon.replace(/^.*\//, '').replace(/\.webp$/, '')),
  );
  const coveredLabels = new Set(specialtyItems.map(item => item.label));
  const specialtyAll: BoxItem[] = [
    ...specialtyItems,
    ...[...categories]
      .filter(c => c.url && c.title && !coveredSlugs.has(groupSlug(c.url)) && !coveredLabels.has(stripCity(String(c.title))))
      .sort((a, b) => (b.count ?? 0) - (a.count ?? 0))
      .map((c, i) => {
        return {
          id: String(c.url),
          label: stripCity(String(c.title)),
          href: landingUrl(String(c.url).split('?')[0], consultParams, 'specialties', specialtyItems.length + i + 1),
          icon: getSpecialtyIcon(c.url),
        };
      }),
  ];
  // The specialties people ask for most (by search volume), right under the symptoms (owner, 2026-10-30): icon tiles
  // in a sideways strip, the whole list in «مشاهده همه».
  const specialtiesBox = (
    <Impression ctx={ctx} blockId="specialties" position={pos('specialties')}>
      <ItemsBox
        title={SPECIALTIES_TITLE}
        titleIcon={preview ? <AwardIcon className="w-4 h-4 text-primary" /> : undefined}
        items={specialtyAll}
        kind="tiles"
        visible={SPECIALTIES_VISIBLE}
        // our link only, phones: four and a half tiles across whatever the width, so the half tile says the row goes on
        // (at 430-440px five whole tiles fit and nothing hinted at more; mobile review 2026-11-11)
        className={
          preview ? `[&_[data-testid=landing-tile]]:w-[calc((100%-2rem)/4.5)] md:[&_[data-testid=landing-tile]]:w-[4.25rem] ${BLEED}` : undefined
        }
        testId="landing-specialties"
        onItem={clickOf('specialties', 'specialty')}
        onOpenAll={expandOf('specialties')}
      />
    </Impression>
  );
  // Our design (owner 2026-11-17, third round): the structure he had (title, one sideways row, «مشاهده همه» at its end),
  // drawn calmer, each specialty with its icon kept small. Three looks to choose from in development (`?dr56spec=B|C`);
  // A is the only one outside development.
  const specialtiesRow = (
    <Impression ctx={ctx} blockId="specialties" position={pos('specialties')}>
      <div className={`p-4 bg-white rounded-xl shadow-card ${BLEED}`} data-testid="landing-specialties" data-option={specOption}>
        <Text as="h2" fontSize="sm" fontWeight="bold" className="text-slate-800">
          {SPECIALTIES_TITLE}
        </Text>
        <div className="mt-3">
          <Scroller
            count={SPECIALTIES_VISIBLE + 1}
            inner={
              specOption === 'B'
                ? 'flex items-start overflow-x-auto no-scroll gap-x-1'
                : specOption === 'C'
                ? 'flex items-center overflow-x-auto no-scroll divide-x divide-x-reverse divide-slate-100'
                : 'flex items-center overflow-x-auto no-scroll gap-2'
            }
          >
            {specialtyAll.slice(0, SPECIALTIES_VISIBLE).map((item, i) => {
              const icon = item.icon ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={item.icon}
                  alt=""
                  width={20}
                  height={20}
                  loading="lazy"
                  decoding="async"
                  className={specOption === 'B' ? 'object-contain w-6 h-6' : 'object-contain w-[18px] h-[18px]'}
                />
              ) : null;
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  shallow
                  scroll
                  onClick={() => clickOf('specialties', 'specialty')(item, i + 1, false)}
                  className={
                    specOption === 'B'
                      ? // B: a small soft square with the icon, the name under it on one line
                        'flex flex-col items-center gap-1.5 w-[4.5rem] shrink-0 text-center'
                      : specOption === 'C'
                      ? // C: no shape at all — icon and name, a hairline between them, like the «محله» line
                        'flex items-center gap-1.5 px-3 first:ps-0 h-9 shrink-0 whitespace-nowrap text-[13px] text-slate-700 md:hover:text-primary'
                      : // A: a soft borderless pill, the icon in a small white circle at its start
                        'flex items-center gap-1.5 h-9 ps-1 pe-3 shrink-0 whitespace-nowrap rounded-full bg-slate-50 text-[13px] text-slate-700 md:hover:bg-primary/5 md:hover:text-primary'
                  }
                  data-testid="landing-specialty"
                >
                  {specOption === 'B' ? (
                    <>
                      <span className="flex items-center justify-center w-11 h-11 rounded-xl bg-slate-50">{icon}</span>
                      <span className="w-full text-xs truncate text-slate-700">{item.label}</span>
                    </>
                  ) : specOption === 'C' ? (
                    <>
                      {icon}
                      {item.label}
                    </>
                  ) : (
                    <>
                      <span className="flex items-center justify-center bg-white rounded-full w-7 h-7 shrink-0">{icon}</span>
                      {item.label}
                    </>
                  )}
                </Link>
              );
            })}
            <button
              type="button"
              aria-haspopup="dialog"
              className={`flex items-center gap-0.5 shrink-0 whitespace-nowrap text-[13px] font-medium text-primary ${
                specOption === 'B' ? 'self-center px-3 h-11' : 'px-3 h-9'
              }`}
              onClick={() => {
                expandOf('specialties')();
                setSpecialtySheet(n => n + 1);
              }}
              data-testid="landing-see-all"
            >
              {`${SEE_ALL} (${specialtyAll.length.toLocaleString('fa-IR')})`}
              <ChevronIcon dir="left" className="w-3.5 h-3.5" />
            </button>
          </Scroller>
        </div>
        <ItemsSheet
          title={SPECIALTIES_TITLE}
          items={specialtyAll}
          kind="tiles"
          testId="landing-specialties"
          openSignal={specialtySheet}
          onItem={clickOf('specialties', 'specialty')}
        />
      </div>
    </Impression>
  );
  // Three boxes, each its own group, after the doctor rows (owner, 2026-10-29: tabs hid two of the three, and about
  // 60 chips came before the first doctor).
  const servicesBoxes =
    isConsult || national ? null : preview ? (
      // Our design (owner 2026-11-17, second round: the tabs and grey cells were «not good at all»; same size): one box, the
      // three groups as three calm rows (three columns on desktop) — a small line icon, the group's name and a line of what
      // is in it — each opening that group's whole list, searched. Nothing hidden behind a tab, no capsules.
      <div className="bg-white rounded-xl shadow-card" data-testid="landing-services">
        <div className="flex flex-col divide-y divide-slate-100 md:flex-row md:divide-y-0 md:divide-x md:divide-x-reverse">
          {serviceGroups.map((group, gi) => {
            const items: BoxItem[] = group.items.map((service, i) => ({
              id: service,
              label: service,
              href: landingUrl(base, { text: service }, `services_${group.id}`, i + 1),
            }));
            const Icon = SERVICE_ICONS[group.id];
            return (
              <Impression key={group.id} ctx={ctx} blockId={`services_${group.id}`} position={pos(`services_${group.id}`)} className="min-w-0 md:flex-1">
                <div data-testid={`landing-services-${group.id}`}>
                  <button
                    type="button"
                    aria-haspopup="dialog"
                    className="flex items-center w-full gap-3 px-4 py-3 text-right md:py-4 md:hover:bg-slate-50 md:rounded-xl"
                    onClick={() => {
                      expandOf(`services_${group.id}`)();
                      setServiceAll(n => n.map((v, i) => (i === gi ? v + 1 : v)));
                    }}
                    data-testid="landing-see-all"
                  >
                    <span className="flex items-center justify-center rounded-full w-9 h-9 shrink-0 bg-primary/[0.07] text-primary">
                      <Icon className="w-[18px] h-[18px]" />
                    </span>
                    <span className="flex flex-col flex-1 min-w-0">
                      <span className="text-sm font-bold text-slate-800">{group.label}</span>
                      <span className="text-xs truncate text-slate-500">{group.items.slice(0, 4).join('، ')}</span>
                    </span>
                    <ChevronIcon dir="left" className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                  </button>
                  <ItemsSheet
                    title={group.label}
                    items={items}
                    kind="chips"
                    testId={`landing-services-${group.id}`}
                    openSignal={serviceAll[gi]}
                    onItem={clickOf(`services_${group.id}`, 'service')}
                  />
                </div>
              </Impression>
            );
          })}
        </div>
      </div>
    ) : (
      // Mobile: the three groups in one box, each still its own titled strip with «مشاهده همه» (nothing hidden behind a
      // tab, owner 2026-10-29), so three card frames and two gaps do not push the first doctor down (mobile review
      // 2026-11-11). Desktop: three boxes side by side as before.
      // Everyone else: three boxes (one column on a phone, three side by side on desktop) exactly as before.
      <div
        className={
          preview
            ? 'p-4 space-y-4 bg-white rounded-lg shadow-card md:p-0 md:space-y-0 md:bg-transparent md:shadow-none md:grid md:grid-cols-3 md:gap-4'
            : 'grid grid-cols-1 gap-4 md:grid-cols-3'
        }
        data-testid={preview ? 'landing-services' : undefined}
      >
        {serviceGroups.map((group, gi) => (
          <Impression
            key={group.id}
            ctx={ctx}
            blockId={`services_${group.id}`}
            position={pos(`services_${group.id}`)}
            className={
              preview
                ? `h-full min-w-0 md:p-4 md:bg-white md:rounded-lg md:shadow-card ${gi > 0 ? 'pt-4 border-t border-slate-100 md:border-t-0' : ''}`
                : 'h-full min-w-0'
            }
          >
            <ItemsBox
              bare={preview}
              title={group.label}
              items={group.items.map((service, i) => ({
                id: service,
                label: service,
                href: landingUrl(base, { text: service }, `services_${group.id}`, i + 1),
              }))}
              kind="chips"
              testId={`landing-services-${group.id}`}
              className={preview ? `h-full ${BLEED}` : 'h-full'}
              onItem={clickOf(`services_${group.id}`, 'service')}
              onOpenAll={expandOf(`services_${group.id}`)}
            />
          </Impression>
        ))}
      </div>
    );
  const symptomItems: BoxItem[] = symptoms.map((symptom, i) => ({
    id: symptom,
    label: symptom,
    href: landingUrl(base, { text: symptom, ...consultParams }, 'symptom', i + 1),
  }));

  // Our link only, desktop (owner 2026-11-12: «تو دستاپ اون تا رو اون بالا انقد زشت نشون میدیم یا ندیم یا اگر میدیم درست
  // بدیم»): the quick actions as equal white cards across the width, icon beside the name, not four 72px icons in a corner.
  const qaItem = preview
    ? 'flex items-center gap-2.5 min-w-0 p-2 pe-3 bg-white rounded-xl shadow-card text-start md:flex-1 md:justify-center md:p-3 [&>span:first-child]:w-10 [&>span:first-child]:h-10 [&>span:first-child]:shrink-0 [&_p]:text-sm'
    : 'flex flex-col items-center flex-1 min-w-0 space-y-1 text-center md:flex-none md:w-[4.5rem]';

  // Our link only (owner 2026-11-12, «اره بزن»): the online visit as the page's one strong entrance — a full-width card above
  // the other shortcuts instead of the first of five equal tiles. The same link and click event as its tile.
  const heroIndex = preview ? actions.findIndex(a => a.id === 'online_visit') : -1;
  const hero = heroIndex >= 0 && (
    <div className={actions.length > 1 ? 'mb-3' : undefined} data-testid="landing-online-hero">
      <LandingLink
        ctx={ctx}
        href={landingUrl(base + actions[heroIndex].path, actions[heroIndex].params, 'quick_actions', heroIndex + 1)}
        block="quick_actions"
        itemType="action"
        itemId={actions[heroIndex].id}
        position={heroIndex + 1}
        className="flex items-center gap-3 p-4 text-white rounded-xl bg-primary shadow-card"
      >
        {/* a chat bubble with a pulse line: text and call alike, not only a phone */}
        <span className="flex items-center justify-center w-12 h-12 rounded-full shrink-0 bg-white/15">
          <svg viewBox="0 0 24 24" className="w-7 h-7" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M20 11.5a8 8 0 0 1-11.6 7.1L4 20l1.4-4.1A8 8 0 1 1 20 11.5z" />
            <path d="M7.5 12h2l1.5-3 2 6 1.5-3h2" />
          </svg>
        </span>
        <span className="flex flex-col flex-1 min-w-0 gap-1">
          <span className="text-base font-bold leading-none">ویزیت آنلاین</span>
          <span className="text-xs leading-normal truncate opacity-90">گفتگوی فوری متنی و تلفنی بدون رفت و آمد</span>
        </span>
        <ChevronIcon dir="left" className="shrink-0" />
      </LandingLink>
    </div>
  );

  // Our link (owner 2026-11-13: the services box in the middle of the doctor rows wants «یه جایگزین خیلی بهتر … یه کار مهمی»):
  // between the first doctor row and the rest, how an online visit goes, in three steps, and the way in. The services move
  // under the hospitals, where centres are.
  const howCta = heroIndex >= 0 && (
    <div className="space-y-2 md:space-y-0 md:flex md:items-center md:justify-between md:gap-4">
      {/* the online visit's own promise on paziresh24 (its consult pages: «ضمانت بازگشت وجه در صورت نارضایتی … پس از بررسی») */}
      <p className="flex items-center gap-1.5 text-xs text-slate-600">
        <svg viewBox="0 0 24 24" className="w-4 h-4 text-emerald-600 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6l7-3z" />
          <path d="M9 12l2 2 4-4" />
        </svg>
        ضمانت بازگشت وجه در صورت نارضایتی
      </p>
      <LandingLink
        ctx={ctx}
        // the doctors themselves, soonest free first (owner 2026-11-16): the bare `turn_type=consult` page is a landing
        // of specialty groups, not «پزشکان آماده ویزیت»
        href={landingUrl(base + actions[heroIndex].path, { ...actions[heroIndex].params, sortBy: 'clinic_first_freeturn' }, 'online_how', 1)}
        block="online_how"
        itemType="action"
        itemId="online_visit"
        position={1}
        className="flex items-center justify-center w-full gap-1 py-3 text-sm font-bold text-white rounded-lg bg-primary md:w-auto md:px-6 md:py-2.5"
      >
        مشاهده پزشکان آماده ویزیت
        <ChevronIcon dir="left" className="w-4 h-4" />
      </LandingLink>
    </div>
  );
  const onlineHow = heroIndex >= 0 && (
    <Impression ctx={ctx} blockId="online_how" position={pos('services_paraclinic')}>
      <div
        className="p-4 border rounded-xl md:p-5 bg-gradient-to-b from-white to-[#F0F7FF] border-[#DBEAFE]"
        data-testid="landing-online-how"
      >
        {/* Mohammad's own words, exactly (2026-11-17). Phones: every title one line, every text at most two — the icon sits
            beside the title only, so each text has the card's whole width (checked at 360px). */}
        <div className="space-y-1">
          <Text as="h2" fontSize="base" fontWeight="bold" className="whitespace-nowrap">
            ویزیت آنلاین چطور انجام می‌شود؟
          </Text>
          <Text as="p" fontSize="xs" className="leading-5 text-slate-500">
            بدون معطلی و به‌صورت مستقیم با پزشکان متخصص در ارتباط هستید.
          </Text>
        </div>
        <ol className="flex flex-col gap-3.5 mt-4 md:flex-row md:gap-0 md:mt-5">
          {(
            [
              [SearchIcon, 'پزشک خود را انتخاب می‌کنید', 'بر اساس تخصص پزشک و تجربه سایر مراجعین، مناسب‌ترین گزینه را پیدا می‌کنید.'],
              [ChatIcon, 'با پزشک گفتگو می‌کنید', 'علائم خود را به‌صورت متنی یا تلفنی توضیح می‌دهید و تصویر آزمایش یا مدارکتان را می‌فرستید.'],
              [StethoscopeIcon, 'تشخیص و نسخه می‌گیرید', 'راهکار درمانی متناسب با شرایطتان را دریافت می‌کنید و نسخه الکترونیک برایتان ثبت می‌شود.'],
            ] as const
          ).map(([Icon, title, sub], i) => (
            <li
              key={title}
              className="flex flex-col flex-1 min-w-0 gap-1 md:px-4 md:first:ps-0 md:[&:not(:last-child)]:border-e md:border-[#DBEAFE]"
              data-testid="landing-online-how-step"
            >
              <span className="flex items-center min-w-0 gap-2">
                <span className="flex items-center justify-center w-7 h-7 rounded-lg shrink-0 bg-[#EFF6FF] text-[#2563EB]">
                  <Icon className="w-4 h-4" />
                </span>
                <span className="text-sm font-bold whitespace-nowrap text-slate-800">{`${'۱۲۳'[i]}. ${title}`}</span>
              </span>
              <span className="text-xs leading-5 text-slate-500">{sub}</span>
            </li>
          ))}
        </ol>
        <div className="mt-4 md:mt-5 md:pt-4 md:border-t md:border-[#DBEAFE]">{howCta}</div>
      </div>
    </Impression>
  );

  return (
    // Keyed on the landing so the impression observers restart with the right ctx when the visitor
    // moves between the in-person and online landings (the component itself stays mounted).
    // md:px-4: the page container has no side padding from md up, so at a 1280px window the boxes touched both
    // edges and the strips' arrows stuck out 12px into a sideways page scroll (live 2026-10-29).
    <div key={viewKey} className="flex flex-col w-full space-y-4 md:px-4" data-testid="landing-v0">
      {actions.length > 0 && (
        <Impression ctx={ctx} blockId="quick_actions" position={pos('quick_actions')}>
          {hero}
          <div className={preview ? 'grid grid-cols-2 gap-2 md:flex md:gap-3' : 'flex space-s-1 pb-1 md:space-s-3'}>
            {actions.map((action, i) => {
              if (i === heroIndex) return null;
              const Icon = ICONS[action.icon];
              // A desktop browser places itself by network, often a city off (owner, 2026-10-29: «در دسکتاپ کاربردی
              // نیست»): «نزدیک من» only where a finger is the pointer, i.e. a phone or tablet with its own location.
              if (action.geo && !hasTouchLocation()) return null;
              if (action.city) {
                // In person needs a city: the city sheet (the same list as the city box of the general landing).
                return (
                  <button
                    type="button"
                    key={action.id}
                    aria-haspopup="dialog"
                    data-testid="landing-city-action"
                    onClick={() => {
                      track('landing_item_click', {
                        ...ctx,
                        block_id: 'quick_actions',
                        item_type: 'action',
                        item_id: action.id,
                        item_position: i + 1,
                      });
                      setCitySheet(n => n + 1);
                    }}
                    className={qaItem}
                  >
                    <span className="flex items-center justify-center w-12 h-12 rounded-xl bg-primary/10 text-primary">
                      <Icon className="w-6 h-6" />
                    </span>
                    <Text fontSize="xs" fontWeight="semiBold">
                      {action.label}
                    </Text>
                  </button>
                );
              }
              if (action.geo) {
                // «اطراف من» of the city box: the browser's location as lat/lon on the city list.
                const goNearMe = () => {
                  track('landing_item_click', {
                    ...ctx,
                    block_id: 'quick_actions',
                    item_type: 'action',
                    item_id: action.id,
                    item_position: i + 1,
                  });
                  // One request at a time, and its outcome in its own event (not a second click).
                  const geo = (outcome: string) => track('landing_geo', { ...ctx, outcome });
                  if (typeof navigator === 'undefined' || !navigator.geolocation) {
                    setGeoState('failed');
                    return geo('no_api');
                  }
                  if (geoPending.current) return;
                  geoPending.current = true;
                  setGeoState('wait');
                  const from = window.location.pathname + window.location.search;
                  navigator.geolocation.getCurrentPosition(
                    position => {
                      geoPending.current = false;
                      setGeoState('idle');
                      // The visitor may have moved on while the browser asked: never pull them back.
                      if (window.location.pathname + window.location.search !== from) return geo('stale');
                      geo('ok');
                      const lat = position.coords.latitude;
                      const lon = position.coords.longitude;
                      // Exactly «اطراف من» of the city box (suggestion.tsx onChangeCity): the box then says «اطراف من»
                      // and the list is the nearest doctors, not «تهران» over a list that looked unchanged (2026-10-29).
                      setCity({ id: '-1', name: 'همه شهرها', en_slug: 'ir', province_id: '-1', is_aroundme: true });
                      setGeoLocation({ lat, lon });
                      const href = landingUrl('/s/', { lat: String(lat), lon: String(lon) }, 'quick_actions', i + 1);
                      // The click was sent before the address existed: keep it now, so a Back from the list is measured.
                      rememberClick({
                        ...ctx,
                        block_id: 'quick_actions',
                        item_type: 'action',
                        item_id: action.id,
                        item_position: i + 1,
                        target_url: href,
                      });
                      router.push(href, undefined, { shallow: true, scroll: true });
                    },
                    error => {
                      geoPending.current = false;
                      const outcome = ({ 1: 'denied', 2: 'unavailable', 3: 'timeout' } as Record<number, string>)[error?.code] ?? 'error';
                      setGeoState(outcome === 'denied' ? 'denied' : 'failed');
                      geo(outcome);
                    },
                    { timeout: 10000, maximumAge: 5 * 60 * 1000 },
                  );
                };
                return (
                  <button
                    type="button"
                    key={action.id}
                    onClick={goNearMe}
                    className={qaItem}
                  >
                    <span className="flex items-center justify-center w-12 h-12 rounded-xl bg-primary/10 text-primary">
                      <Icon className="w-6 h-6" />
                    </span>
                    <Text fontSize="xs" fontWeight="semiBold">
                      {geoState === 'wait' ? NEAR_ME_WAIT : action.label}
                    </Text>
                  </button>
                );
              }
              return (
                <LandingLink
                  ctx={ctx}
                  key={action.id}
                  href={landingUrl(base + action.path, action.params, 'quick_actions', i + 1)}
                  block="quick_actions"
                  itemType="action"
                  itemId={action.id}
                  position={i + 1}
                  className={qaItem}
                >
                  {/* All the same weight: shortcuts, not the page's main action (owner, 2026-10-29: a filled first
                    button competed with the search box and the cards). */}
                  <span className="flex items-center justify-center w-12 h-12 rounded-xl bg-primary/10 text-primary">
                    <Icon className="w-6 h-6" />
                  </span>
                  <Text fontSize="xs" fontWeight="semiBold">
                    {action.label}
                  </Text>
                </LandingLink>
              );
            })}
          </div>
          {(geoState === 'denied' || geoState === 'failed') && (
            <Text fontSize="xs" className="block mt-2 text-center text-slate-600" data-testid="landing-geo-message">
              {geoState === 'denied' ? NEAR_ME_DENIED : NEAR_ME_FAILED}
            </Text>
          )}
        </Impression>
      )}

      {/* True claims only, right under the quick actions (owner, 2026-10-31): online the online count, in person and
          on the general all-Iran landing the nationwide figure of who is active (landingContent TRUST_*). */}
      {/* Our link only (owner 2026-11-12: «این نمیدونم واقعا تاثیر داره یا نه اگر نظرته برش داریم»): no trust line — a
          headcount the visitor cannot act on, one more line before the first useful thing. */}
      {!preview && <TrustLine isConsult={isConsult} position={pos('trust')} ctx={ctx} />}

      {/* Our design (owner 2026-11-17, second round): the neighbourhoods as one quiet line right under the blue «ویزیت آنلاین»
          banner; no «اطراف من». */}
      {preview && !isConsult && !national && (
        <Areas categories={categories} cityName={cityName} position={pos('areas')} ctx={ctx} preview />
      )}

      {national && (general || actions.some(a => a.city)) && (
        <NationalCities ctx={ctx} box={general} openSignal={citySheet} position={pos('cities')} />
      )}

      {/* Our link (review 2026-11-11, «same page for everyone»): a returning visitor picks up where they stopped — their own
          last searches from this browser, nothing guessed. Absent for a first visit. */}
      {preview && recent.length > 0 && (
        <Impression ctx={ctx} blockId="recent_searches" position={0}>
          {/* compact, no white box: a strip under the trust line, so it never pushes the specialties below the fold */}
          {/* our design (owner 2026-11-17: no capsules at the top): a short list, one quiet line each, like the search box's own
              history; at most three so the doctors stay near */}
          <div className="px-4 pt-3 pb-1 bg-white rounded-xl shadow-card md:hidden" data-testid="landing-recent">
            <div className="flex items-center justify-between">
              <Text fontSize="sm" fontWeight="bold" className="text-slate-800">
                جستجوهای اخیر شما
              </Text>
              <button
                type="button"
                className="text-xs font-medium text-slate-500"
                data-testid="landing-recent-clear"
                onClick={() => {
                  try {
                    window.localStorage.removeItem('history');
                  } catch {
                    // storage blocked: the list just goes
                  }
                  setRecent([]);
                  track('landing_item_click', { ...ctx, block_id: 'recent_searches', item_type: 'clear', item_id: 'clear' });
                }}
              >
                پاک کردن
              </button>
            </div>
            <div className="flex flex-col mt-1">
              {recent.slice(0, 3).map((item, i) => {
                const own = !!item.url && /^\/(?![/\\])/.test(item.url) && !item.absolute_url;
                const href = own ? String(item.url) : landingUrl(base, { text: item.name, ...consultParams }, 'recent_searches', i + 1);
                const doctor = own && String(item.url).startsWith('/dr/') && !!item.image;
                return (
                  <Link
                    key={`${item.name}-${i}`}
                    href={href}
                    shallow={!doctor}
                    scroll
                    onClick={() => clickOf('recent_searches', doctor ? 'doctor' : 'recent')({ id: item.name, label: item.name, href }, i + 1, false)}
                    className="flex items-center gap-3 py-2.5 border-b border-slate-100 last:border-b-0 min-h-[44px]"
                  >
                    {doctor ? (
                      <img src={String(item.image)} alt="" width={24} height={24} loading="lazy" className="object-cover w-6 h-6 rounded-full shrink-0" />
                    ) : (
                      <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0 text-slate-400" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden>
                        <circle cx="12" cy="12" r="9" />
                        <path d="M12 7v5l3 2" strokeLinecap="round" />
                      </svg>
                    )}
                    <span className="flex-1 min-w-0 text-sm truncate text-slate-700">{item.name}</span>
                    <ChevronIcon dir="left" className="w-4 h-4 shrink-0 text-slate-300" />
                  </Link>
                );
              })}
            </div>
          </div>
        </Impression>
      )}

      {/* our link: the specialties first, most visitors know which specialist they want; symptoms for the rest */}

      {preview ? (
        // Our design (owner 2026-11-17, third round: «why two search boxes in one place»): the structure he had — the
        // question, one sideways row of symptoms, «مشاهده همه» at its end (the searched list) — drawn calmer. Three looks in
        // development (`?dr56sym=B|C`); A is the only one outside development. A tap opens the «which specialist» sheet.
        <Impression ctx={ctx} blockId="symptom" position={pos('symptom')}>
          <div
            className={symOption === 'C' ? 'py-1' : `p-4 bg-white rounded-xl shadow-card ${BLEED}`}
            data-testid="landing-symptoms"
            data-option={symOption}
          >
            <span className={`flex items-center gap-1.5 ${symOption === 'C' ? 'px-1' : ''}`}>
              <svg viewBox="0 0 24 24" className="w-4 h-4 text-primary shrink-0" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
                <path d="M6 3v6a4 4 0 0 0 8 0V3" strokeLinecap="round" />
                <path d="M10 13v3a5 5 0 0 0 10 0v-2" strokeLinecap="round" />
                <circle cx="20" cy="12" r="2" />
              </svg>
              <Text as="h2" fontSize="sm" fontWeight="bold" className="text-slate-800">
                {SYMPTOM_TITLE}
              </Text>
            </span>
            <div className="mt-3">
              <Scroller
                count={SYMPTOM_STRIP + 1}
                inner={
                  symOption === 'B'
                    ? 'grid grid-flow-col grid-rows-2 auto-cols-max gap-2 overflow-x-auto no-scroll'
                    : symOption === 'C'
                    ? 'flex items-stretch gap-2 overflow-x-auto no-scroll pb-1'
                    : 'flex items-center gap-2 overflow-x-auto no-scroll'
                }
              >
                {symptomItems.slice(0, SYMPTOM_STRIP).map((item, i) => (
                  <Link
                    key={item.id}
                    href={item.href}
                    shallow
                    scroll
                    onClick={event => {
                      clickOf('symptom', 'symptom')(item, i + 1, false);
                      event.preventDefault();
                      setTriage({ symptom: item.label, href: item.href });
                    }}
                    className={
                      symOption === 'B'
                        ? // B: two rows of quiet outlined pills, more symptoms in view at once
                          'flex items-center justify-center h-9 px-3.5 shrink-0 whitespace-nowrap rounded-full border border-slate-200 text-[13px] text-slate-700 md:hover:border-primary/40 md:hover:text-primary'
                        : symOption === 'C'
                        ? // C: no box around the section; each symptom a small white card on the page with a «‹»
                          'flex items-center gap-2 h-11 ps-4 pe-3 shrink-0 whitespace-nowrap rounded-xl bg-white shadow-card text-sm text-slate-700 md:hover:text-primary'
                        : // A: soft borderless pills on the white card
                          'flex items-center h-9 px-3.5 shrink-0 whitespace-nowrap rounded-full bg-slate-50 text-[13px] text-slate-700 md:hover:bg-primary/5 md:hover:text-primary'
                    }
                    data-testid="landing-symptom-row"
                  >
                    {item.label}
                    {symOption === 'C' && <ChevronIcon dir="left" className="w-3 h-3 text-slate-300" />}
                  </Link>
                ))}
                <button
                  type="button"
                  aria-haspopup="dialog"
                  className={`flex items-center gap-0.5 px-3 shrink-0 whitespace-nowrap text-[13px] font-medium text-primary ${
                    symOption === 'C' ? 'h-11' : 'h-9'
                  } ${symOption === 'B' ? 'row-span-2 self-center' : ''}`}
                  onClick={() => {
                    expandOf('symptom')();
                    setSymptomAll(n => n + 1);
                  }}
                  data-testid="landing-see-all"
                >
                  {`${SEE_ALL} (${symptomItems.length.toLocaleString('fa-IR')})`}
                  <ChevronIcon dir="left" className="w-3.5 h-3.5" />
                </button>
              </Scroller>
            </div>
            <ItemsSheet
              title={SYMPTOM_TITLE}
              items={symptomItems}
              kind="chips"
              testId="landing-symptoms"
              openSignal={symptomAll}
              onItem={clickOf('symptom', 'symptom')}
              siteSearch={{ cityId, citySlug, placeholder: 'هرآنچه از بیماری خود می‌دانید بنویسید' }}
            />
          </div>
        </Impression>
      ) : (
      <Impression ctx={ctx} blockId="symptom" position={pos('symptom')}>
        <ItemsBox
          title={SYMPTOM_TITLE}
          items={symptomItems}
          kind="chips"
          visible={SYMPTOM_STRIP}
          testId="landing-symptoms"
          // our link: «مشاهده همه» is the strip's last chip, not a header link (owner 2026-11-15)
          allChip={preview}
          siteSearch={preview ? { cityId, citySlug, placeholder: 'هرآنچه از بیماری خود می‌دانید بنویسید' } : undefined}
          className={preview ? `!bg-primary/5 !shadow-none ${BLEED}` : '!bg-primary/5 !shadow-none'}
          chipClass={
            // our link: a small «‹» says a tap leads on (to the specialists of that symptom)
            preview
              ? "!bg-white !text-slate-700 [&>div]:after:content-[''] [&>div]:after:inline-block [&>div]:after:w-1.5 [&>div]:after:h-1.5 [&>div]:after:ms-2 [&>div]:after:border-b-2 [&>div]:after:border-l-2 [&>div]:after:border-primary [&>div]:after:rotate-45"
              : '!bg-white !text-slate-700'
          }
          titleIcon={
            preview ? (
              <svg viewBox="0 0 24 24" className="w-4 h-4 text-primary shrink-0" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
                <path d="M6 3v6a4 4 0 0 0 8 0V3" strokeLinecap="round" />
                <path d="M10 13v3a5 5 0 0 0 10 0v-2" strokeLinecap="round" />
                <circle cx="20" cy="12" r="2" />
              </svg>
            ) : undefined
          }
          onItem={clickOf('symptom', 'symptom')}
          onTap={
            preview
              ? item => {
                  setTriage({ symptom: item.label, href: item.href });
                  return true;
                }
              : undefined
          }
          onOpenAll={expandOf('symptom')}
        />
      </Impression>
      )}
      {preview && triage && (
        <TriageSheet
          symptom={triage.symptom}
          href={triage.href}
          route={national ? 'ir' : citySlug}
          cityName={national ? '' : cityName}
          ctx={ctx}
          online={isConsult}
          onClosed={() => setTriage(null)}
        />
      )}

      {/* our design (owner 2026-11-17): «تخصص‌های پرتقاضا» right under «نمی‌دانید پیش کدام …», quiet icons (second round) */}
      {preview ? specialtiesRow : specialtiesBox}

      {!preview && servicesBoxes}

      <LandingRows
        national={national}
        citySlug={citySlug}
        cityName={cityName}
        isConsult={isConsult}
        categories={categories}
        ctx={ctx}
        afterFirst={preview ? onlineHow : undefined}
        afterHospitals={preview ? servicesBoxes : undefined}
      />
    </div>
  );
};

/**
 * All Iran: where the visitor wants an in-person visit. General landing: a box of chips under the trust line, whose
 * «مشاهده همه» is the sheet; online landing: the sheet only, opened by «نوبت حضوری». Capitals first (largest first),
 * then every other city of the site's city table (the request the search page makes already) by name.
 */
const NationalCities = ({ ctx, box, openSignal, position }: { ctx: LandingCtx; box: boolean; openSignal: number; position: number }) => {
  const cityTable = useGetBaseInfo({ table: ['city', 'province'] });
  const items: BoxItem[] = useMemo(() => {
    // a slug is a path segment («ardestān» too: the site's own, live 2026-10-31), so only a separator rules one out
    const rest = ((cityTable.data?.data?.result?.city ?? []) as { name?: string; en_slug?: string }[])
      .filter(c => c?.name && c?.en_slug && !/[\s/?#]/.test(c.en_slug) && !LANDING_CITIES.some(k => k.slug === c.en_slug))
      .map(c => ({ name: String(c.name), slug: String(c.en_slug) }))
      .sort((a, b) => a.name.localeCompare(b.name, 'fa'));
    return [...LANDING_CITIES, ...rest].map((c, i) => ({
      id: c.slug,
      label: c.name,
      href: landingUrl(`/s/${encodeURIComponent(c.slug)}/`, {}, 'cities', i + 1),
    }));
  }, [cityTable.data]);
  // Which opener the sheet last had: the box's «مشاهده همه», or «نوبت حضوری» (the only one on the online landing).
  const opener = useRef<'all' | 'quick_actions'>(box ? 'all' : 'quick_actions');
  const lastSignal = useRef(openSignal);
  if (openSignal > lastSignal.current) {
    lastSignal.current = openSignal;
    opener.current = 'quick_actions';
  }
  const onItem = (item: BoxItem, i: number, fromAll: boolean) =>
    track('landing_item_click', {
      ...ctx,
      block_id: 'cities',
      item_type: 'city',
      item_id: item.id,
      item_position: i,
      target_url: item.href,
      // from the box's «مشاهده همه», or the sheet «نوبت حضوری» opened
      ...(fromAll ? { via: opener.current } : {}),
    });
  if (!box)
    return <ItemsSheet title={CITIES_TITLE} items={items} kind="chips" testId="landing-cities" openSignal={openSignal} onItem={onItem} />;
  return (
    <Impression ctx={ctx} blockId="cities" position={position}>
      <ItemsBox
        title={CITIES_TITLE}
        items={items}
        kind="chips"
        visible={CITIES_VISIBLE}
        testId="landing-cities"
        openSignal={openSignal}
        onItem={onItem}
        onOpenAll={() => {
          opener.current = 'all';
          track('landing_expand', { ...ctx, block_id: 'cities' });
        }}
      />
    </Impression>
  );
};

/** The only banner on the page: doctor sign-up, at the very bottom. */
export const LandingV0Bottom = ({ beforeSeo = false }: { beforeSeo?: boolean }) => {
  const { eligiblePage, isLoading, citySlug, template } = useLandingContext();
  const arm = useLandingArm(eligiblePage, isLoading);
  const liveLink = !!useDoctorCardLiveFlag();
  const v2Link = !!useDoctorCardV2Flag();
  const variant = reportedArm(arm, liveLink || v2Link);
  // Mohammad's design (owner 2026-11-17): the box is drawn above the SEO box (`beforeSeo`), so «درباره …» sits right over
  // «درباره پذیرش۲۴»; Mr. Ghane's design keeps it at the very bottom
  const own = useLandingOwnDesign();
  if (beforeSeo !== own) return null;
  if (!landingShown(arm) || !variant) return null;
  const ctx: LandingCtx = { variant, template, city: citySlug, cta: currentCtaStyle(arm) };
  const href = landingUrl(DOCTOR_SIGNUP.url, {}, 'doctor_signup', 1);
  return (
    <Impression key={`${template}:${citySlug}`} ctx={ctx} blockId="doctor_signup" position={99}>
      {/* Paziresh24's own palette, not a dark block (owner, 2026-10-29): a light primary tint, the brand navy for the
          title, and a hollow primary button so it never competes with a doctor card's filled one. */}
      <Card className="space-y-2 border !bg-primary/5 !shadow-none border-primary/15 md:mx-4" data-testid="landing-doctor-signup">
        <Text fontWeight="bold" className="text-brand">
          {DOCTOR_SIGNUP.title}
        </Text>
        <Text fontSize="sm" className="text-slate-600">
          {DOCTOR_SIGNUP.text}
        </Text>
        <a
          href={href}
          target="_blank"
          rel="noreferrer"
          className="inline-flex self-start px-4 py-2 text-sm font-bold bg-white border rounded-lg border-primary text-primary"
          onClick={() =>
            track('landing_item_click', {
              ...ctx,
              block_id: 'doctor_signup',
              item_type: 'banner',
              item_id: 'providers',
              item_position: 1,
              target_url: href,
            })
          }
        >
          {DOCTOR_SIGNUP.button}
        </a>
      </Card>
    </Impression>
  );
};
