import Alert from '@/common/components/atom/alert';
import Skeleton from '@/common/components/atom/skeleton';
import Copy from '@/common/components/atom/copy';
import Text from '@/common/components/atom/text/text';
import InfoIcon from '@/common/components/icons/info';
import { WarningIcon } from '@/common/components/icons/warning';
import { formatOnlineVisitPatientBookTime } from '@/modules/booking/utils/onlineVisitPatientDisplayTime';
import MessengerButton from '@/modules/myTurn/components/messengerButton/messengerButton';
import { BookStatus } from '@/modules/myTurn/types/bookStatus';
import { CenterType } from '@/modules/myTurn/types/centerType';
import { createElement } from 'react';

type Patient = {
  name: string;
  cell: string;
  nationalCode: string;
  selectServeis: string;
};

type MessengerDataType = {
  text: string;
  id: string;
  image?: string;
};
interface TurnDetailsDataParam {
  data: {
    bookTime: string;
    waitingTime?: string;
    turnStatus?: string;
    trackingCode: string;
    doctorPhone?: string;
    onlineChannel?: string;
    durationConversation?: string;
    durationConversationUnit?: 'days' | 'hours';
    durationConversationLoading?: boolean;
    /** When true, label is «مدت همراهی پزشک» instead of «مدت زمان گفت‌وگو». */
    useDoctorAccompanimentLabel?: boolean;
    centerName: string;
    /** On-demand receipt short link — built only when the row is clicked. */
    receiptLink?: {
      status: 'idle' | 'building' | 'ready' | 'error';
      url?: string;
      onBuild?: () => void;
    };
    centerPhone?: string;
    address?: string;
    centerId: string;
    bookId?: string;
    patientInfo: Patient;
    rules?: string[];
    messengerList?: Record<string, MessengerDataType>;
    selectedChannel?: any;
    isDeleted?: boolean;
    doctorName?: string;
    /** Psychologist: «نام درمانگر» instead of «نام پزشک». */
    isPsychologist?: boolean;
    channels?: Record<string, any>[],
    service?: any
  };
  centerType: CenterType;
  metaData?: {
    messengerButtonType?: string;
    possibilityBeingVisited?: boolean;
  };
}

