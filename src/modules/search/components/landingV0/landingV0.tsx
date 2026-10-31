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
import { ComponentType, ReactNode, useEffect, useRef, useState } from 'react';
import {
  consultQuickActions,
  consultSymptoms,
  blockPosition,
  DOCTOR_SIGNUP,
  landingBlocks,
  LANDING_CONFIG_VERSION,
  presenceQuickActions,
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
} from './landingContent';
import { LandingRows, TrustLine } from './landingRows';
import { BoxItem, ItemsBox } from './landingTiles';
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
  landingUrl,
  landingVariant,
  parseLandingPercent,
} from './landingVariant';
import { useSearchStore } from '@/modules/search/store/search';
import useCustomize from '@/common/hooks/useCustomize';

const { publicRuntimeConfig } = getConfig() ?? { publicRuntimeConfig: {} };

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
};

const useLandingContext = () => {
  const { isLanding, isLoading, searchCity, result } = useSearch();
  const {
    query: { params, ...query },
  } = useSearchRouter();
  const isConsult = query.turn_type === 'consult';
  // The city comes from the URL only: /s/?turn_type=consult is a landing too, and the store would
  // hand it the visitor's saved city. v0 covers /s/<city>/ (with or without ?turn_type=consult).
  const citySlug = (params as string[] | undefined)?.[0];
  const partnerKey = useCustomize(state => state.customize?.partnerKey);
  const mainSite = typeof window !== 'undefined' && isLandingHost(window.location.hostname) && !partnerKey;
  const eligiblePage = mainSite && isLanding && !isLoading && !!citySlug && citySlug !== 'ir';
  const template = isConsult ? 'consult_city' : 'presence_city';
  const storeCity = useSearchStore(state => state.city);
  const categories = ((result ?? []) as unknown as { type?: string; title?: string; url?: string; count?: number }[]).filter(
    r => r?.type === 'group_expertise',
  );
  // Titles say the city («پزشکان عمومی منتخب تهران»). The city table comes from a separate request; until it
  // arrives, the saved city of the same slug, or the name every specialty card of this landing ends with.
  const cityName = String(
    searchCity?.name ||
      (storeCity?.en_slug === citySlug ? storeCity?.name : '') ||
      commonSuffix(categories.map(c => String(c.title ?? ''))),
  ).trim();
  return { eligiblePage, isLoading, isConsult, citySlug: citySlug as string, template, cityName, categories };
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
      // Not a landing we serve (a partner site, all-Iran, a list): never leave the pre-paint room open.
      if (!isLoading) document.documentElement.removeAttribute(LANDING_HTML_ATTR);
      return;
    }
    // A shared link with ?dr56=1 (or 0) turns the preview on (off) for this browser, also on a client-side visit.
    applyPreviewParam();
    const decided = landingVariant({
      terminalId: getCookie('terminal_id') as string | undefined,
      percent: parseLandingPercent(publicRuntimeConfig?.SEARCH_LANDING_V0_PERCENT),
      isApp: isPWA() || isNativeWebView(),
      preview: isLandingPreview(getCookie(LANDING_PREVIEW_COOKIE)),
    });
    // The pre-paint script opened the slot already; this keeps it right after a client-side visit or
    // if the two ever disagree (a hidden slot is better than empty room).
    document.documentElement.toggleAttribute(LANDING_HTML_ATTR, decided === 'v0' || decided === 'preview');
    setArm(decided);
  }, [eligiblePage, isLoading]);
  return eligiblePage ? arm : undefined;
};

