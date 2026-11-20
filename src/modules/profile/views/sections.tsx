import { NURSE_NUMBER_LABEL, nurseCodeDisplay, type VerifiedProviderRole } from '@/modules/profile/utils/providerRolePreview';
import Skeleton from '@/common/components/atom/skeleton/skeleton';
import Text from '@/common/components/atom/text/text';
import AddIcon from '@/common/components/icons/add';
import { CENTERS } from '@/common/types/centers';
import { convertLongToCompactNumber } from '@/common/utils/convertLongToCompactNumber';
import { hasBioCredentials } from '@/common/apis/services/profile-microservice/normalizeBioCredentials';
import pick from 'lodash/pick';
import config from 'next/config';
import dynamic from 'next/dynamic';
import classNames from '@/common/utils/classNames';
import { Fragment2 } from '@/common/fragment/fragment2';
import ProfileSeoSection from './profileSeoSection';
import SimilarDoctorsLinks from './serverLinks/similarDoctorsLinks';
import { getImageUrl } from '@/common/utils/getImageUrl';
import { ensureIframeTitle } from '@/modules/profile/utils/ensureIframeTitle';
import {
  BIMEHNAMA_WIDGET_ID,
  hasBikoInsuranceDisplayData,
  withoutHamdastBimehnamaWidgets,
} from '@/modules/profile/utils/bikoInsuranceProfile';
import { withoutHamdastCheraghWidgets } from '@/modules/profile/utils/cheraghFacilitiesProfile';
import { ProfileAboutSection } from '@/modules/profile/views/profileAboutSection';
import {
  MEMBERSHIP_NUMBER_LABEL,
  resolveCouncilMedicalCode,
  stripCouncilMedicalCodeFromBiography,
} from '@/modules/profile/utils/buildAboutBiographyWithMedicalCode';
import { isPsychologist } from '@/modules/profile/utils/isPsychologist';
import type { SectionId } from '@/modules/profile/utils/sectionReadiness';
import { isNewAppShell } from '@/common/utils/newAppShell';

const { publicRuntimeConfig } = config();

