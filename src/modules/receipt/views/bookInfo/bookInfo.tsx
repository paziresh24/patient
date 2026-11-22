import type { ReactNode } from 'react';
import { useChatLifecycleAutoCloseHours } from '@/common/apis/services/hami/chatLifecycleSettings';
import Skeleton from '@/common/components/atom/skeleton';
import useCustomize from '@/common/hooks/useCustomize';
import BaseRow from '@/modules/booking/components/baseRow/baseRow';
import { CenterType } from '@/modules/myTurn/types/centerType';
import { ReceiptLiveMoney, ReceiptRedesign, useReceiptRedesign } from '@/modules/visitPricePreview/receiptRedesign';
import { useReceiptPreviewRules, VisitPaidNote } from '@/modules/visitPricePreview/visitPricePreview';
import { useFeatureIsOn, useFeatureValue } from '@growthbook/growthbook-react';
import { VisitChannels } from '../../constants/onlineVisitChannels';
import { turnDetailsData } from './turnDetails';
import { isPsychologistExpertiseName } from '@/modules/profile/utils/psychologistWording';

interface PaymentDetailsProps {
  loading: boolean;
  turnData: any;
  centerId: string;
  bookId?: string;
  possibilityBeingVisited?: boolean;
  /** Doctor user_id resolved on receipt via doctor slug → drprofile (or appointment doctor). */
  doctorUserId?: string | number | null;
  /**
   * True while receipt is still resolving the canonical doctor slug.
   * Hides legacy "days" so targeted doctors don't flash "تا ۳ روز" before GB turns on.
   */
  doctorProfilePending?: boolean;
  /** On-demand receipt short link state + builder (row renders it in place). */
  receiptLinkData?: { status: 'idle' | 'building' | 'ready' | 'error'; url?: string };
  onBuildReceiptLink?: (opts?: { silent?: boolean }) => unknown;
  /** preview receipt design «mine» only: the doctor and status it shows inside its card */
  redesignDoctor?: { name?: string; expertise?: string; avatar?: string };
  /** the page's canonical doctor slug, for the redesign's «نوبت دوباره» */
  redesignDoctorSlug?: string;
  redesignStatusText?: string;
  redesignActions?: { onCancel?: () => void; onDownload?: () => void; downloading?: boolean; onMyTurns?: () => void; onHome?: () => void };
  redesignViewer?: 'owner' | 'link';
  redesignReady?: boolean;
  /** this booking's office is in Luthuli's rollout (live redesign), and the real money facts the page fetched for it */
  redesignRolloutOn?: boolean;
  redesignLive?: ReceiptLiveMoney;
  /** the redesigned receipt shows it inside the ticket when the booking is cancelled */
  redesignRefund?: ReactNode;
}