/** A coarse (touch) pointer; unknown (no matchMedia) counts as yes, so nothing is hidden on a guess. */
export const hasTouchLocation = () =>
  typeof window === 'undefined' || typeof window.matchMedia !== 'function' || window.matchMedia('(pointer: coarse)').matches;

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
  const { eligiblePage, isLoading, isConsult, citySlug, template, cityName, categories } = useLandingContext();
  const arm = useLandingArm(eligiblePage, isLoading);
  const router = useRouter();
  const geoPending = useRef(false);
  const [geoState, setGeoState] = useState<'idle' | 'wait' | 'denied' | 'failed'>('idle');
  const setCity = useSearchStore(state => state.setCity);
  const setGeoLocation = useSearchStore(state => state.setGeoLocation);
  // The key goes null while the same landing reloads (isLoading) and React StrictMode runs effects
  // twice in dev: the ref keeps it to one landing_view per landing.
  const sent = useRef<string | null>(null);

  const actions = isConsult ? consultQuickActions : presenceQuickActions;
  const symptoms = isConsult ? consultSymptoms : presenceSymptoms;
  const blocks = landingBlocks(isConsult);
  const viewKey = arm ? `${arm}:${citySlug}:${isConsult}` : null;
  const cta = currentCtaStyle(arm);

  useEffect(() => {
    if (!viewKey || sent.current === viewKey) return;
    sent.current = viewKey;
    track('landing_view', {
      variant: arm,
      template,
      city: citySlug,
      turn_type: isConsult ? 'consult' : null,
      blocks: arm === 'control' ? [] : blocks,
      ...(arm === 'control' ? {} : { cta }),
    });
  }, [viewKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useBackReport(arm === 'v0' || arm === 'preview');

  if (arm !== 'v0' && arm !== 'preview') return null;
  const ctx: LandingCtx = { variant: arm, template, city: citySlug, cta };

  const base = `/s/${citySlug}/`;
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
      ? landingUrl(`${base}exp-${sp.slug}/`, consultParams, 'specialties', i + 1)
      : landingUrl(base, { text: sp.text, ...consultParams }, 'specialties', i + 1),
    icon: sp.icon,
  }));
  // The specialties people ask for most (by search volume), right under the symptoms (owner, 2026-10-30): icon tiles
  // in a sideways strip, the whole list in «مشاهده همه».
  const specialtiesBox = (
    <Impression ctx={ctx} blockId="specialties" position={blockPosition(isConsult, 'specialties')}>
      <ItemsBox
        title={SPECIALTIES_TITLE}
        items={specialtyItems}
        kind="tiles"
        visible={SPECIALTIES_VISIBLE}
        testId="landing-specialties"
        onItem={clickOf('specialties', 'specialty')}
        onOpenAll={expandOf('specialties')}
      />
    </Impression>
  );
  // Three boxes, each its own group, after the doctor rows (owner, 2026-10-29: tabs hid two of the three, and about
  // 60 chips came before the first doctor).
  const servicesBoxes = isConsult ? null : (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
      {serviceGroups.map(group => (
        <Impression
          key={group.id}
          ctx={ctx}
          blockId={`services_${group.id}`}
          position={blockPosition(isConsult, `services_${group.id}`)}
          className="h-full min-w-0"
        >
          <ItemsBox
            title={group.label}
            items={group.items.map((service, i) => ({
              id: service,
              label: service,
              href: landingUrl(base, { text: service }, `services_${group.id}`, i + 1),
            }))}
            kind="chips"
            testId={`landing-services-${group.id}`}
            className="h-full"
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

  return (
    // Keyed on the landing so the impression observers restart with the right ctx when the visitor
    // moves between the in-person and online landings (the component itself stays mounted).
    // md:px-4: the page container has no side padding from md up, so at a 1280px window the boxes touched both
    // edges and the strips' arrows stuck out 12px into a sideways page scroll (live 2026-10-29).
    <div key={viewKey} className="flex flex-col w-full space-y-4 md:px-4" data-testid="landing-v0">
      <Impression ctx={ctx} blockId="quick_actions" position={blockPosition(isConsult, 'quick_actions')}>
        <div className="flex space-s-1 pb-1 md:space-s-3">
          {actions.map((action, i) => {
            const Icon = ICONS[action.icon];
            // A desktop browser places itself by network, often a city off (owner, 2026-10-29: «در دسکتاپ کاربردی
            // نیست»): «نزدیک من» only where a finger is the pointer, i.e. a phone or tablet with its own location.
            if (action.geo && !hasTouchLocation()) return null;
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
                  className="flex flex-col items-center flex-1 min-w-0 space-y-1 text-center md:flex-none md:w-[4.5rem]"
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
                className="flex flex-col items-center flex-1 min-w-0 space-y-1 text-center md:flex-none md:w-[4.5rem]"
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

      {/* True claims only, right under the quick actions (owner, 2026-10-31); online only (landingContent TRUST_ONLINE) */}
      {isConsult && <TrustLine isConsult={isConsult} ctx={ctx} />}

      <Impression ctx={ctx} blockId="symptom" position={blockPosition(isConsult, 'symptom')}>
        <ItemsBox
          title={SYMPTOM_TITLE}
          items={symptomItems}
          kind="chips"
          visible={SYMPTOM_STRIP}
          testId="landing-symptoms"
          className="!bg-primary/5 !shadow-none"
          chipClass="!bg-white !text-slate-700"
          onItem={clickOf('symptom', 'symptom')}
          onOpenAll={expandOf('symptom')}
        />
      </Impression>

      {specialtiesBox}

      <LandingRows
        citySlug={citySlug}
        cityName={cityName}
        isConsult={isConsult}
        categories={categories}
        ctx={ctx}
        services={servicesBoxes}
      />
    </div>
  );
};

/** The only banner on the page: doctor sign-up, at the very bottom. */
export const LandingV0Bottom = () => {
  const { eligiblePage, isLoading, citySlug, template } = useLandingContext();
  const arm = useLandingArm(eligiblePage, isLoading);
  if (arm !== 'v0' && arm !== 'preview') return null;
  const ctx: LandingCtx = { variant: arm, template, city: citySlug, cta: currentCtaStyle(arm) };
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
