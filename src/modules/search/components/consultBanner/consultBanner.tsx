import { onlineVisitFactorUrl } from '@/common/utils/onlineVisitFactorUrl';
import { useSearch } from '@/common/apis/services/search/search';
import Alert from '@/common/components/atom/alert';
import Button from '@/common/components/atom/button';
import Loading from '@/common/components/atom/loading';
import Modal from '@/common/components/atom/modal';
import Text from '@/common/components/atom/text';
import ChevronIcon from '@/common/components/icons/chevron';
import useModal from '@/common/hooks/useModal';
import { splunkInstance } from '@/common/services/splunk';
import { doctorSlugFromSearchHit, useRaviCardRate } from '@/modules/profile/hooks/useDoctorRateDetails';
import random from 'lodash/random';
import { MouseEvent, useMemo, useRef } from 'react';
import { useConsultBannerDismiss } from '../../hooks/useConsultBannerDismiss';
import { useSearch as useSearchUtils } from '../../hooks/useSearch';
import { useSearchRouting } from '../../hooks/useSearchRouting';
import SearchCard from '../card/card';
import { CONSULT_BANNER_COLORS } from './consultBannerColors';

/**
 * `hold`: the results column is still showing its loading skeleton. The banner then keeps what it
 * showed last — nothing, right after a client navigation — and takes the new search's shape together
 * with the list; otherwise it grew from the no-category shape by ~75px under the skeleton
 * (docs/performance.md §۳.۲۱).
 *
 * طراحی (۲۰۲۶-۱۰-۳۱): یک نوار باریک سبز با دکمهٔ «بستن»؛ بعد از بستن، دو ماه (کوکی) نشان داده نمی‌شود.
 * عکس گروه پزشکان و دو SVG بزرگ تلفن حذف شدند — ارتفاع از ~۱۳۰px به ~۴۰px رسید.
 */
export const ConsultBanner = ({ hold = false }: { hold?: boolean }) => {
  const live = useSearchUtils();
  const shown = useRef(hold ? null : live);
  if (!hold) shown.current = live;
  const { selectedCategory, selectedSubCategory, searchCity } = shown.current ?? live;
  // Follows the URL at once: tapping the banner itself switches to consult and hides it, as before.
  // «نوبت حضوری» chosen: the patient asked for in-person, so no online-visit invitation (functions/inPersonView.ts).
  const { isConsult, isInPersonView } = live;
  const { changeRoute } = useSearchRouting();
  const { handleOpen, handleClose, modalProps } = useModal();
  const { dismissed, dismiss } = useConsultBannerDismiss();

  const categorySlug = selectedSubCategory?.value ?? selectedCategory?.value;

  const searchData = useSearch(
    {
      route: decodeURIComponent(`${searchCity?.en_slug ?? 'ir'}/${categorySlug}`),
      query: {
        turn_type: 'consult',
      },
    },
    {
      enabled: modalProps.isOpen,
    },
  );
  const substituteDoctor = useMemo(() => searchData.data?.search?.result?.[random(0, 2)] ?? {}, [searchData.data]);
  const raviRate = useRaviCardRate(doctorSlugFromSearchHit(substituteDoctor));

  const handleClick = () => {
    changeRoute({
      query: {
        turn_type: 'consult',
      },
    });
  };

  const handleOpenSubstituteDoctorModal = () => {
    splunkInstance('search').sendEvent({
      group: 'search_visit_online_doctor_recommendation',
      type: 'search_visit_online_doctor_recommendation-open-modal',
    });
    handleOpen();
  };

  const handleDismiss = (event: MouseEvent) => {
    event.stopPropagation();
    splunkInstance('search').sendEvent({
      group: 'search_consult_banner',
      type: 'search_consult_banner-dismiss',
    });
    dismiss();
  };

  const handleClickDcotorCardDoctor = ({ url, doctor }: { url: string; doctor?: any }) => {
    splunkInstance('search').sendEvent({
      group: 'search_visit_online_doctor_recommendation',
      type: 'search_visit_online_doctor_recommendation-click-doctor-card',
      event: {
        slug: url.replace('/dr/', ''),
      },
    });
    location.assign(onlineVisitFactorUrl(doctor ?? { url }));
  };

  const handleClickMoreDoctors = () => {
    splunkInstance('search').sendEvent({
      group: 'search_visit_online_doctor_recommendation',
      type: 'search_visit_online_doctor_recommendation-click-more-doctors',
    });
    handleClose();
    handleClick();
  };

  if (isConsult || isInPersonView || !shown.current || dismissed) return null;

  const hasCategory = !!selectedCategory?.title;
  const open = hasCategory ? handleOpenSubstituteDoctorModal : handleClick;

  return (
    <div className="mb-2 md:hidden">
      <div
        role="button"
        tabIndex={0}
        data-testid="consult-banner"
        onClick={open}
        onKeyDown={event => event.key === 'Enter' && open()}
        style={{ color: CONSULT_BANNER_COLORS.text, backgroundColor: CONSULT_BANNER_COLORS.background, borderColor: CONSULT_BANNER_COLORS.border }}
        className="flex items-center gap-1.5 px-2 py-1.5 overflow-hidden border rounded-lg cursor-pointer"
      >
        <button type="button" aria-label="بستن" onClick={handleDismiss} className="flex items-center justify-center w-6 h-6 shrink-0">
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
            <path d="M3 3l8 8M11 3l-8 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        </button>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden className="shrink-0">
          <path d="M21 11.5a8.4 8.4 0 0 1-12.4 7.4L3 20.5l1.7-5.3A8.5 8.5 0 1 1 21 11.5Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
        </svg>
        <Text fontWeight="medium" fontSize="sm" className="flex-1 min-w-0 truncate" style={{ color: CONSULT_BANNER_COLORS.text }}>
          گفتگوی فوری با پزشک در ۲ دقیقه
        </Text>
        <ChevronIcon dir="left" className="w-4 h-4 shrink-0" />
      </div>

      {hasCategory && (
        <Modal name="consult-banner" bodyClassName="p-3" title="" {...modalProps}>
          {(searchData.isLoading || !substituteDoctor?.url) && (
            <div className="flex justify-center w-full">
              <Loading className="w-8 h-8 my-8 " />
            </div>
          )}
          {searchData.isSuccess && substituteDoctor?.url && (
            <div className="flex flex-col space-y-2 mb-2">
              <Alert severity="success" className="p-3 text-green-700 text-sm font-medium">
                بدون خروج از منزل، آنلاین ویزیت شوید.
              </Alert>
              <div onClick={() => handleClickDcotorCardDoctor({ url: substituteDoctor.url, doctor: substituteDoctor })}>
                <SearchCard
                  avatarSize="lg"
                  baseInfo={{
                    displayName: substituteDoctor.title,
                    expertise: substituteDoctor.display_expertise,
                    experience: substituteDoctor.experience,
                    isVerify: true,
                    avatar: substituteDoctor.image,
                    rate: raviRate,
                    isOnline: true,
                  }}
                  type="doctor"
                  className="shadow-none !py-0 lg:!py-0 cursor-pointer"
                  actions={[
                    {
                      text: `گفت‌وگو با ${substituteDoctor.title}`,
                      outline: false,
                      description: '',
                    },
                  ]}
                />
              </div>
            </div>
          )}
          <Button block size="sm" className="text-xs opacity-70" variant="text" onClick={handleClickMoreDoctors}>
            مشاهده سایر سرویس دهندگان آنلاین {selectedCategory?.title}
          </Button>
        </Modal>
      )}
    </div>
  );
};

export default ConsultBanner;
