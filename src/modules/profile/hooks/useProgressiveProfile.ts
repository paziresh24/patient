import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import { useFeatureValue } from '@growthbook/growthbook-react';
import useCustomize from '@/common/hooks/useCustomize';
import { newApiFeatureFlaggingCondition } from '@/common/helper/newApiFeatureFlaggingCondition';
import { validateDoctorSlug, type DoctorSlugResponse } from '@/common/apis/services/doctor/validateDoctorSlug';
import { getProfile } from '@/modules/profile/functions/getProfileData';
import {
  resolveDoctorProfileSlugNavigation,
  shouldLookupFullProfileForSlug,
  type DoctorSlugNavigation,
  type FullProfileLookup,
} from '@/modules/profile/utils/resolveDoctorProfileSlugNavigation';
import { assembleProfile, type AggregatorOptions } from '@/modules/profile/functions/assembleProfile';
import * as P from '@/modules/profile/functions/profilePieces';
import { getProfileSeedFromSearch, type ProfileSeed } from '@/modules/profile/utils/profileSeedFromSearch';
import { reportSlugNavigation, reportSlugValidationError } from '@/modules/profile/utils/reportSlugNavigation';

export type ProgressiveProfile = {
  props: Record<string, any>;
  pieces: P.ProfilePieces;
  seed: ProfileSeed | null;
  /** every applicable piece settled */
  complete: boolean;
  /** slug not found / header data failed with no seed */
  fatal: { statusCode: number } | null;
};

type SlugResult = {
  navigation: DoctorSlugNavigation;
  slugValidation: DoctorSlugResponse | null;
  validationError?: unknown;
};

const BASE_OPTIONS: AggregatorOptions = {
  useNewDoctorFullNameAPI: true,
  useNewDoctorExpertiseAPI: true,
  useNewDoctorImageAPI: true,
  useNewDoctorBiographyAPI: true,
  useNewDoctorCentersAPI: true,
  useNewDoctorGalleryAPI: true,
  // PROFILE_API is SSR-only (private LAN). Browser always uses legacy.
  useProfileMicroservice: false,
};
const Q = { staleTime: 60_000, retry: 1, refetchOnWindowFocus: false } as const;
const EMPTY_WIDGETS = { widgets: [], widgetsData: {} };

/** react-query v4 rejects `undefined` data; a fetcher resolving `undefined` is a settled `null`. */
const nn =
  <T,>(fn: () => Promise<T>) =>
  async (): Promise<T | null> =>
    (await fn()) ?? null;

type R = Pick<UseQueryResult<any>, 'isSuccess' | 'isError' | 'data'>;
/** success → data, error → `onError`, still loading/disabled → `undefined` (pending). */
function settledValue(r: R, onError: any = null) {
  return r.isSuccess ? r.data : r.isError ? onError : undefined;
}
const isSettled = (r: R) => r.isSuccess || r.isError;

/** Client slug resolution — same steps as the aggregator (validate → maybe full-profile → resolve). */
async function resolveSlug(slug: string, university: string | undefined): Promise<SlugResult> {
  let slugValidation: DoctorSlugResponse;
  try {
    slugValidation = await validateDoctorSlug(slug);
  } catch (validationError) {
    console.error('Error validating doctor slug:', validationError);
    return {
      navigation: { type: 'render', validatedSlug: slug, slugInfo: null, fullProfileData: null },
      slugValidation: null,
      validationError: validationError ?? 'unknown',
    };
  }
  let fullProfile: FullProfileLookup = null;
  if (shouldLookupFullProfileForSlug(slug, slugValidation)) {
    try {
      const r = await getProfile({ slug, university, isServer: false });
      fullProfile = { data: r.fullProfileData ?? null, redirect: r.redirect };
    } catch {
      fullProfile = null;
    }
  }
  return { navigation: resolveDoctorProfileSlugNavigation({ slug, slugValidation, fullProfile }), slugValidation };
}

