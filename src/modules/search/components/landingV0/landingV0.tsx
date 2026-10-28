import Card from '@/common/components/atom/card';
import Chips from '@/common/components/atom/chips';
import { Tab, Tabs } from '@/common/components/atom/tabs';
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
  QuickActionIcon,
  serviceTabs,
  SERVICES_SUBTITLE,
  SERVICES_TITLE,
  SYMPTOM_TITLE,
  SYMPTOM_VISIBLE,
} from './landingContent';
import { LandingRows } from './landingRows';
import { Impression, LandingCtx, track } from './landingTrack';
import { LANDING_HTML_ATTR } from './landingSlot';
import { isLandingHost, isLandingPreview, LANDING_PREVIEW_COOKIE, LandingArm, landingUrl, landingVariant, parseLandingPercent } from './landingVariant';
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
  const cityName = String(searchCity?.name ?? '');
  const categories = ((result ?? []) as unknown as { type?: string; title?: string; url?: string; count?: number }[]).filter(
    r => r?.type === 'group_expertise',
  );
  return { eligiblePage, isLoading, isConsult, citySlug: citySlug as string, template, cityName, categories };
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
  const [symptomsOpen, setSymptomsOpen] = useState(false);
  const [serviceTab, setServiceTab] = useState<string>(serviceTabs[0].id);
  // The key goes null while the same landing reloads (isLoading) and React StrictMode runs effects
  // twice in dev: the ref keeps it to one landing_view per landing.
  const sent = useRef<string | null>(null);

  const actions = isConsult ? consultQuickActions : presenceQuickActions;
  const symptoms = isConsult ? consultSymptoms : presenceSymptoms;
  const blocks = landingBlocks(isConsult);
  const viewKey = arm ? `${arm}:${citySlug}:${isConsult}` : null;

  useEffect(() => {
    if (!viewKey || sent.current === viewKey) return;
    sent.current = viewKey;
    track('landing_view', {
      variant: arm,
      template,
      city: citySlug,
      turn_type: isConsult ? 'consult' : null,
      blocks: arm === 'control' ? [] : blocks,
    });
  }, [viewKey]); // eslint-disable-line react-hooks/exhaustive-deps

  if (arm !== 'v0' && arm !== 'preview') return null;
  const ctx: LandingCtx = { variant: arm, template, city: citySlug };

  const base = `/s/${citySlug}/`;
  const consultParams: Record<string, string> = isConsult ? { turn_type: 'consult' } : {};
  const shownSymptoms = symptomsOpen ? symptoms : symptoms.slice(0, SYMPTOM_VISIBLE);

  return (
    // Keyed on the landing so the impression observers restart with the right ctx when the visitor
    // moves between the in-person and online landings (the component itself stays mounted).
    <div key={viewKey} className="flex flex-col w-full space-y-4" data-testid="landing-v0">
      <Impression ctx={ctx} blockId="quick_actions" position={blockPosition(isConsult, 'quick_actions')}>
        <div className="flex space-s-1 pb-1 md:space-s-3">
          {actions.map((action, i) => {
            const Icon = ICONS[action.icon];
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
                if (typeof navigator === 'undefined' || !navigator.geolocation) return geo('no_api');
                if (geoPending.current) return;
                geoPending.current = true;
                const from = window.location.pathname + window.location.search;
                navigator.geolocation.getCurrentPosition(
                  position => {
                    geoPending.current = false;
                    // The visitor may have moved on while the browser asked: never pull them back.
                    if (window.location.pathname + window.location.search !== from) return geo('stale');
                    geo('ok');
                    const href = landingUrl(
                      base,
                      { lat: String(position.coords.latitude), lon: String(position.coords.longitude) },
                      'quick_actions',
                      i + 1,
                    );
                    router.push(href, undefined, { shallow: true, scroll: true });
                  },
                  error => {
                    geoPending.current = false;
                    geo(({ 1: 'denied', 2: 'unavailable', 3: 'timeout' } as Record<number, string>)[error?.code] ?? 'error');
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
                    {action.label}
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
                <span
                  className={`flex items-center justify-center w-12 h-12 rounded-xl ${
                    i === 0 ? 'bg-primary text-white' : 'bg-primary/10 text-primary'
                  }`}
                >
                  <Icon className="w-6 h-6" />
                </span>
                <Text fontSize="xs" fontWeight="semiBold">
                  {action.label}
                </Text>
              </LandingLink>
            );
          })}
        </div>
      </Impression>

      <Impression ctx={ctx} blockId="symptom" position={blockPosition(isConsult, 'symptom')}>
        <Card className="space-y-3 !bg-primary/5 !shadow-none">
          <Text as="h2" fontSize="sm" fontWeight="bold">
            {SYMPTOM_TITLE}
          </Text>
          <div className="flex flex-wrap gap-2">
            {shownSymptoms.map((symptom, i) => (
              <LandingLink
                ctx={ctx}
                key={symptom}
                href={landingUrl(base, { text: symptom, ...consultParams }, 'symptom', i + 1)}
                block="symptom"
                itemType="symptom"
                itemId={symptom}
                position={i + 1}
              >
                <Chips className="!bg-white !text-slate-700">{symptom}</Chips>
              </LandingLink>
            ))}
            {symptoms.length > SYMPTOM_VISIBLE && (
              <Chips className="!bg-white !text-primary" onClick={() => setSymptomsOpen(open => !open)}>
                {symptomsOpen ? 'کمتر' : `بیشتر (${(symptoms.length - SYMPTOM_VISIBLE).toLocaleString('fa-IR')})`}
              </Chips>
            )}
          </div>
        </Card>
      </Impression>

      {!isConsult && (
        <Impression ctx={ctx} blockId="services" position={blockPosition(isConsult, 'services')}>
          <Card className="space-y-2">
            <div className="flex flex-col">
              <Text as="h2" fontSize="sm" fontWeight="bold">
                {SERVICES_TITLE}
              </Text>
              <Text fontSize="xs" className="text-slate-500">
                {SERVICES_SUBTITLE}
              </Text>
            </div>
            <Tabs value={serviceTab} onChange={value => setServiceTab(String(value))} className="border-b border-slate-100">
              {serviceTabs.map(tab => (
                <Tab key={tab.id} value={tab.id} label={tab.label} />
              ))}
            </Tabs>
            <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
              {(serviceTabs.find(tab => tab.id === serviceTab) ?? serviceTabs[0]).items.map((service, i) => (
                <LandingLink
                  ctx={ctx}
                  key={service}
                  href={landingUrl(base, { text: service }, `services_${serviceTab}`, i + 1)}
                  block="services"
                  extra={{ tab: serviceTab }}
                  itemType="service"
                  itemId={service}
                  position={i + 1}
                  className="px-3 py-2 text-sm border rounded-lg border-slate-100 hover:text-primary"
                >
                  {service}
                </LandingLink>
              ))}
            </div>
          </Card>
        </Impression>
      )}

      <LandingRows citySlug={citySlug} cityName={cityName} isConsult={isConsult} categories={categories} ctx={ctx} />
    </div>
  );
};

/** The only banner on the page: doctor sign-up, at the very bottom. */
export const LandingV0Bottom = () => {
  const { eligiblePage, isLoading, citySlug, template } = useLandingContext();
  const arm = useLandingArm(eligiblePage, isLoading);
  if (arm !== 'v0' && arm !== 'preview') return null;
  const ctx: LandingCtx = { variant: arm, template, city: citySlug };
  const href = landingUrl(DOCTOR_SIGNUP.url, {}, 'doctor_signup', 1);
  return (
    <Impression key={`${template}:${citySlug}`} ctx={ctx} blockId="doctor_signup" position={99}>
      <Card className="!bg-slate-800 space-y-2">
        <Text fontWeight="bold" className="text-white">
          {DOCTOR_SIGNUP.title}
        </Text>
        <Text fontSize="sm" className="text-slate-200">
          {DOCTOR_SIGNUP.text}
        </Text>
        <a
          href={href}
          target="_blank"
          rel="noreferrer"
          className="self-start px-4 py-1.5 text-sm font-bold bg-white rounded-lg text-slate-800"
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
