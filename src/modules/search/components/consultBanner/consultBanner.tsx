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
import { useIsomorphicLayoutEffect } from '@/common/hooks/useIsomorphicLayoutEffect';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearch as useSearchUtils } from '../../hooks/useSearch';
import { useSearchRouting } from '../../hooks/useSearchRouting';
import SearchCard from '../card/card';
import { CONSULT_BANNER_COLORS } from './consultBannerColors';
import ConsultBannerFull from './consultBannerFull';
import {
  CONSULT_BAR_CSS,
  CONSULT_BAR_VARIANT_ATTR,
  type ConsultBarArm,
  consultBarArmField,
  consultBarScript,
  runtimeConsultBarConfig,
  syncConsultBarArm,
} from './consultBarExperiment';

/**
 * `hold`: the results column is still showing its loading skeleton. The banner then keeps what it
 * showed last — nothing, right after a client navigation — and takes the new search's shape together
 * with the list; otherwise it grew from the no-category shape by ~75px under the skeleton
 * (docs/performance.md §۳.۲۱).
 *
 * طراحی (۲۰۲۶-۱۰-۳۱): یک نوار باریک سبز؛ عکس گروه پزشکان و دو SVG بزرگ تلفن حذف شدند — ارتفاع از ~۱۳۰px به ~۴۰px رسید.
 * دکمهٔ «بستن» (کوکی دوماههٔ closeConsultBanner) ۲۰۲۶-۱۱-۰۹ به خواست owner برداشته شد: روزی ~۲هزار نفر می‌بستند
 * (بیشتر از کسانی که رویش می‌زدند) و ورود به فهرستِ ویزیت آنلاین هفته‌ای ۵٪ افت کرد. کوکیِ قدیمی دیگر خوانده نمی‌شود.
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

  const categorySlug = selectedSubCategory?.value ?? selectedCategory?.value;

  // Consult-bar A/B (consultBarExperiment.ts). `abConfig` depends on env only — never on time or cookie — so the server
  // and the browser draw the same markup; which bar shows is CSS on `html[data-consult-bar]`.
  const abConfig = runtimeConsultBarConfig();
  const visible = !(isConsult || isInPersonView || !shown.current);
  const [arm, setArm] = useState<ConsultBarArm | null>(null);
  // before paint: on a client-side visit no pre-paint script ran, and the window may have closed since the last search
  useIsomorphicLayoutEffect(() => {
    if (abConfig) setArm(syncConsultBarArm());
  }, [abConfig?.pct, abConfig?.start, abConfig?.end, hold, selectedCategory?.value, categorySlug, searchCity?.en_slug]);
  const fullRef = useRef<HTMLDivElement>(null);
  const slimRef = useRef<HTMLDivElement>(null);
  const lastView = useRef<string | null>(null);
  const viewKey = `${arm}|${shown.current?.search?.query_id ?? ''}|${searchCity?.en_slug ?? ''}/${categorySlug ?? ''}`;
  // The bar's impression, the same event for both arms (the denominator of the test): once per search shown, only while
  // this page load is in an arm, only when the bar of that arm is really on screen (not held, not on desktop).
  useEffect(() => {
    if (!abConfig || !arm || hold || !visible || lastView.current === viewKey) return;
    const box = (arm === 'full' ? fullRef : slimRef).current?.querySelector('[data-testid]') ?? null;
    if (!box || !box.getClientRects().length) return;
    lastView.current = viewKey;
    splunkInstance('search').sendEvent({
      group: 'search_visit_online_doctor_recommendation',
      type: 'search_visit_online_doctor_recommendation-bar-view',
      event: {
        consult_bar_arm: arm,
        has_category: !!selectedCategory?.title,
        category: categorySlug ?? null,
        city: searchCity?.en_slug ?? null,
        query_id: shown.current?.search?.query_id ?? null,
      },
    });
  });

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

  const withArm = () => {
    const field = consultBarArmField();
    return field.consult_bar_arm ? { event: field } : {};
  };

  const handleOpenSubstituteDoctorModal = () => {
    splunkInstance('search').sendEvent({
      group: 'search_visit_online_doctor_recommendation',
      type: 'search_visit_online_doctor_recommendation-open-modal',
      ...withArm(),
    });
    handleOpen();
  };

  const handleClickDcotorCardDoctor = ({ url, doctor }: { url: string; doctor?: any }) => {
    splunkInstance('search').sendEvent({
      group: 'search_visit_online_doctor_recommendation',
      type: 'search_visit_online_doctor_recommendation-click-doctor-card',
      event: {
        slug: url.replace('/dr/', ''),
        ...consultBarArmField(),
      },
    });
    location.assign(onlineVisitFactorUrl(doctor ?? { url }));
  };

  const handleClickMoreDoctors = () => {
    splunkInstance('search').sendEvent({
      group: 'search_visit_online_doctor_recommendation',
      type: 'search_visit_online_doctor_recommendation-click-more-doctors',
      ...withArm(),
    });
    handleClose();
    handleClick();
  };

  if (!visible) return null;

  const hasCategory = !!selectedCategory?.title;
  // A tap on the bar without a category (straight to the online list) had no event; during the test it has one, the
  // same for both arms, so the two arms' taps compare.
  const handleClickBar = () => {
    const field = consultBarArmField();
    if (field.consult_bar_arm) {
      splunkInstance('search').sendEvent({
        group: 'search_visit_online_doctor_recommendation',
        type: 'search_visit_online_doctor_recommendation-click-bar',
        event: { ...field, has_category: false },
      });
    }
    handleClick();
  };
  const open = hasCategory ? handleOpenSubstituteDoctorModal : handleClickBar;

  const slim = (
    <div className="mb-2 md:hidden" ref={slimRef} {...(abConfig ? { [CONSULT_BAR_VARIANT_ATTR]: 'slim' } : {})}>
      <div
        role="button"
        tabIndex={0}
        data-testid="consult-banner"
        onClick={open}
        onKeyDown={event => event.key === 'Enter' && open()}
        style={{ color: CONSULT_BANNER_COLORS.text, backgroundColor: CONSULT_BANNER_COLORS.background, borderColor: CONSULT_BANNER_COLORS.border }}
        className="flex items-center gap-1.5 px-2 py-1.5 overflow-hidden border rounded-lg cursor-pointer"
      >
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

  if (!abConfig) return slim;
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: CONSULT_BAR_CSS }} />
      <script dangerouslySetInnerHTML={{ __html: consultBarScript(abConfig) }} />
      <div ref={fullRef} className="contents">
        <ConsultBannerFull title={selectedCategory?.title} onClick={open} />
      </div>
      {slim}
    </>
  );
};

export default ConsultBanner;