export function useProgressiveProfile(slug: string, enabled: boolean): ProgressiveProfile {
  const qc = useQueryClient();
  const university = useCustomize(s => s.customize?.partnerKey) || undefined;
  const chips = useFeatureValue<{ slugs?: string[] }>('profile.expertise-chips-like-search', { slugs: [] });
  const fetchTags = newApiFeatureFlaggingCondition(chips?.slugs ?? [], slug);
  const [seed] = useState<ProfileSeed | null>(() => (enabled ? getProfileSeedFromSearch(qc, slug) : null));
  const options: AggregatorOptions = { ...BASE_OPTIONS, fetchExpertiseKeywordTags: fetchTags };
  const key = (piece: string, ...deps: unknown[]) => ['profilePiece', piece, slug, university ?? null, ...deps];
  const opts = (on: boolean) => ({ ...Q, enabled: enabled && on });

  // ---- Tier A: all at once, no dependencies ----
  const nav = useQuery(key('slug'), () => resolveSlug(slug, university), opts(true));
  const name = useQuery(key('name'), nn(() => P.fetchFullName(slug)), opts(true));
  const expertise = useQuery(key('expertise'), nn(() => P.fetchExpertise(slug)), opts(true));
  const image = useQuery(key('image'), nn(() => P.fetchImage(slug)), opts(true));
  const bio = useQuery(key('bio'), nn(() => P.fetchBiography(slug)), opts(true));
  const centers = useQuery(key('centers'), nn(() => P.fetchCenters(slug, university)), opts(true));
  const gallery = useQuery(key('gallery'), nn(() => P.fetchGallery(slug, university)), opts(true));
  const rate = useQuery(key('rate'), nn(() => P.fetchRateDetails(slug)), opts(true));
  const waiting = useQuery(key('waiting'), nn(() => P.fetchWaitingTime(slug)), opts(true));
  const pageView = useQuery(key('pv'), nn(() => P.fetchPageView(slug)), opts(!university));

  // ---- Tier B: dependency gated ----
  const navigation = nav.data?.navigation;
  const render = navigation?.type === 'render' ? navigation : null;
  const validatedSlug = render?.validatedSlug ?? slug;
  // Pending until slug resolution settles on "render" (redirect / notFound never render pieces).
  const slugInfo = render ? render.slugInfo ?? null : undefined;
  const hideRates = !!(rate.data as any)?.hide_rates;
  const reviewsOn = rate.isSuccess && !!rate.data && !hideRates;

  const reviews = useQuery(key('reviews'), nn(() => P.fetchReviews(slug)), opts(reviewsOn));
  const code = useQuery(key('code', validatedSlug), nn(() => P.fetchMedicalCode(validatedSlug, slugInfo)), opts(!!render));
  const risman = useQuery(key('risman', slugInfo?.owner_id ?? null, slugInfo?.server_id ?? null), nn(() => P.fetchRisman(slugInfo)), opts(!!render));

  const partial: P.ProfilePieces = {
    validatedSlug,
    slugInfo,
    fullProfile: render ? render.fullProfileData ?? null : undefined,
    rateDetails: settledValue(rate),
    // rejected reviews → {} (legacy); hidden rates / no rate details → null
    reviews: rate.isSuccess && !reviewsOn ? null : rate.isError ? null : settledValue(reviews, {}),
    waitingTime: settledValue(waiting, []),
    risman: settledValue(risman),
    fullName: settledValue(name),
    expertise: settledValue(expertise),
    image: settledValue(image),
    biography: settledValue(bio),
    medicalCode: settledValue(code, ''),
    centers: settledValue(centers),
    gallery: settledValue(gallery),
    pageView: university ? null : settledValue(pageView),
    samanAvailability: null,
  };

  const consult = partial.centers !== undefined ? P.findConsultCenter(partial) : undefined;
  const online = useQuery(key('online'), () => P.fetchOnlineServices(slug), opts(!!consult));
  const tagsReady = fetchTags && partial.fullName !== undefined && partial.centers !== undefined;
  const tags = useQuery(key('tags'), nn(() => P.fetchKeywordTags(slug, partial.fullName, partial.centers ?? null)), opts(tagsReady));
  const linksReady = partial.centers !== undefined && partial.expertise !== undefined && partial.fullProfile !== undefined;
  const relatedLinks = useMemo(
    () => (linksReady ? P.resolveRelatedSpecialityLinks(partial) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [linksReady, partial.centers, partial.expertise, partial.fullProfile],
  );
  const links = useQuery(key('links', relatedLinks.join('|')), nn(() => P.fetchInternalLinks(relatedLinks)), opts(linksReady));

  // DrProfile user lookup only when slugInfo carries no user_id (as the aggregator).
  const userOn = !university && !!render && !slugInfo?.user_id;
  const user = useQuery(key('user'), nn(() => P.fetchUserData(slug)), opts(userOn));
  const userData = university || (render && slugInfo?.user_id) ? null : isSettled(user) ? user.data ?? null : undefined;

  const pieces: P.ProfilePieces = {
    ...partial,
    onlineServices:
      partial.centers === undefined ? undefined : !consult ? null : online.isSuccess ? online.data.services : online.isError ? null : undefined,
    onlineChannels: partial.centers === undefined ? undefined : !consult ? [] : online.isSuccess ? online.data.channels : online.isError ? [] : undefined,
    keywordTags: !fetchTags ? [] : settledValue(tags, []) ?? (isSettled(tags) ? [] : undefined),
    internalLinks: settledValue(links),
    userData,
  };

  const queries = [nav, name, expertise, image, bio, centers, gallery, rate, waiting, pageView, reviews, code, risman, online, tags, links, user];
  const baseDeps = [university, fetchTags, slug, ...queries.flatMap(r => [r.data, r.status, r.fetchStatus])];

  // Pre-assembly: information/centers as the aggregator had them before below-the-fold fetches.
  const pre = useMemo(
    () => assembleProfile(pieces, { university, isServer: false, options }).props,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    baseDeps,
  );

  // User id: effective userData → slugInfo.user_id → information.user_id (aggregator's chain).
  const headerSettled = (['fullName', 'expertise', 'image', 'biography', 'centers'] as const).every(k => pieces[k] !== undefined);
  const belowOn = !university && !!render && userData !== undefined && headerSettled;
  const userId = belowOn
    ? P.resolveEffectiveUserData(pieces)?.user_id ?? slugInfo?.user_id ?? pre.information?.user_id
    : undefined;
  const widgets = useQuery(
    key('widgets', userId ?? null, pre.information?.id ?? null),
    () => P.fetchWidgets(pre.information, P.resolveEffectiveUserData(pieces) ?? { user_id: userId }),
    opts(belowOn),
  );
  const biko = useQuery(key('biko', userId ?? null), nn(() => P.fetchBikoInsurance(userId)), opts(belowOn));
  const facilities = useQuery(key('fac', userId ?? null), nn(() => P.fetchCenterFacilities(userId, pre.centers)), opts(belowOn));

  if (university) {
    Object.assign(pieces, { widgets: EMPTY_WIDGETS, bikoInsurance: null, centerFacilities: {} });
  } else {
    Object.assign(pieces, {
      widgets: settledValue(widgets, EMPTY_WIDGETS),
      bikoInsurance: settledValue(biko),
      centerFacilities: settledValue(facilities, {}),
    });
  }

  // Redirect / 404 — the aggregator's client behaviour. Events once per navigation result
  // (ref guards effect re-runs and StrictMode double effects).
  const reported = useRef<{ slug: string; result: SlugResult } | null>(null);
  const slugResult = nav.data;
  useEffect(() => {
    if (!slugResult) return;
    if (reported.current?.slug === slug && reported.current.result === slugResult) return;
    reported.current = { slug, result: slugResult };
    if (slugResult.slugValidation) {
      reportSlugNavigation(slug, slugResult.navigation, false, slugResult.slugValidation);
    } else if (slugResult.validationError !== undefined) {
      reportSlugValidationError(slug, slugResult.validationError, false);
    }
    if (slugResult.navigation.type === 'redirect') location.replace(encodeURI(slugResult.navigation.destination));
  }, [slug, slugResult]);

  const props = useMemo(
    () => assembleProfile(pieces, { university, isServer: false, options }).props,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [...baseDeps, ...[widgets, biko, facilities].flatMap(r => [r.data, r.status, r.fetchStatus])],
  );

  const complete = Object.values(pieces).every(v => v !== undefined);
  const headFailed = name.isError && image.isError && expertise.isError;
  const fatal = navigation?.type === 'notFound' ? { statusCode: 404 } : headFailed && !seed ? { statusCode: 500 } : null;
  return { props, pieces, seed, complete, fatal };
}
