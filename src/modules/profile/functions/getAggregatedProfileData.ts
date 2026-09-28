import { ServerStateKeysEnum } from '@/common/apis/serverStateKeysEnum';
import { getDoctorBiography } from '@/common/apis/services/doctor/getDoctorBiography';
import { validateDoctorSlug } from '@/common/apis/services/doctor/validateDoctorSlug';
import { samanDoctorAvailabilityStatus } from '@/common/apis/services/booking/samanDoctorAvailabilityStatus';
import { splunkInstance } from '@/common/services/splunk';
import { QueryClient } from '@tanstack/react-query';
import { isProfileMicroserviceEnabledForSlug } from '@/modules/profile/utils/profileApiSourceBySlugFlag';
import { isDoctorProfileSelfRedirect } from '@/modules/profile/utils/isDoctorProfileSelfRedirect';
import { getProfile } from './getProfileData';
import {
  resolveDoctorProfileSlugNavigation,
  shouldLookupFullProfileForSlug,
  type FullProfileLookup,
} from '@/modules/profile/utils/resolveDoctorProfileSlugNavigation';
import { assembleProfile } from './assembleProfile';
import {
  ProfilePieces,
  fetchCenters,
  fetchExpertise,
  fetchFullName,
  fetchGallery,
  fetchImage,
  fetchInternalLinks,
  fetchKeywordTags,
  fetchMedicalCode,
  fetchOnlineServices,
  fetchPageView,
  fetchRateDetails,
  fetchReviews,
  fetchRisman,
  fetchUserData,
  fetchWaitingTime,
  fetchWidgets,
  fetchBikoInsurance,
  fetchCenterFacilities,
  findConsultCenter,
  resolveEffectiveUserData,
  resolveNameParts,
  resolveRelatedSpecialityLinks,
} from './profilePieces';

// ================= Main Aggregator Function =================

