import { withServerUtils } from '@/common/hoc/withServerUtils';
import { GetServerSideProps, GetServerSidePropsContext } from 'next';
import { ThemeConfig } from '@/common/hooks/useCustomize';
import { getAggregatedProfileData } from './getAggregatedProfileData'; // ۱. وارد کردن تابع مشترک
import { getDoctorAreaLinks } from './getDoctorAreaLinks';
import { getSimilarDoctorsInCity } from './getSimilarDoctorsInCity';
import { getProviderRoleServer, type ProviderRoleSsr } from './getProviderRoleServer';
import { getCredentialVerificationServer } from './getCredentialVerificationServer';
import { isCredentialBadgeEnabled } from '@/modules/profile/utils/credentialBadge';
import { resolveCouncilMedicalCode } from '@/modules/profile/utils/buildAboutBiographyWithMedicalCode';
import axios from 'axios';
import { sanitizeObject } from '@/common/utils/sanitizeObject';
import { handleSsrError } from '@/common/utils/handleSsrError';
import { trackSsrError } from '@/common/utils/ssrErrorTracker';
import { getProfileMicroserviceConfig } from '@/common/apis/clients/profileMicroserviceClient';
import { isProfileMicroserviceAllowlistedSlug } from '@/modules/profile/utils/profileApiSourceAllowlist.server';
import { sendDoctorProfileEventServer, sendProfileMicroserviceErrorEvent } from '@/modules/profile/events/nightBatEvents';
import {
  isPicUserImageUrl,
  resolveDoctorProfileLcpImageUrl,
} from '@/modules/profile/utils/doctorProfileImageUrl';

const MS_UNAVAILABLE_MESSAGE = 'اطلاعات این پزشک در حال به‌روزرسانی است. لطفاً کمی بعد دوباره تلاش کنید.';

const getErrorStatus = (error: unknown): number | undefined => {
  const maybe = error as { status?: number; response?: { status?: number } };
  return maybe?.response?.status ?? maybe?.status;
};

const resolveMicroservicePublicError = (error: unknown): { statusCode: number; message: string } => {
  const status = getErrorStatus(error);
  const message = error instanceof Error ? error.message : String(error);
  const timedOut = /timeout/i.test(message);
  if (
    status === 404 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    timedOut ||
    (typeof status === 'number' && status >= 500)
  ) {
    return { statusCode: 503, message: MS_UNAVAILABLE_MESSAGE };
  }
  return { statusCode: 500, message: MS_UNAVAILABLE_MESSAGE };
};

const serveMicroserviceErrorPage = (
  context: GetServerSidePropsContext,
  slug: string,
  error: unknown,
  extras: { durationMs: number; userAgent?: string | null },
) => {
  const { statusCode, message } = resolveMicroservicePublicError(error);
  const apiStatus = getErrorStatus(error) ?? null;
  const axiosError = axios.isAxiosError(error) ? error : null;

  context.res.statusCode = statusCode;
  context.res.setHeader('Cache-Control', 'private, no-store');
  if (statusCode === 503) {
    context.res.setHeader('Retry-After', '120');
  }

  void sendProfileMicroserviceErrorEvent(
    {
      slug,
      path: context.resolvedUrl,
      api_status: apiStatus,
      http_status: statusCode,
      message: error instanceof Error ? error.message : String(error),
      duration_ms: extras.durationMs,
      endpoint: axiosError?.config?.url ?? null,
    },
    extras.userAgent,
  );

  void sendDoctorProfileEventServer(
    'profile_ssr',
    'ms_unavailable',
    {
      slug,
      path: context.resolvedUrl,
      duration_ms: extras.durationMs,
      http_status: statusCode,
      api_status: apiStatus,
      csr_fallback: false,
      profile_backend: 'microservice',
      message: error instanceof Error ? error.message : String(error),
    },
    extras.userAgent,
  );

  return handleSsrError(statusCode, slug, {
    message,
    noIndex: true,
    profile_backend: 'microservice',
  });
};

const clientFetchFallbackProps = (slug: string, extras?: Record<string, unknown>) =>
  sanitizeObject({
    slug,
    shouldFetchOnClient: true,
    // Soft shell only — never indexable; real title/description arrive after client fetch.
    noIndex: true,
    status: 200,
    title: '',
    description: '',
    information: null,
    centers: [],
    expertises: {},
    feedbacks: {},
    media: {},
    symptomes: {},
    history: {},
    onlineVisit: {},
    similarLinks: [],
    fragmentComponents: {},
    hamdastWidgets: [],
    hamdastWidgetsData: {},
    bikoInsurance: null,
    centerFacilities: {},
    user_id: null,
    profile_backend: 'legacy',
    profile_fallback_reason: 'client_soft_shell',
    ...extras,
  });

/** decodeURIComponent that keeps the input when it is not valid percent-encoding (never throws). */
export const safeDecodeSlug = (value: string): string => {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
};