const FragmentRateReview = dynamic(
  () => import('./rateReview/fragmentRateReview').then(m => ({ default: m.FragmentRateReview })),
  {
    loading() {
      return <Skeleton w="100%" h="30rem" rounded="lg" />;
    },
  },
);
const Hamdast = dynamic(() => import('@/modules/hamdast/render').then(m => ({ default: m.Hamdast })), {
  loading() {
    return <Skeleton w="100%" h="4rem" rounded="lg" />;
  },
});
const EditButton = dynamic(() => import('../components/viewAs/editButton'));
const Credentials = dynamic(() => import('./credentials'), {
  loading() {
    return <Skeleton w="100%" h="12rem" rounded="lg" />;
  },
});
const PlasmicProfileGallery = dynamic(() => import('.plasmic/ProfileGallery'));
const PlasmicClaim = dynamic(() => import('.plasmic/plasmic/paziresh_24/PlasmicClaim'));
const Gallery = dynamic(() => import('./gallery'), {
  loading(loadingProps) {
    return <Skeleton w="100%" h="8rem" rounded="lg" />;
  },
});
const RateReview = dynamic(() => import('./rateReview'), {
  loading(loadingProps) {
    return <Skeleton w="100%" h="30rem" rounded="lg" />;
  },
});
export const sections = (data: any) => {
  const {
    information,
    centers,
    expertises,
    feedbacks,
    media,
    history,
    symptomes,
    similarLinks,
    similarDoctors,
    customize,
    editable,
    handleViewAs,
    seo,
    onlineVisit,
    fragmentComponents,
    hamdastWidgetsData,
    hamdastWidgets,
    bikoInsurance,
    user_id,
    profile_backend,
    slug,
  } = data;

  const credentials = information?.credentials;
  // MS path is allowlist-driven (GrowthBook / PROFILE_API_SOURCE_SLUGS) — not a Sajedi hardcode.
  const showMsCredentials = profile_backend === 'microservice' && hasBioCredentials(credentials);
  const profileHamdastWidgets = withoutHamdastCheraghWidgets(withoutHamdastBimehnamaWidgets(hamdastWidgets));
  const showBikoBimehnama = hasBikoInsuranceDisplayData(bikoInsurance);

  const profileData = pick(data, [
    'information',
    'centers',
    'expertises',
    'feedbacks',
    'media',
    'history',
    'symptomes',
    'onlineVisit',
    'seo',
    'user_id',
  ]);

  const rawCouncilMedicalCode = resolveCouncilMedicalCode(information?.councilMedicalCode, information?.employee_id);
  // registry-verified nurse (personal preview only): «شماره نظام پرستاری: پ-…» instead of «کدنظام پزشکی»
  const providerRole = data.providerRole as VerifiedProviderRole | null | undefined;
  const councilMedicalCode = providerRole && rawCouncilMedicalCode ? nurseCodeDisplay(rawCouncilMedicalCode) : rawCouncilMedicalCode;
  const medicalCodeLabel = providerRole ? NURSE_NUMBER_LABEL : isPsychologist(expertises) ? MEMBERSHIP_NUMBER_LABEL : undefined;
  // Tutu-verified credential (server flag PROFILE_CREDENTIAL_BADGE): never for a registry nurse — she keeps the Mohr line.
  const credentialVerified = data.credentialVerified === true && !providerRole;
  const aboutBiography = stripCouncilMedicalCodeFromBiography(information?.biography);
  const hasAboutContent = Boolean(councilMedicalCode || aboutBiography);

  return [
    // About
    {
      sectionId: 'about' as SectionId,
      noWrapper: true,
      ActionButton: editable && aboutBiography && <EditButton onClick={() => handleViewAs('biography')} />,
      isShow: hasAboutContent,
      isShowFallback: !hasAboutContent && editable,
      children: () => (
        <div className="text-sm tracking-normal leading-normal">
          <ProfileAboutSection
            biography={aboutBiography}
            medicalCode={councilMedicalCode}
            medicalCodeLabel={medicalCodeLabel}
            credentialVerified={credentialVerified}
          />
        </div>
      ),
      fallback: (props: any) => (
        <div
          onClick={() => handleViewAs('biography')}
          className="flex items-center justify-center p-5 mx-4 transition-all border-2 border-dashed rounded-lg cursor-pointer md:mx-0 hover:bg-slate-200/30 space-s-2 text-slate-400 border-slate-200"
        >
          <AddIcon className="w-5 h-5" />
          <Text fontWeight="medium">نوشتن بیوگرافی</Text>
        </div>
      ),
    },
    // Credentials / honors / experience — new profile backend (allowlist)
    {
      sectionId: 'credentials' as SectionId,
      title: 'سوابق و افتخارات',
      isShow: showMsCredentials,
      children: () => (
        <Credentials
          degrees={credentials?.degrees ?? []}
          honors={credentials?.honors ?? []}
          experiences={credentials?.experiences ?? []}
        />
      ),
    },
    {
      sectionId: 'widgets' as SectionId,
      isShow: !customize?.partnerKey,
      noWrapper: true,
      children: () =>
        profileHamdastWidgets
          ?.filter((widget: any) => widget?.placement?.includes?.('section_one'))
          ?.map((widget: any) => (
            <Hamdast
              key={widget.id}
              id={widget.id}
              app={widget?.app}
              backendData={hamdastWidgetsData?.[widget.id] ?? undefined}
              profileData={profileData}
              widgetData={{
                placement: widget?.placement,
                placement_metadata: widget.placements_metadata,
              }}
            />
          )),
    },
    // Video
    {
      sectionId: 'gallery' as SectionId,
      isShow: media?.aparat && media?.aparat !== '0',
      children: () => (
        <div
          className="overflow-hidden md:rounded-lg"
          dangerouslySetInnerHTML={{
            __html: ensureIframeTitle(
              media?.aparat,
              `ویدیو معرفی ${information?.display_name ?? 'پزشک'}`,
            ),
          }}
        />
      ),
    },
    // Gallery
    {
      sectionId: 'gallery' as SectionId,
      ActionButton: editable && media?.gallery?.length > 0 && <EditButton onClick={() => handleViewAs('gallery')} />,
      isShow: customize.showGalleryProfile && media?.gallery?.length > 0,
      isShowFallback: editable,
      function: () => {
        const items = media?.gallery;
        const reformattedItems = items?.map((item: any) => getImageUrl(item.image, publicRuntimeConfig.CDN_BASE_URL)) ?? [];
        return {
          items: reformattedItems,
        };
      },
      children: (props: any) => {
        const items = media?.gallery;
        const reformattedItems = items?.map((item: any) => getImageUrl(item.image, publicRuntimeConfig.CDN_BASE_URL)) ?? [];
        const doctorName = information?.display_name?.trim();
        const imageAltPrefix = doctorName ? `تصویر گالری ${doctorName}` : 'تصویر گالری پزشک';

        return (
          <Fragment2
            name="ProfileGallery"
            Component={PlasmicProfileGallery}
            args={{
              gallery: reformattedItems,
              imageAltPrefix,
            }}
          />
        );
      },
      fallback: (props: any) => (
        <div
          onClick={() => handleViewAs('gallery')}
          className="flex items-center justify-center p-5 mx-4 transition-all border-2 border-dashed rounded-lg cursor-pointer md:mx-0 hover:bg-slate-200/30 space-s-2 text-slate-400 border-slate-200"
        >
          <AddIcon className="w-5 h-5" />
          <Text fontWeight="medium">افزودن تصویر</Text>
        </div>
      ),
    },
    // Own Page
    {
      sectionId: 'centers' as SectionId,
      isShow: !customize?.partnerKey && centers?.length > 0,
      noWrapper: true,
      children: () => <Fragment2 name="Claim" Component={PlasmicClaim} args={{ ...profileData }} />,
    },
    {
      sectionId: 'insurance' as SectionId,
      isShow: !customize?.partnerKey,
      noWrapper: true,
      children: () =>
      (<>
        {showBikoBimehnama && (
          <Hamdast
            id={BIMEHNAMA_WIDGET_ID}
            app=""
            backendData={bikoInsurance}
            profileData={profileData}
            widgetData={{
              placement: ['section_two'],
              placement_metadata: {},
            }}
          />
        )}
        {profileHamdastWidgets
          ?.filter((widget: any) => widget?.placement?.includes?.('section_two'))
          ?.map((widget: any) => (
            <Hamdast
              key={widget.id}
              id={widget.id}
              app={widget?.app}
              backendData={hamdastWidgetsData?.[widget.id] ?? undefined}
              profileData={profileData}
              widgetData={{
                placement: widget?.placement,
                placement_metadata: widget.placements_metadata,
              }}
            />
          ))}
      </>)
    },
    // Reviews
    {
      sectionId: 'reviews' as SectionId,
      id: 'reviews',
      isShow: customize.showRateAndReviews,
      // Hidden on mobile when the aside copy is shown instead.
      pendingSkeleton: !fragmentComponents?.raviComponentTopOrderProfile,
      children: (props: any) => (
        <div
          className={classNames('flex flex-col gap-y-3', {
            '!hidden md:!flex': fragmentComponents?.raviComponentTopOrderProfile,
          })}
        >
          <FragmentRateReview profileData={profileData} />
        </div>
      ),
    },
    {
      sectionId: 'widgets' as SectionId,
      isShow: !customize?.partnerKey,
      noWrapper: true,
      children: () =>
        profileHamdastWidgets
          ?.filter((widget: any) => widget?.placement?.includes?.('section_three'))
          ?.map((widget: any) => (
            <Hamdast
              key={widget.id}
              id={widget.id}
              app={widget?.app}
              backendData={hamdastWidgetsData?.[widget.id] ?? undefined}
              profileData={profileData}
              widgetData={{
                placement: widget?.placement,
                placement_metadata: widget.placements_metadata,
              }}
            />
          )),
    },
    // Seo Box
    {
      sectionId: 'seo' as SectionId,
      isShow: customize.showSeoBoxs && !isNewAppShell(), // SEO text is for search engines, not for people in the app
      children: () => (
        <ProfileSeoSection
          slug={slug}
          information={information}
          centers={centers}
          expertises={expertises}
          feedbacks={feedbacks}
          history={history}
          similarLinks={similarLinks}
          seo={seo}
        />
      ),
    },
    // Same specialty, same city — server-rendered links (SEO internal linking).
    // Named doctors only when should_recommend_other_doctors allows it (decided in getSimilarDoctorsInCity).
    {
      sectionId: 'seo' as SectionId,
      isShow: customize.showSeoBoxs && !isNewAppShell() && !!similarDoctors?.listUrl,
      children: () => <SimilarDoctorsLinks data={similarDoctors} />,
    },
  ] as const;
};