export async function getAggregatedProfileData(
  slug: string,
  university: string | undefined,
  isServer: boolean,
  options?: {
    useNewDoctorFullNameAPI?: boolean;
    useNewDoctorExpertiseAPI?: boolean;
    useNewDoctorImageAPI?: boolean;
    useNewDoctorBiographyAPI?: boolean;
    useNewDoctorCentersAPI?: boolean;
    useNewDoctorGalleryAPI?: boolean;
    prefetchSamanAvailability?: boolean;
    /** Explicit SSR decision: true = microservice, false = legacy, undefined = resolve (CSR). */
    useProfileMicroservice?: boolean;
    fetchExpertiseKeywordTags?: boolean;
  },
) {
  // Only allowlisted slugs leave legacy. Callers should pass an explicit boolean
  // (SSR from GrowthBook, CSR from useFeatureValue) so this module stays client-safe.
  let useMicroservice = false;
  if (options?.useProfileMicroservice === true) {
    useMicroservice = true;
  } else if (options?.useProfileMicroservice === false) {
    useMicroservice = false;
  } else {
    // Fallback: env allowlist only (no GrowthBook / no node:crypto in this graph).
    useMicroservice = isProfileMicroserviceEnabledForSlug(slug);
  }

  if (useMicroservice) {
    try {
      const { getAggregatedProfileDataFromMicroservice } = await import('./getAggregatedProfileDataFromMicroservice');
      const microserviceResult = await getAggregatedProfileDataFromMicroservice(slug, university, isServer, options);
      // If MS explicitly returns notFound: sticky SSR must not become legacy.
      if (microserviceResult && typeof microserviceResult === 'object' && 'notFound' in microserviceResult && (microserviceResult as { notFound?: boolean }).notFound) {
        if (options?.useProfileMicroservice === true) {
          const err = new Error('Profile not found in microservice') as Error & { status?: number };
          err.status = 404;
          throw err;
        }
        console.warn('[profile] microservice profile missing; falling back to legacy', { slug });
      } else {
        return microserviceResult;
      }
    } catch (error) {
      // Allowlisted doctors must not silently become full-legacy (ops/managers see coin-flip).
      // Caller asked for MS explicitly — surface the failure instead of swapping backends.
      if (options?.useProfileMicroservice === true) {
        const status = (error as any)?.response?.status ?? (error as any)?.status;
        console.error('[profile] microservice aggregation failed; NOT falling back to legacy (allowlist sticky)', {
          slug,
          status,
          message: error instanceof Error ? error.message : String(error),
        });
        throw error;
      }
      const status = (error as any)?.response?.status ?? (error as any)?.status;
      console.error('[profile] microservice aggregation failed; falling back to legacy', {
        slug,
        status,
        message: error instanceof Error ? error.message : String(error),
        hint:
          status === 401
            ? 'Bearer rejected. For test use API_AUTH_DRIVER=static on profiles-api (token=test|write|admin), or create a db API key.'
            : status === 404
              ? 'Slug not in profiles-api DB; using legacy full-profile.'
              : undefined,
      });
    }
  }

  const queryClient = new QueryClient();

  let slugInfo = null;
  let validatedSlug = slug;
  let skipFullProfile = false;
  let fullProfileData: Record<string, any> | null = null;

  // Validate slug first — self-redirect slugs must not wait on full-profile (slow + bad merge).
  const slugValidationResult = await Promise.resolve(validateDoctorSlug(slug)).then(
    value => ({ status: 'fulfilled' as const, value }),
    reason => ({ status: 'rejected' as const, reason }),
  );

  const applySlugRedirect = (destination: string, statusCode: number) => {
    if (isServer) {
      return {
        redirect: {
          statusCode,
          destination: encodeURI(destination),
        },
        props: {},
      };
    }
    return location.replace(encodeURI(destination));
  };

  const lookupFullProfile = async (): Promise<FullProfileLookup> => {
    try {
      const result = await getProfile({ slug, university, isServer });
      return {
        data: result.fullProfileData ?? null,
        redirect: result.redirect,
      };
    } catch {
      return null;
    }
  };

  // Handle slug validation result first (this handles redirects and errors)
  if (slugValidationResult.status === 'fulfilled') {
    const result = slugValidationResult.value;
    let fullProfile: FullProfileLookup = null;
    if (shouldLookupFullProfileForSlug(slug, result)) {
      fullProfile = await lookupFullProfile();
    }

    const navigation = resolveDoctorProfileSlugNavigation({
      slug,
      slugValidation: result,
      fullProfile,
    });

    if (navigation.type === 'redirect') {
      splunkInstance('doctor-profile').sendEvent({
        group: 'doctor_slug_redirect',
        type: navigation.reason === 'full_profile' ? 'full_profile_alias' : 'slug_validation_alias',
        event: {
          original_slug: slug,
          redirect_route: navigation.destination,
          redirect_status_code: navigation.statusCode,
          reason: navigation.reason,
          isServer: isServer,
          timestamp: new Date().toISOString(),
        },
      });
      return applySlugRedirect(navigation.destination, navigation.statusCode);
    }

    if (navigation.type === 'notFound') {
      splunkInstance('doctor-profile').sendEvent({
        group: 'doctor_profile_404',
        type: 'page_not_found',
        event: {
          original_slug: slug,
          error_message: 'error' in result ? result.error : 'Slug not found',
          isServer: isServer,
          timestamp: new Date().toISOString(),
        },
      });

      if (isServer) {
        return {
          notFound: true,
        };
      }
      throw new Error('error' in result ? result.error : 'Slug not found');
    }

    slugInfo = navigation.slugInfo;
    validatedSlug = navigation.validatedSlug;
    fullProfileData = navigation.fullProfileData;
    if ('redirect' in result && isDoctorProfileSelfRedirect(slug, result.redirect.route)) {
      skipFullProfile = true;
      splunkInstance('doctor-profile').sendEvent({
        group: 'doctor_slug_self_redirect_ignored',
        type: 'self_redirect_ignored',
        event: {
          original_slug: slug,
          redirect_route: result.redirect.route,
          isServer: isServer,
          timestamp: new Date().toISOString(),
        },
      });
    } else if (navigation.slugInfo) {
      splunkInstance('doctor-profile').sendEvent({
        group: 'profile_slug_validation_primary',
        type: 'slug_validation_primary_success',
        event: {
          original_slug: slug,
          validated_slug: validatedSlug,
          doctor_id: navigation.slugInfo.id,
          user_id: navigation.slugInfo.user_id,
          isServer: isServer,
          timestamp: new Date().toISOString(),
        },
      });
    }
  } else {
    console.error('Error validating doctor slug:', slugValidationResult.reason);
    splunkInstance('doctor-profile').sendEvent({
      group: 'profile_slug_validation_error',
      type: 'slug_validation_error',
      event: {
        original_slug: slug,
        error_message:
          slugValidationResult.reason instanceof Error ? slugValidationResult.reason.message : String(slugValidationResult.reason),
        isServer: isServer,
        timestamp: new Date().toISOString(),
      },
    });
    slugInfo = null;
    validatedSlug = slug;
  }


  const pieces: ProfilePieces = { slugInfo, validatedSlug, fullProfile: fullProfileData };
  const o = options ?? {};

  pieces.rateDetails = await fetchRateDetails(validatedSlug);
  const shouldFetchReviews = !!pieces.rateDetails && !pieces.rateDetails.hide_rates;

  // Phase 1: fetch content APIs in parallel (centers/expertise needed for SEO links)
  const contentCalls = [
    shouldFetchReviews
      ? queryClient.fetchQuery([ServerStateKeysEnum.Feedbacks, { slug: validatedSlug, sort: 'default_order' }], () =>
          fetchReviews(validatedSlug),
        )
      : Promise.resolve(null),
    fetchWaitingTime(validatedSlug),
    fetchRisman(slugInfo),
    o.useNewDoctorFullNameAPI ? fetchFullName(validatedSlug) : Promise.resolve(null),
    o.useNewDoctorExpertiseAPI ? fetchExpertise(validatedSlug) : Promise.resolve(null),
    o.useNewDoctorImageAPI ? fetchImage(validatedSlug) : Promise.resolve(null),
    o.useNewDoctorBiographyAPI ? getDoctorBiography(validatedSlug) : Promise.resolve(null),
    fetchMedicalCode(validatedSlug, slugInfo),
    o.useNewDoctorCentersAPI ? fetchCenters(validatedSlug, university) : Promise.resolve(null),
  ] as const;

  const samanAvailabilityPromise =
    isServer && o.prefetchSamanAvailability
      ? queryClient
          .fetchQuery([ServerStateKeysEnum.SamanDoctorAvailabilityStatus, validatedSlug], () =>
            samanDoctorAvailabilityStatus(validatedSlug),
          )
          .catch(error => {
            console.error('Error prefetching Saman availability status:', error);
            return null;
          })
      : Promise.resolve(null);

  const [[reviews, waiting, risman, fullName, expertise, image, biography, medicalCode, centers], samanAvailability] =
    await Promise.all([Promise.allSettled(contentCalls), samanAvailabilityPromise]);

  const v = <T,>(r: PromiseSettledResult<T>, fallback: any = null) => (r.status === 'fulfilled' ? r.value : fallback);
  Object.assign(pieces, {
    reviews: v(reviews, {}), // rejected reviews → {} (legacy value); hidden rates → null
    waitingTime: v(waiting, []),
    risman: v(risman),
    fullName: v(fullName),
    expertise: v(expertise),
    image: v(image),
    medicalCode: v(medicalCode, ''),
    centers: v(centers),
    samanAvailability,
  });

  // Parallel fan-out to drprofile can drop biography on prod (timeout/connection reset) while
  // image/expertise succeed. If bio is still empty, do one dedicated follow-up outside the pool.
  const bio: any = v(biography);
  pieces.biography =
    o.useNewDoctorBiographyAPI && !(typeof bio?.biography === 'string' && bio.biography.trim().length > 0)
      ? await getDoctorBiography(validatedSlug)
      : bio;

  pieces.keywordTags = o.fetchExpertiseKeywordTags
    ? await fetchKeywordTags(validatedSlug, pieces.fullName, pieces.centers ?? null)
    : [];
  pieces.gallery = o.useNewDoctorGalleryAPI ? await fetchGallery(validatedSlug, university) : null;
  pieces.pageView = university ? null : await fetchPageView(validatedSlug);

  // Log to Splunk if fullname values were null
  const doctorFullName = pieces.fullName;
  if (o.useNewDoctorFullNameAPI && doctorFullName && (doctorFullName.name === null || doctorFullName.family === null)) {
    const { finalName, finalFamily } = resolveNameParts(pieces);
    splunkInstance('doctor-profile').sendEvent({
      group: 'doctor_fullname_null_values',
      type: 'api_null_values',
      event: {
        slug: validatedSlug,
        name_value: doctorFullName.name,
        family_value: doctorFullName.family,
        final_name: finalName,
        final_family: finalFamily,
        timestamp: new Date().toISOString(),
      },
    });
  }

  // full-profile service ids (5532) can be stale; always hydrate online visit from drprofile.
  if (findConsultCenter(pieces)) {
    const r = await fetchOnlineServices(validatedSlug);
    pieces.onlineServices = r.services;
    pieces.onlineChannels = r.channels;
  } else {
    pieces.onlineServices = null;
    pieces.onlineChannels = [];
  }

  pieces.internalLinks = await fetchInternalLinks(resolveRelatedSpecialityLinks(pieces));

  // Step 4: below-the-fold data (skipped for university/partner pages)
  if (!university) {
    pieces.userData = !slugInfo?.user_id ? await fetchUserData(validatedSlug) : null;
    // information/centers exactly as the legacy code had them at this point (before Saman enrichment)
    const pre = assembleProfile({ ...pieces, samanAvailability: null }, { university, isServer: false, options }).props;
    const userData = resolveEffectiveUserData(pieces);
    const resolvedUserId = userData?.user_id ?? slugInfo?.user_id ?? pre.information?.user_id;
    const [widgetSettled, bikoSettled, facilitiesSettled] = await Promise.allSettled([
      fetchWidgets(pre.information, userData ?? { user_id: resolvedUserId }),
      fetchBikoInsurance(resolvedUserId),
      fetchCenterFacilities(resolvedUserId, pre.centers),
    ]);
    if (widgetSettled.status === 'rejected') {
      console.error('Could not fetch Hamdast widgets. Continuing without them.', widgetSettled.reason);
    }
    if (bikoSettled.status === 'rejected') {
      console.error('Could not fetch Biko insurance. Continuing without it.', bikoSettled.reason);
    }
    if (facilitiesSettled.status === 'rejected') {
      console.error('Could not fetch center facilities. Continuing without them.', facilitiesSettled.reason);
    }
    pieces.widgets = v(widgetSettled, { widgets: [], widgetsData: {} });
    pieces.bikoInsurance = v(bikoSettled);
    pieces.centerFacilities = v(facilitiesSettled, {});
  } else {
    pieces.userData = null;
    pieces.widgets = { widgets: [], widgetsData: {} };
    pieces.bikoInsurance = null;
    pieces.centerFacilities = {};
  }

  return assembleProfile(pieces, { university, isServer, options, queryClient });
}