export const getProfileServerSideProps: GetServerSideProps = withServerUtils(
  async (context: GetServerSidePropsContext, themeConfing: ThemeConfig) => {
    // Shared-cache window for edge TTFB; SWR keeps serving while revalidating.
    // 3h = what Arvan has really applied to /dr/* all along (rule seq 502 ignored this header and
    // cached 3h). Sending the same value lets the rule honour the header (cache_ignore_cc=false) with
    // no hit-rate change; error pages (serveMicroserviceErrorPage) stay `private, no-store`.
    context.res.setHeader('Cache-Control', 'public, s-maxage=10800, stale-while-revalidate=120');
    const ssrStartedAt = Date.now();
    const userAgent = context.req.headers['user-agent'] ?? null;

    const { slug: rawSlug } = context.query;
    if (!rawSlug) {
      return { notFound: true };
    }
    // Next has already decoded the path once; a slug that still holds a lone «%» (scanners: /dr/%E0%A4%A/…) made
    // this second decode throw URIError outside the try below -> bare 500 (7 a day on the gateway, 2026-11-15/16).
    // Such a slug is kept as-is: the slug check then answers it like any unknown doctor (404).
    const slug = safeDecodeSlug(rawSlug as string);
    const university = themeConfing?.partnerKey as string;

    let prefetchSamanAvailability = true;
    // Explicit false = legacy for this request (no second GB check in aggregator).
    let useProfileMicroservice = false;

    // Allowlist comes from GrowthBook via a dedicated cached loader,
    // so editing GB still works and SSR does not coin-flip to full legacy on slow GB/CDN.
    const allowlistPromise = (async () => {
      try {
        const { baseURL } = getProfileMicroserviceConfig();
        if (!baseURL) return false;
        return await isProfileMicroserviceAllowlistedSlug(slug);
      } catch (error) {
        trackSsrError(error, {
          source: 'ProfileSSR',
          message: 'Error resolving profile.api-source-by-slug allowlist',
          path: context.resolvedUrl,
        });
        return false;
      }
    })();

    // Client navigations hit /_next/data — soft shell is OK for legacy, but allowlisted doctors
    // must stay on the hybrid/MS path (CSR always forced legacy before and confused ops).
    const isNextData = !!context.req.url?.startsWith('/_next');
    if (isNextData) {
      const allowlisted = await allowlistPromise;
      if (!allowlisted) {
        // Soft shell is identical for every user, so let the browser keep it briefly too:
        // back/forward between search and profiles then skips the round trip entirely.
        // Short TTL (not immutable like withCSR) because the allowlist and theme come from
        // GrowthBook and can flip without a deploy. See docs/performance.md.
        context.res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=30, stale-while-revalidate=120');
        return { props: clientFetchFallbackProps(slug) };
      }
      // A background prefetch (nextDataPrefetch) of an allowlisted doctor: the full render is not
      // cacheable, so it would be thrown away — and it sends server-side profile events for a page
      // nobody opened. Answer cheaply instead; the real navigation fetches again without the header.
      if (context.req.headers['x-p24-prefetch'] === '1') {
        context.res.setHeader('Cache-Control', 'private, no-store');
        context.res.setHeader('x-p24-prefetch-skipped', '1');
        return { props: clientFetchFallbackProps(slug) };
      }
      // Fall through to full SSR hybrid for allowlisted slugs.
    }

    useProfileMicroservice = await allowlistPromise;

    try {
      const finalProps = await getAggregatedProfileData(slug, university, true, {
        useNewDoctorFullNameAPI: true,
        useNewDoctorExpertiseAPI: true,
        useNewDoctorImageAPI: true,
        useNewDoctorBiographyAPI: true,
        useNewDoctorCentersAPI: true,
        useNewDoctorGalleryAPI: true,
        prefetchSamanAvailability,
        useProfileMicroservice,
        // Expertise chips "like search" are on for every doctor (former GrowthBook
        // profile.expertise-chips-like-search, slugs ["*"]), so keyword tags are always fetched.
        fetchExpertiseKeywordTags: true,
      });

      const props = (finalProps as any)?.props ?? {};
      // SEO internal links: same specialty + same city doctors, in the server HTML.
      // Named doctors only when should_recommend_other_doctors allows (no search call otherwise).
      // Bounded: per-pod cache per (city, specialty), hard 400 ms wait, null on any failure.
      const skipSeoLinks = university || !props.information;
      // DR-43: the neighbourhood listing link rides in the same block; asked in parallel, never longer than 400 ms.
      // Nurse badge in the server HTML (owner 2026-11-19): asked once per profile, per-pod cache, hard 400 ms wait,
      // in parallel with the SEO links. Unknown (timeout/failure) → the browser asks, exactly as before.
      const providerRolePromise: Promise<ProviderRoleSsr> = getProviderRoleServer({
        code: resolveCouncilMedicalCode(props.information?.councilMedicalCode, props.information?.employee_id),
        firstName: props.information?.name,
        lastName: props.information?.family,
      }).catch(() => ({ resolved: false, role: null }));
      // «تأییدشده» next to the council number: Tutu, asked by the server in parallel, per-pod cache, soft 600 ms wait,
      // late answers fill the cache for the next request. Flag PROFILE_CREDENTIAL_BADGE (off by default).
      const credentialPromise: Promise<boolean> =
        isCredentialBadgeEnabled() && !university && props.information
          ? getCredentialVerificationServer({ ownerId: props.information.id, serverId: props.information.server_id })
              .then(result => result.verified)
              .catch(() => false)
          : Promise.resolve(false);
      const [[similarBase, areaLinks], providerRoleSsr, credentialVerifiedRaw] = await Promise.all([
        skipSeoLinks
          ? Promise.resolve([null, []] as [null, []])
          : Promise.all([getSimilarDoctorsInCity(props), getDoctorAreaLinks(props)]),
        providerRolePromise,
        credentialPromise,
      ]);
      // A registry nurse keeps the Mohr line; Tutu is not her source.
      const credentialVerified = credentialVerifiedRaw && !providerRoleSsr.role;
      const similarDoctors = similarBase && areaLinks.length ? { ...similarBase, areaLinks } : similarBase;

      const durationMs = Date.now() - ssrStartedAt;
      const httpStatus = context.res.statusCode || 200;
      const lcpImageUrl = resolveDoctorProfileLcpImageUrl(props.information, props.user_id);
      if (isPicUserImageUrl(lcpImageUrl)) {
        // HTTP Link preload reaches the browser before HTML parse finishes (helps LCP).
        context.res.setHeader('Link', `<${lcpImageUrl}>; rel=preload; as=image`);
      }

      void sendDoctorProfileEventServer(
        'profile_ssr',
        'success',
        {
          slug,
          path: context.resolvedUrl,
          duration_ms: durationMs,
          http_status: httpStatus,
          csr_fallback: false,
          doctor_id: props?.information?.id ?? null,
        },
        userAgent,
      );

      return {
        ...finalProps,
        props: sanitizeObject({
          ...finalProps?.props,
          similarDoctors,
          providerRoleSsr,
          credentialVerified,
          status: context.res.statusCode,
        }),
      };
    } catch (error) {
      const durationMs = Date.now() - ssrStartedAt;

      // MS-only: never swap to legacy; public 503 + dedicated Splunk counter.
      if (useProfileMicroservice) {
        console.warn(`SSR error for allowlisted MS slug: ${slug}. Serving unavailable page (no legacy swap).`);
        return serveMicroserviceErrorPage(context, slug, error, { durationMs, userAgent });
      }

      if (axios.isAxiosError(error)) {
        const status = error.response?.status ?? 500;
        const statusCode = status === 404 ? 410 : error.message.includes('timeout') || status === 504 ? 504 : status;
        const csrFallback = [500, 502, 504].includes(statusCode);

        await sendDoctorProfileEventServer(
          'profile_error',
          'profile_error',
          {
            endpoint: error?.config?.url,
            error_status: error.response?.status,
            error: error?.response?.data,
            message: error.message,
            handle_error_status: statusCode,
            http_status: statusCode,
            slug,
            path: context.resolvedUrl,
            stack: error?.stack,
            duration_ms: durationMs,
            csr_fallback: csrFallback,
          },
          userAgent,
        );

        void sendDoctorProfileEventServer(
          'profile_ssr',
          csrFallback ? 'csr_fallback' : 'error',
          {
            slug,
            path: context.resolvedUrl,
            duration_ms: durationMs,
            http_status: statusCode,
            csr_fallback: csrFallback,
            error_status: error.response?.status,
            message: error.message,
          },
          userAgent,
        );

        if (csrFallback) {
          console.warn(`SSR Timeout/Error for slug: ${slug}. Falling back to client-side rendering.`);
          return {
            props: clientFetchFallbackProps(slug),
          };
        }

        context.res.statusCode = statusCode;

        return handleSsrError(context.res.statusCode, slug);
      }

      trackSsrError(error, { source: 'ProfileSSR', message: 'A non-Axios error occurred in getProfileServerSideProps', path: context.resolvedUrl });

      await sendDoctorProfileEventServer(
        'profile_error',
        'profile_error_non_axios',
        {
          slug,
          path: context.resolvedUrl,
          message: error instanceof Error ? error.message : String(error),
          handle_error_status: 500,
          http_status: 500,
          duration_ms: durationMs,
          csr_fallback: true,
        },
        userAgent,
      );

      void sendDoctorProfileEventServer(
        'profile_ssr',
        'csr_fallback',
        {
          slug,
          path: context.resolvedUrl,
          duration_ms: durationMs,
          http_status: 500,
          csr_fallback: true,
          message: error instanceof Error ? error.message : String(error),
        },
        userAgent,
      );

      // Soft-fail: keep the page up via CSR instead of a hard 500.
      console.warn(`SSR non-Axios error for slug: ${slug}. Falling back to client-side rendering.`);
      return {
        props: clientFetchFallbackProps(slug),
      };
    }
  },
);