export const BookInfo = (props: PaymentDetailsProps) => {
  const { loading = false, turnData, centerId, bookId, possibilityBeingVisited, doctorUserId, doctorProfilePending, receiptLinkData, onBuildReceiptLink, redesignDoctor, redesignDoctorSlug, redesignStatusText, redesignActions, redesignViewer, redesignReady, redesignRolloutOn, redesignLive, redesignRefund } = props;
  const specialDoctorList = useFeatureValue<any[]>('rocketchat_doctor_list', []);
  const specialServiceInfo = specialDoctorList.find((service: any) => service.service_id === turnData?.services?.[0]?.id);
  const messengers = useFeatureValue<any>('onlinevisitchanneltype', {});
  const messengerButtonType = useFeatureValue('receipt:messenger-button-type', 'OUTLINE');
  const isConsultReceipt = centerId === '5532';
  // opt-in visit-price preview only: the factor's refund lines lead the in-person receipt's «قوانین»
  const bookNotices = useReceiptPreviewRules(
    isConsultReceipt || turnData?.is_online_visit ? undefined : turnData?.doctor?.slug,
    turnData?.book_notices,
    bookId ?? turnData?.book_id,
  );
  const { customize } = useCustomize();
  // a redesigned in-person receipt: opt-in preview (?receipt_design=gemini|mine), or the live rollout (Luthuli's offices)
  const redesign = useReceiptRedesign(turnData, centerId, loading, redesignRolloutOn);
  const useChatLifecycleDuration = useFeatureIsOn('online-visit-chat-lifecycle-duration');
  // Prefer page-resolved doctor user_id; else bookId → appointment doctor; else slug (may be non-canonical).
  const { days: chatLifecycleDays, isPending: isChatLifecycleDurationPending } = useChatLifecycleAutoCloseHours({
    enabled: useChatLifecycleDuration && isConsultReceipt,
    doctorUserId,
    bookId,
    doctorSlug: turnData?.doctor?.slug,
  });
  const shouldShowLifecycleDays = useChatLifecycleDuration && chatLifecycleDays != null;
  // While canonical slug is resolving, feature may still be off (wrong short slug) — don't flash legacy days.
  const hideLegacyDurationWhileResolving = isConsultReceipt && !!doctorProfilePending && !useChatLifecycleDuration;

  if (redesign)
    return (
      <ReceiptRedesign
        design={redesign === 'live' ? 'mine' : redesign}
        live={redesign === 'live' ? redesignLive ?? {} : undefined}
        turnData={turnData}
        centerId={centerId}
        bookId={bookId ?? turnData?.book_id}
        // live: the backend's own notices only, never the sample preview's refund lines
        rules={customize.showTermsAndConditions ? (redesign === 'live' ? turnData?.book_notices : bookNotices) : undefined}
        baseRules={customize.showTermsAndConditions ? turnData?.book_notices ?? [] : undefined}
        receiptLink={receiptLinkData}
        onBuildReceiptLink={onBuildReceiptLink}
        doctor={redesignDoctor}
        doctorSlug={redesignDoctorSlug}
        statusText={redesignStatusText}
        actions={redesignActions}
        viewer={redesignViewer}
        ready={redesignReady}
        refund={redesignRefund}
      />
    );

  return (
    <div className="flex flex-col space-y-6">
      {/* visit-price preview, or a prepaid booking of a rolled-out office: is anything left to pay in the office */}
      {!loading && !isConsultReceipt && !turnData?.is_online_visit && !turnData?.is_deleted && (
        <VisitPaidNote
          slug={turnData?.doctor?.slug}
          full
          bookTime={turnData?.book_time}
          bookId={bookId ?? turnData?.book_id}
          refCode={turnData?.reference_code}
          doctorName={turnData?.doctor?.display_name}
          visitTime={turnData?.book_time_string}
        />
      )}
      <div className="flex flex-col pt-1 border border-solid divide-y rounded-lg divide-dashed border-slate-200 divide-slate-100">
        {loading && (
          <>
            <div className="flex items-center justify-between px-5 py-3">
              <Skeleton w="10rem" h="1.1rem" rounded="full" />
              <Skeleton w="5rem" h="1.1rem" rounded="full" />
            </div>
            <div className="flex items-center justify-between px-5 py-3">
              <Skeleton w="6rem" h="1.1rem" rounded="full" />
              <Skeleton w="5rem" h="1.1rem" rounded="full" />
            </div>
            <div className="flex items-center justify-between px-5 py-3">
              <Skeleton w="8rem" h="1.1rem" rounded="full" />
              <Skeleton w="5rem" h="1.1rem" rounded="full" />
            </div>
            <div className="flex items-center justify-between px-5 py-3">
              <Skeleton w="12rem" h="1.1rem" rounded="full" />
              <Skeleton w="5rem" h="1.1rem" rounded="full" />
            </div>
          </>
        )}
        {!loading &&
          turnDetailsData({
            data: {
              bookTime: turnData.book_time_string,
              centerName: turnData.center?.name,
              trackingCode: turnData.reference_code,
              waitingTime: turnData?.center?.waiting_time,
              centerPhone: turnData?.center?.display_number,
              address: turnData?.center?.address,
              turnStatus: turnData?.book_status,
              isDeleted: turnData?.is_deleted,
              // Feature on: never show legacy "days". Loading → skeleton; ready → API days (from hours ÷ 24) or 1-day fallback.
              // While resolving canonical slug, hide legacy days so GB targeting can catch up.
              durationConversation: shouldShowLifecycleDays
                ? String(chatLifecycleDays)
                : useChatLifecycleDuration || hideLegacyDurationWhileResolving
                  ? undefined
                  : turnData?.duration_conversation_doctor,
              durationConversationUnit: 'days',
              durationConversationLoading: isChatLifecycleDurationPending || hideLegacyDurationWhileResolving,
              useDoctorAccompanimentLabel: useChatLifecycleDuration,
              doctorName: turnData?.doctor?.display_name,
              isPsychologist: isPsychologistExpertiseName(turnData?.doctor?.display_expertise),
              doctorPhone: turnData.selected_online_visit_channel?.type
                ? turnData.selected_online_visit_channel.channel
                : turnData.doctor?.online_visit_channels?.[0]?.channel,
              onlineChannel: turnData.selected_online_visit_channel?.type
                ? turnData.selected_online_visit_channel?.type
                : turnData.doctor?.online_visit_channels?.[0]?.type,
              messengerList: messengers,
              centerId: centerId,
              bookId: bookId ?? turnData?.book_id,
              receiptLink: receiptLinkData ? { ...receiptLinkData, onBuild: onBuildReceiptLink } : undefined,
              patientInfo: {
                name: `${turnData?.patient?.name} ${turnData?.patient?.family}`,
                cell: turnData?.patient?.cell,
                nationalCode: turnData?.patient?.national_code,
                selectServeis: turnData?.services?.[0]?.title,
              },
              service: turnData?.services?.[0],
              channels: turnData?.doctor?.online_visit_channels,
              selectedChannel: turnData.selected_online_visit_channel,
              ...(customize.showTermsAndConditions && {
                rules: isConsultReceipt
                  ? specialServiceInfo?.messenger
                    ? specialServiceInfo?.rules
                    : turnData.selected_online_visit_channel?.type
                      ? [
                        `لطفا <b>قبض نوبت</b> خود را در <b>${messengers[turnData.selected_online_visit_channel?.type]?.text
                        }</b> برای پزشک ارسال کنید و وارد گفت‌وگو شوید.`,
                      ]
                      : turnData?.doctor?.online_visit_channels?.[0]?.type === VisitChannels.igap
                        ? [
                          ' در <b>زمان نوبت</b> با شما <b>تماس تلفنی</b> گرفته خواهد شد.',
                          '  در صورت نیاز به ارسال مستندات درمانی (آزمایش،سونوگرافی و...) لطفا در<b>آی گپ</b> عضو شوید و با <b>ارسال قبض نوبتتان</b> به پزشک، با او وارد گفت‌وگو شوید.',
                        ]
                        : [
                          'در زمان نوبت با شما<b> تماس تلفنی</b> برقرار خواهد شد.',
                          ' در صورت نیاز، مستندات (آزمایش، نسخه، سونوگرافی) خود را در <b>پیام رسان مورد نظر پزشک</b> ارسال نمایید.',
                        ]
                  : bookNotices,
              }),
            },
            centerType: turnData.is_online_visit ? CenterType.consult : CenterType.clinic,
            metaData: { messengerButtonType, possibilityBeingVisited },
          }).map(item => (
            <div key={item.id} className="px-5 py-3">
              <BaseRow data={item as any} key={item.id} />
            </div>
          ))}
      </div>
    </div>
  );
};
export default BookInfo;