export const turnDetailsData = ({ data, centerType, metaData }: TurnDetailsDataParam) => {
  const {
    bookTime,
    trackingCode,
    onlineChannel,
    waitingTime,
    centerName,
    centerPhone,
    address,
    centerId,
    bookId,
    patientInfo,
    rules,
    doctorPhone,
    durationConversation,
    durationConversationUnit = 'days',
    durationConversationLoading,
    useDoctorAccompanimentLabel,
    turnStatus,
    messengerList,
    selectedChannel,
    isDeleted,
    doctorName,
    channels,
    service,
    receiptLink
  } = data;

  // The receipt short link builds only when the row is clicked; until then the
  // value is a link-styled prompt, while building it is inert text, and once
  // ready it is the short link itself with the copy affordance (RowText).
  const receiptLinkRow = () => {
    if (receiptLink?.status === 'ready') {
      return {
        id: 14,
        name: 'لینک قبض نوبت',
        value: receiptLink.url,
        copyable: true,
        shouldShow: true,
        type: 'Text',
        isBoldValue: false,
      };
    }
    // Idle/error and building states render the SAME Copy atom as the ready
    // state (identical DOM ⇒ identical row height); onClick replaces the copy
    // handler so clicking starts the build, and while building the row is
    // inert and dimmed.
    const isBuilding = receiptLink?.status === 'building';
    return {
      id: 14,
      name: 'لینک قبض نوبت',
      value: createElement(
        Copy,
        {
          value: receiptLink?.url ?? '',
          className: isBuilding ? 'pointer-events-none opacity-60' : undefined,
          onClick: () => !isBuilding && receiptLink?.onBuild?.(),
        },
        createElement(
          Text,
          { fontWeight: 'medium', fontSize: 'sm' },
          isBuilding ? 'در حال ساخت لینک...' : 'کپی لینک قبض',
        ),
      ),
      shouldShow: true,
      type: 'Text',
      isBoldValue: false,
    };
  };

  if (service?.service_type_id == 9) {
    const isOnlineVisit = centerType === CenterType.consult;
    return [
      {
        id: 1,
        name: isOnlineVisit ? 'زمان ارتباط با پزشک' : 'زمان دقیق نوبت',
        value: isOnlineVisit
          ? formatOnlineVisitPatientBookTime(bookTime)
          : bookTime,
        type: 'Text',
        isBoldValue: true,
        calendarEvent: bookId ? { bookId, centerId } : undefined,
      },
      {
        id: 3,
        name: 'کد پیگیری',
        value: trackingCode,
        type: 'Text',
        isBoldValue: false,
      },
      receiptLinkRow(),
      {
        id: 5,
        name: 'توضیحات',
        value:
          createElement(Alert, {
            severity: 'warning',
            className: 'p-3 text-amber-800 text-sm',
          }, createElement('div', { className: 'flex items-start gap-2' },
            createElement(WarningIcon, { className: 'w-5 h-5 min-w-5 text-amber-800' }),
            createElement('span', null,
              createElement('span', { className: 'text-amber-800 font-semibold' }, 'نکته مهم:'),
              ' ',
              createElement('span', { className: 'text-black' }, 'این نوبت کاملاً آنلاین است و نیازی به مراجعه  حضوری به بیمارستان نیست.'),
            ),
          )),
        type: 'Label',
        isBoldValue: true,
      },
      {
        id: 6,
        name: 'نوع خدمت',
        value: service.title,
        type: 'Text',
        isBoldValue: false,
      },
      {
        id: 7,
        name: "مرکز درمانی",
        value: centerName,
        type: 'Text',
        isBoldValue: false,
      },
      {
        id: 8,
        name: 'اطلاعات مراجعه‌کننده',
        value: [
          {
            name: 'نام مراجعه‌کننده',
            value: patientInfo.name,
            type: 'Text',
          },
          {
            name: 'کدملی',
            value: patientInfo.nationalCode,
            type: 'Text',
          },
          {
            name: 'شماره موبایل',
            value: patientInfo.cell,
            type: 'Text',
          },
        ],
        type: 'Accordion',
        isOpen: false,
      },
      {
        id: 9,
        name: 'قوانین',
        value: rules?.map((items, index) => ({
          id: index,
          value: items,
          type: 'Label',
        })),
        type: 'Accordion',
      },
    ]
  }

  const lists = [
    {
      id: 1,
      name: centerType === CenterType.consult ? 'زمان ارتباط با پزشک' : 'زمان تقریبی نوبت',
      value: centerType === CenterType.consult
        ? formatOnlineVisitPatientBookTime(bookTime)
        : bookTime,
      shouldShow: turnStatus !== BookStatus.requested,
      type: 'Text',
      isBoldValue: true,
      calendarEvent: bookId ? { bookId, centerId } : undefined,
    },
    {
      id: 17,
      name: 'نام پیام رسان',
      value: onlineChannel && messengerList?.[onlineChannel]?.text,
      shouldShow: centerType === CenterType.consult && channels && !channels?.some?.(item => item.type == 'whatsapp'),
      type: 'Text',
      isBoldValue: true,
    },
    {
      id: 13,
      name: `شماره ${messengerList?.[onlineChannel ?? '']?.text} پزشک`,
      value: doctorPhone,
      shouldShow: centerType === CenterType.consult && channels && !channels?.some?.(item => item.type == 'whatsapp'),
      type: 'Text',
      isBoldValue: false,
    },
    {
      id: 2,
      value: createElement(MessengerButton, {
        channel: selectedChannel,
        colorFull: true,
      }),
      shouldShow:
        metaData?.messengerButtonType === 'COLOR_FULL' &&
        metaData?.possibilityBeingVisited &&
        centerType === CenterType.consult &&
        !isDeleted &&
        onlineChannel,
      type: 'Label',
      isBoldValue: true,
    },
    {
      id: 2,
      name: 'توضیحات',
      value:
        turnStatus === BookStatus.requested
          ? `کاربر گرامی درخواست شما ثبت شد اما این درخواست به منزله ثبت و قطعی شدن نوبت شما نمی باشد. نتیجه درخواست و زمان دقیق مراجعه شما پس از بررسی توسط مرکز درمانی از طریق پیامک به شما اطلاع داده می شود. همینطور شما میتوانید وضعیت درخواست خود را از طریق صفحه نوبت های من مشاهده کنید.`
          : 'زمان نوبت اعلام شده، برای حضور در مرکز درمانی بوده و با زمان ویزیت تفاوت دارد.',
      shouldShow: centerType == CenterType.clinic,
      icon: createElement(InfoIcon, {
        className: 'text-orange-500',
      }),
      type: 'Label',
      isBoldValue: true,
    },
    {
      id: 3,
      name: useDoctorAccompanimentLabel ? 'مدت همراهی پزشک' : 'مدت زمان گفت‌وگو',
      value: durationConversationLoading
        ? createElement(Skeleton, { w: '4.5rem', h: '1rem', rounded: 'full' })
        : `تا ${durationConversation} ${durationConversationUnit === 'hours' ? 'ساعت' : 'روز'}`,
      shouldShow: centerType === CenterType.consult && (!!durationConversation || !!durationConversationLoading),
      type: 'Text',
      isBoldValue: true,
    },
    {
      id: 12,
      name: 'کد پیگیری',
      value: trackingCode,
      shouldShow: trackingCode,
      type: 'Text',
      isBoldValue: false,
    },
    {
      id: 4,
      name: ` میانگین زمان انتظار در مرکز`,
      value: waitingTime,
      shouldShow: !!waitingTime && centerType === CenterType.clinic && turnStatus !== BookStatus.requested,
      type: 'Text',
      isBoldValue: false,
    },
    {
      id: 6,
      name: 'نام مرکز',
      value: centerName,
      shouldShow: centerType !== CenterType.consult,
      type: 'Text',
      isBoldValue: false,
    },
    {
      id: 6,
      name: data.isPsychologist ? 'نام درمانگر' : 'نام پزشک',
      value: doctorName,
      shouldShow: centerType !== CenterType.consult,
      type: 'Text',
      isBoldValue: false,
    },
    {
      id: 7,
      name: 'تماس با مرکز درمانی',
      value: centerPhone,
      buttonAction: () => {
        return (location.href = `tel:${centerPhone}`);
      },
      shouldShow: !!centerPhone && centerType === CenterType.clinic,
      type: 'Button',
    },
    {
      id: 8,
      name: 'آدرس مرکز',
      value: address,
      shouldShow: centerId !== '5532',
      type: 'Text',
      isBoldValue: false,
    },
    {
      id: 12,
      name: 'خدمت',
      value: patientInfo.selectServeis,
      shouldShow: centerType === CenterType.clinic && turnStatus !== BookStatus.requested,
      type: 'Text',
      isBoldValue: false,
    },
    receiptLinkRow(),
    {
      id: 15,
      name: 'اطلاعات مراجعه‌کننده',
      value: [
        {
          name: 'نام مراجعه‌کننده',
          value: patientInfo.name,
          type: 'Text',
        },
        {
          name: 'کدملی',
          value: patientInfo.nationalCode,
          type: 'Text',
        },
        {
          name: 'شماره موبایل',
          value: patientInfo.cell,
          type: 'Text',
        },
      ],
      shouldShow: turnStatus !== BookStatus.requested,
      type: 'Accordion',
      isOpen: centerType !== CenterType.consult,
    },
    {
      id: 15,
      name: centerType === CenterType.consult ? 'نحوه ویزیت آنلاین' : 'قوانین',
      value: rules?.map((items, index) => ({
        id: index,
        value: items,
        type: 'Label',
      })),
      shouldShow: !!rules && centerType === CenterType.clinic,
      type: 'Accordion',
    },
    {
      id: 16,
      name: 'نحوه ویزیت آنلاین',
      value: rules,
      shouldShow: false,
      type: 'Label',
    },
  ];

  return lists.filter(({ shouldShow }) => shouldShow);
};
