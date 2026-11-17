import { useFeatureIsOn } from '@growthbook/growthbook-react';
import { getDoctorMedicalCode } from '@/common/apis/services/doctor/getDoctorMedicalCode';
import Avatar from '@/common/components/atom/avatar';
import AppBar from '@/common/components/layouts/appBar';
import NotificationBell from '@/common/components/layouts/notificationBell';
import {
  SETTINGS_PAGE_BG,
  SettingsActionRow,
  SettingsBarActionHost,
  SettingsRow,
  SettingsSection,
} from '@/common/components/settings/settingsList';
import useIsNewAppShell from '@/common/hooks/useIsNewAppShell';
import useCustomize from '@/common/hooks/useCustomize';
import usePwa from '@/common/hooks/usePwa';
import useShare from '@/common/hooks/useShare';
import classNames from '@/common/utils/classNames';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { useSupportLink } from '@/modules/hami/supportLink';
import { useActingDoctor } from '@/modules/doctorPanel/secretary/gateway';
import { ProLogoIcon } from './profileSettings/ProLogo';
import { ProNameBadge, SparkField } from './profileSettings/Sparkles';
import { useQuery } from '@tanstack/react-query';
import {
  Bell,
  CalendarDays,
  Code2,
  Camera,
  Database,
  ExternalLink,
  FilePen,
  FileText,
  Headphones,
  Heart,
  HelpCircle,
  Image as ImageIcon,
  KeyRound,
  LogOut,
  type LucideIcon,
  MessagesSquare,
  MessageSquareText,
  MoreVertical,
  Pencil,
  PieChart,
  QrCode,
  RefreshCw,
  Share2,
  ShieldCheck,
  Smartphone,
  Star,
  Trash2,
  UserRound,
  UserRoundCog,
  UserRoundPlus,
  Users,
  Wallet,
} from 'lucide-react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/router';
import { toast } from 'react-hot-toast';
import { ComponentType, ReactNode, useEffect, useRef, useState } from 'react';
import { useAuthMe } from '../apis/doctorAccount';
import { shouldShowPrescriptionInsuranceUi } from '../apis/prescriptionInsurances';
import { formatMobile } from '../utils/formatMobile';
import { checkPickedImage, freshPhotoUrl, photoFingerprint, uploadProfileImage } from '../utils/profileImage';
import AvatarCropSheet from './profileSettings/AvatarCropSheet';
import { DsDrawer } from './DsDrawer';
import { SecretaryNumberSheet } from './profileSettings/SecretaryNumberSheet';
import { getSecretaryNumber, secretaryNumberKey } from '../apis/secretaryNumber';
import DoctorAvatarLightbox from '@/modules/profile/components/head/doctorAvatarLightbox';
import { clearDoctorHomePersistedCache } from '../utils/doctorHomeQueryPersist';
import { usePlusSubscription } from './profileSettings/PlusSubscriptionPanel';
import { getDoctorProfileName } from '@/common/apis/services/doctor/getDoctorProfileName';

/**
 * Doctor «پروفایل» tab of the new app's floating nav (/_/profile), laid out like Telegram's
 * Settings tab (owner's references, 2026-10-13/14: Telegram Android + Eitaa settings):
 * - the app's shared AppBar («پروفایل») with QR and ⋮ actions; sub-screens use it with a back arrow
 * - big round photo with a camera badge, name, muted phone line
 * - one card of category rows (round colored icon, title, muted subtitle; no chevrons/dividers),
 *   then a «راهنمایی» card, then the app version
 * - every row opens a full screen with a back arrow (not a sheet), kept in the URL (`?screen=`)
 *   so Android back closes it.
 * Account-level only (owner): nothing that lives on the doctor home (stats, practice settings,
 * bills, reviews, apps). The Nelson features that aren't the public profile are rebuilt here in
 * profileSettings/ — doctors are never sent to Nelson (owner, 2026-10-14).
 */

type ScreenProps = { onClose: () => void; onOpenDeskKit?: () => void; onOpen?: (screen: ScreenId) => void };

const SCREENS = {
  account: { title: 'حساب کاربری' },
  notifications: {
    title: 'اعلان‌ها و پیامک‌ها',
    Component: dynamic(() => import('./profileSettings/NotificationsPanel')) as ComponentType<ScreenProps>,
  },
  qr: {
    title: 'کد QR صفحهٔ من',
    Component: dynamic(() => import('./profileSettings/QrCodePanel')) as ComponentType<ScreenProps>,
  },
  deskKit: {
    title: 'نسخهٔ چاپی برای مطب',
    Component: dynamic(() => import('./profileSettings/DeskKitPanel')) as ComponentType<ScreenProps>,
  },
  mobile: {
    title: 'تغییر شماره موبایل',
    Component: dynamic(() => import('./profileSettings/ChangeMobilePanel')) as ComponentType<ScreenProps>,
  },
  security: {
    title: 'حریم خصوصی و امنیت',
    Component: dynamic(() => import('./profileSettings/SecurityPanel')) as ComponentType<ScreenProps>,
  },
  secretaries: {
    title: 'منشی‌ها',
    Component: dynamic(() => import('./profileSettings/SecretariesPanel')) as ComponentType<ScreenProps>,
  },
  twoFactor: {
    title: 'تأیید دومرحله‌ای گفت‌وگو',
    Component: dynamic(() => import('./profileSettings/TwoFactorPanel')) as ComponentType<ScreenProps>,
  },
  chat: {
    title: 'گفت‌وگو',
    Component: dynamic(() => import('./profileSettings/ChatSettingsPanel')) as ComponentType<ScreenProps>,
  },
  autoReply: {
    title: 'پاسخ خودکار',
    Component: dynamic(() => import('./profileSettings/AutoReplyPanel')) as ComponentType<ScreenProps>,
  },
  quickReplies: {
    title: 'پاسخ‌های سریع',
    Component: dynamic(() => import('./profileSettings/QuickRepliesPanel')) as ComponentType<ScreenProps>,
  },
  smartAssistant: {
    title: 'دستیار هوشمند',
    Component: dynamic(() => import('./profileSettings/SmartAssistantPanel')) as ComponentType<ScreenProps>,
  },
  chatClose: {
    title: 'بستن گفت‌وگو',
    Component: dynamic(() => import('./profileSettings/ChatCloseRulesPanel')) as ComponentType<ScreenProps>,
  },
  password: {
    title: 'رمز عبور ثابت',
    Component: dynamic(() => import('./profileSettings/StaticPasswordPanel')) as ComponentType<ScreenProps>,
  },
  prescription: {
    title: 'نسخهٔ الکترونیک',
    Component: dynamic(() => import('./profileSettings/PrescriptionInsurancePanel')) as ComponentType<ScreenProps>,
  },
  payment: {
    title: 'تنظیمات پرداخت',
    Component: dynamic(() => import('./profileSettings/PaymentSettingsPanel')) as ComponentType<ScreenProps>,
  },
  paymentCard: {
    title: 'ثبت با شماره کارت',
    Component: dynamic(() =>
      import('./profileSettings/PaymentSettingsPanel').then(m => m.PaymentCardPanel as ComponentType<any>),
    ) as ComponentType<ScreenProps>,
  },
  paymentIban: {
    title: 'ثبت با شماره شبا',
    Component: dynamic(() =>
      import('./profileSettings/PaymentSettingsPanel').then(m => m.PaymentIbanPanel as ComponentType<any>),
    ) as ComponentType<ScreenProps>,
  },
  paymentProfile: {
    title: 'اطلاعات حقوقی',
    Component: dynamic(() =>
      import('./profileSettings/PaymentSettingsPanel').then(m => m.PaymentProfilePanel as ComponentType<any>),
    ) as ComponentType<ScreenProps>,
  },
  storage: { title: 'داده‌ها و ذخیره‌سازی' },
  profileEdit: { title: 'ویرایش پروفایل' },
  plus: {
    title: 'اشتراک پرو',
    Component: dynamic(() => import('./profileSettings/PlusSubscriptionPanel')) as ComponentType<ScreenProps>,
  },
  apiKey: {
    title: 'کلید API',
    Component: dynamic(() => import('./profileSettings/ApiKeyPanel')) as ComponentType<ScreenProps>,
  },
  rules: {
    title: 'قوانین پذیرش۲۴ برای پزشکان',
    Component: dynamic(() => import('./profileSettings/DoctorRulesPanel')) as ComponentType<ScreenProps>,
  },
};
type ScreenId = keyof typeof SCREENS;
const isScreenId = (value: unknown): value is ScreenId => typeof value === 'string' && value in SCREENS;

const DOCTOR_PROFILE_FRAME_SRC = 'https://providers.paziresh24.com/app/profile';

const IconButton = ({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) => (
  <button
    type="button"
    aria-label={label}
    onClick={onClick}
    className="flex h-12 w-12 items-center justify-center rounded-full text-[#222] active:bg-black/[0.06]"
  >
    {children}
  </button>
);

/** Telegram-style pushed screen with the app's shared AppBar; covers the bottom nav. */
const SubScreen = ({ title, onBack, children }: { title: string; onBack: () => void; children: ReactNode }) => {
  // Telegram/Eitaa (measured on the phone): the bar has the page colour at rest and turns white only once content scrolls under it.
  const [scrolled, setScrolled] = useState(false);
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onScroll={event => setScrolled(event.currentTarget.scrollTop > 2)}
      className={classNames(
        'fixed inset-0 z-50 flex flex-col overflow-y-auto overscroll-contain animate-[profileScreenIn_220ms_cubic-bezier(0.2,0,0,1)]',
        SETTINGS_PAGE_BG,
      )}
    >
      <SettingsBarActionHost
        renderBar={done => (
          <AppBar
            title={title}
            backButton
            onBackClick={onBack}
            notification={false}
            largeTitle
            className={classNames(
              'shrink-0 !shadow-none transition-colors duration-150',
              scrolled ? '!bg-white shadow-[0_1px_0_rgba(0,0,0,0.06)]' : '!bg-[#F2F2F2]',
            )}
            actionButton={done}
          />
        )}
      >
        <div className="mx-auto flex w-full max-w-lg flex-1 flex-col px-3 pb-6 pt-1">{children}</div>
      </SettingsBarActionHost>
    </div>
  );
};

/** The doctor's page editor (biography, expertise, photo, offices) is the providers app; shown in place, not as a separate dashboard page. */
/** Leaving the editor: the photo may have been changed in there, so the header (and every avatar fed by the store) re-reads it. */
const refreshOwnPhoto = async () => {
  const { info, setUserInfo } = useUserInfoStore.getState();
  if (!info?.id) return;
  const image = await freshPhotoUrl(info.id);
  if (image) setUserInfo({ ...useUserInfoStore.getState().info, image });
};

const ProfileEditFrame = () => {
  const [loading, setLoading] = useState(true);
  // While the editor is open the page behind it (nav bar, header) should already show a newly uploaded photo.
  useEffect(() => {
    const id = useUserInfoStore.getState().info?.id;
    let baseline: string | null = null;
    let stopped = false;
    const tick = async () => {
      if (!id || stopped) return;
      const now = await photoFingerprint(id);
      if (stopped || !now) return;
      if (baseline !== null && baseline !== now) void refreshOwnPhoto();
      baseline = now;
    };
    void tick();
    const timer = setInterval(tick, 4000);
    return () => {
      stopped = true;
      clearInterval(timer);
      void refreshOwnPhoto();
    };
  }, []);
  return (
    <div className="-mx-3 -mt-1 -mb-6 flex-1">
      {loading && (
        <div className="flex h-40 items-center justify-center">
          <span className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" aria-hidden />
        </div>
      )}
      <iframe
        title="ویرایش پروفایل"
        src={DOCTOR_PROFILE_FRAME_SRC}
        onLoad={() => setLoading(false)}
        className={classNames('h-[calc(100dvh-56px)] w-full border-0 bg-white', loading && 'hidden')}
      />
    </div>
  );
};

const toFa = (value: string | number) => String(value).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);

const formatBytes = (bytes: number) => {
  if (bytes < 1024) return 'کمتر از ۱ کیلوبایت';
  const kb = bytes / 1024;
  if (kb < 1024) return `${toFa(Math.round(kb))} کیلوبایت`;
  const mb = kb / 1024;
  return `${toFa((mb < 10 ? mb.toFixed(1) : Math.round(mb)).toString().replace('.', '٫'))} مگابایت`;
};

const localStorageBytes = () => {
  try {
    let total = 0;
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i) ?? '';
      total += (key.length + (localStorage.getItem(key)?.length ?? 0)) * 2;
    }
    return total;
  } catch {
    return 0;
  }
};

type StorageUsage = { total: number; files: number; data: number };

/** «داده‌ها و ذخیره‌سازی»: what the app keeps on this phone, and two separate clean-ups that never sign you out. */
const StorageScreen = ({ appVersion }: { appVersion: string | null }) => {
  const [usage, setUsage] = useState<StorageUsage | null>(null);
  const [freed, setFreed] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  const measure = () =>
    navigator.storage
      ?.estimate?.()
      .then(estimate => {
        const details = ((estimate as any).usageDetails ?? {}) as Record<string, number>;
        const files = details.caches ?? 0;
        const data = (details.indexedDB ?? 0) + localStorageBytes();
        const next = { total: estimate.usage ?? files + data, files, data };
        setUsage(next);
        return next;
      })
      .catch(() => {
        const next = { total: 0, files: 0, data: localStorageBytes() };
        setUsage(next);
        return next;
      });
  useEffect(() => {
    measure();
  }, []);

  /** One clean-up for everything the app can rebuild; the login and settings stay. */
  const clearAll = async () => {
    setBusy(true);
    const before = usage?.total ?? 0;
    try {
      if ('caches' in window) await Promise.all((await caches.keys()).map(key => caches.delete(key)));
      clearDoctorHomePersistedCache();
    } finally {
      const after = await measure();
      setFreed(Math.max(0, before - (after?.total ?? 0)));
      setBusy(false);
    }
  };

  const nothingToClear = !!usage && usage.files + usage.data === 0;

  return (
    <div className="flex flex-col gap-3">
      <SettingsSection
        title="فضای اشغال‌شده روی این گوشی"
        footer="این‌ها نسخهٔ موقتی‌اند و هر وقت پاک شوند دوباره ساخته می‌شوند؛ اطلاعات حساب و نوبت‌های شما روی سرور است و از بین نمی‌رود."
      >
        <SettingsRow icon={PieChart} iconColor="bg-indigo-500" title="مجموع" value={usage ? formatBytes(usage.total) : undefined} />
        <SettingsRow
          icon={ImageIcon}
          iconColor="bg-sky-500"
          title="تصویرها و فایل‌ها"
          subtitle="عکس پزشکان و فایل‌های صفحه‌ها برای باز شدن سریع‌تر"
          value={usage ? formatBytes(usage.files) : undefined}
        />
        <SettingsRow
          icon={Database}
          iconColor="bg-amber-500"
          title="اطلاعات صفحه‌ها"
          subtitle="مثل فهرست نوبت‌ها که فوری نشان داده می‌شود"
          value={usage ? formatBytes(usage.data) : undefined}
        />
      </SettingsSection>

      <SettingsSection
        footer={
          freed !== null
            ? freed > 0
              ? `${formatBytes(freed)} آزاد شد. وارد حساب می‌مانید.`
              : 'چیزی برای پاک کردن نبود. وارد حساب می‌مانید.'
            : 'وارد حساب می‌مانید. بار اول بعد از پاک کردن، صفحه‌ها کمی دیرتر باز می‌شوند.'
        }
      >
        <SettingsActionRow
          icon={Trash2}
          title={nothingToClear ? 'حافظهٔ موقت خالی است' : 'پاک کردن حافظهٔ موقت'}
          onClick={clearAll}
          loading={busy}
          disabled={nothingToClear}
        />
      </SettingsSection>

      <SettingsSection title="اگر صفحه‌ای درست باز نمی‌شود" footer="اپ را دوباره باز می‌کند تا آخرین نسخهٔ صفحه‌ها را بگیرد.">
        <SettingsActionRow icon={RefreshCw} title="بارگذاری دوبارهٔ برنامه" onClick={() => location.reload()} />
        <SettingsRow
          icon={Smartphone}
          iconColor="bg-green-500"
          title="نسخهٔ برنامه"
          value={appVersion ? <bdi dir="ltr">{appVersion}</bdi> : 'وب'}
        />
      </SettingsSection>
    </div>
  );
};

export const DoctorProfileSettings = () => {
  const router = useRouter();
  const acting = useActingDoctor();
  const user = useUserInfoStore(state => state.info);
  const logout = useUserInfoStore(state => state.logout);
  const isLogin = useUserInfoStore(state => state.isLogin);
  const customize = useCustomize(state => state.customize);
  const supportLink = useSupportLink();
  const isApp = useIsNewAppShell();
  // «منشی‌ها» is part of the product for every doctor: no flag decides it.
  const secretaryFeature = true;
  const { getRatingAppLink } = usePwa();
  const share = useShare();
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [appVersion, setAppVersion] = useState<string | null>(null);
  // Screens opened from this page push a history entry; a screen opened from a shared URL doesn't.
  const pushedScreens = useRef(0);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 110);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const screen = isScreenId(router.query.screen) ? router.query.screen : null;

  useEffect(() => {
    try {
      setAppVersion(localStorage.getItem('app:version_name'));
    } catch {
      // storage blocked: no version line
    }
  }, []);

  useEffect(() => {
    if (!screen) return;
    // The page under a pushed screen must not scroll with it.
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = overflow;
    };
  }, [screen]);

  const openScreen = (id: ScreenId) => {
    pushedScreens.current += 1;
    router.push({ query: { ...router.query, screen: id } }, undefined, { shallow: true, scroll: false });
  };
  const closeScreen = () => {
    if (pushedScreens.current > 0) {
      pushedScreens.current -= 1;
      router.back();
      return;
    }
    const { screen: _screen, ...query } = router.query;
    router.replace({ query }, undefined, { shallow: true, scroll: false });
  };

  // Pro is shown only to a doctor who has it running: the row, and sparks around the photo.
  const plusSubscription = usePlusSubscription().data;
  const hasPro = !!plusSubscription?.active;

  const accountName = `${user.name ?? ''} ${user.family ?? ''}`.trim();
  const slug = user.provider?.slug;
  // Some doctors' accounts have no name while their profile does: show the profile's name then.
  const profileName = useQuery(['doctorProfileName', slug], () => getDoctorProfileName(slug as string), {
    enabled: !accountName && !!slug,
    staleTime: Infinity,
    retry: false,
  }).data;
  const fullName = accountName || profileName || '';
  const profileUrl = slug ? `https://www.paziresh24.com/dr/${slug}/` : null;
  const editProfile = () => openScreen('profileEdit');

  // The secretary's mobile gets the appointment SMS meant for the secretary; it is also asked for in the SMS settings.
  const secretaryNumber = useQuery(secretaryNumberKey, getSecretaryNumber, { retry: false, staleTime: 60_000 });
  const [secretarySheetOpen, setSecretarySheetOpen] = useState(false);

  // Changing the photo happens right here: pick → crop → the new photo shows at once while it uploads.
  const setUserInfo = useUserInfoStore(state => state.setUserInfo);
  const avatarInput = useRef<HTMLInputElement>(null);
  const [pickedImage, setPickedImage] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [avatarMenuOpen, setAvatarMenuOpen] = useState(false);
  const [photoOpen, setPhotoOpen] = useState(false);
  const hasPhoto = !!(avatarPreview ?? user.image);
  const fullPhotoUrl = (avatarPreview ?? user.image ?? '').replace(/([?&])p=thumb&?/, '$1').replace(/[?&]$/, '');
  const pickAvatar = (file?: File) => {
    if (!file) return;
    const problem = checkPickedImage(file);
    if (problem) {
      toast.error(problem === 'type' ? 'فقط عکس JPG، PNG یا WebP قابل قبول است' : 'حجم عکس بیشتر از ۱۵ مگابایت است');
      return;
    }
    setPickedImage(file);
  };
  const submitAvatar = async (cropped: File) => {
    setPickedImage(null);
    const preview = URL.createObjectURL(cropped);
    setAvatarPreview(preview);
    try {
      await uploadProfileImage(cropped);
      setUserInfo({ ...user, image: `https://pic.paziresh24.com/api/image/${user.id}?t=${Date.now()}` });
    } catch (error) {
      const status = (error as { response?: { status?: number } })?.response?.status;
      toast.error(
        status === 401 || status === 403
          ? 'نشست شما منقضی شده؛ دوباره وارد شوید'
          : status === 413
          ? 'حجم عکس زیاد است'
          : `آپلود عکس انجام نشد؛ دوباره تلاش کنید${status ? ` (${status})` : ' (اتصال)'}`,
      );
    } finally {
      setAvatarPreview(null);
      URL.revokeObjectURL(preview);
    }
  };
  const loginMobile = (user.username || user.cell) ?? '';
  const authMe = useAuthMe();
  // Psychologists have no insurer e-prescription (Nelson hides the section for them).
  const medicalCode = useQuery(['doctorMedicalCode', slug], () => getDoctorMedicalCode(slug as string), {
    enabled: !!slug,
    staleTime: Infinity,
  });
  const showPrescription = medicalCode.isSuccess && shouldShowPrescriptionInsuranceUi(medicalCode.data?.medical_code);

  const renderScreen = (id: ScreenId) => {
    if (id === 'account') {
      return (
        <div className="flex flex-col gap-3">
          <SettingsSection title="اطلاعات شما" footer="شماره موبایل و رمز عبور برای ورود به حساب پذیرش۲۴ است.">
            <SettingsRow
              icon={Smartphone}
              iconColor="bg-green-500"
              title={loginMobile ? <bdi dir="ltr">{formatMobile(loginMobile)}</bdi> : 'شماره موبایل'}
              subtitle="برای تغییر شماره موبایل بزنید"
              onClick={() => openScreen('mobile')}
            />
            <SettingsRow
              icon={UserRoundPlus}
              iconColor="bg-teal-500"
              title="شمارهٔ منشی"
              subtitle="پیامک نوبت‌های منشی به این شماره می‌رود"
              value={
                secretaryNumber.isSuccess ? (
                  secretaryNumber.data ? (
                    <bdi dir="ltr">{formatMobile(secretaryNumber.data)}</bdi>
                  ) : (
                    'ثبت نشده'
                  )
                ) : undefined
              }
              onClick={() => setSecretarySheetOpen(true)}
            />
            <SettingsRow
              icon={KeyRound}
              iconColor="bg-amber-500"
              title="رمز عبور ثابت"
              subtitle="ورود با رمز به‌جای کد پیامکی"
              value={authMe.data ? (authMe.data.is_static_password_enabled ? 'فعال' : 'غیرفعال') : undefined}
              onClick={() => openScreen('password')}
            />
          </SettingsSection>
          <SettingsSection footer="بیوگرافی، تخصص، عکس و اطلاعات مطب در صفحهٔ شما.">
            <SettingsRow icon={Pencil} iconColor="bg-sky-500" title="ویرایش اطلاعات صفحهٔ من" onClick={editProfile} />
          </SettingsSection>
        </div>
      );
    }
    if (id === 'storage') return <StorageScreen appVersion={appVersion} />;
    if (id === 'profileEdit') return <ProfileEditFrame />;
    const { Component } = SCREENS[id];
    return <Component onClose={closeScreen} onOpenDeskKit={() => openScreen('deskKit')} onOpen={openScreen} />;
  };

  return (
    <>
      {/* Telegram/Eitaa settings bar: icons 48dp at the screen edges, page colour at rest, white once content scrolls under it. */}
      <div
        data-app-bar=""
        className={classNames(
          'sticky top-0 z-40 flex h-14 items-center transition-colors duration-150',
          scrolled ? 'bg-white shadow-[0_1px_0_rgba(0,0,0,0.06)]' : 'bg-[#F2F2F2]',
        )}
      >
        {/* RTL: QR sits at the start (right) edge like Telegram's, the title opens next to it where a back button would be. */}
        <div className="flex w-12 shrink-0 items-center justify-center">
          {profileUrl && (
            <IconButton label="کد QR صفحهٔ من" onClick={() => openScreen('qr')}>
              <QrCode size={22} strokeWidth={1.8} aria-hidden />
            </IconButton>
          )}
        </div>
        <h1
          aria-hidden={!scrolled}
          className={classNames(
            'min-w-0 flex-1 truncate ps-1 text-[18px] font-semibold leading-7 text-[#222] transition-opacity duration-150',
            scrolled ? 'opacity-100' : 'opacity-0',
          )}
        >
          پروفایل
        </h1>
        <div className="flex items-center">
          {isLogin && (
            <NotificationBell
              className="relative flex h-12 w-12 items-center justify-center rounded-full text-[#222] active:bg-black/[0.06] [&>span]:!right-2 [&>span]:!top-2"
              icon={<Bell size={22} strokeWidth={1.8} aria-hidden />}
            />
          )}
          <IconButton label="گزینه‌های بیشتر" onClick={() => setMenuOpen(open => !open)}>
            <MoreVertical size={22} strokeWidth={1.8} aria-hidden />
          </IconButton>
        </div>
      </div>

      {menuOpen && (
        <>
          <button type="button" aria-label="بستن" className="fixed inset-0 z-50" onClick={() => setMenuOpen(false)} />
          <div className="fixed left-2 top-12 z-50 min-w-[220px] overflow-hidden rounded-[12px] bg-white py-1 shadow-[0_6px_24px_rgba(0,0,0,0.16)]">
            {[
              slug && { icon: ExternalLink, label: 'مشاهدهٔ صفحهٔ من', onClick: () => router.push(`/dr/${slug}`) },
              profileUrl && {
                icon: Share2,
                label: 'اشتراک‌گذاری صفحهٔ من',
                onClick: () => share({ title: fullName, text: fullName, url: profileUrl }),
              },
              {
                icon: LogOut,
                label: 'خروج از حساب',
                onClick: () => {
                  logout();
                  router.replace('/');
                },
              },
            ]
              .filter((item): item is { icon: LucideIcon; label: string; onClick: () => void } => !!item)
              .map(({ icon: Icon, label, onClick }) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onClick();
                  }}
                  className="flex h-11 w-full items-center gap-3 px-4 text-start text-[15px] text-[#222] active:bg-black/[0.06]"
                >
                  <Icon size={18} strokeWidth={2} className="text-[#6d7883]" aria-hidden />
                  {label}
                </button>
              ))}
          </div>
        </>
      )}

      {pickedImage && <AvatarCropSheet file={pickedImage} onCancel={() => setPickedImage(null)} onDone={submitAvatar} />}

      <DsDrawer open={avatarMenuOpen} onOpenChange={setAvatarMenuOpen} title="عکس پروفایل" description="گزینه‌های عکس پروفایل">
        <ul className="pb-6">
          {[
            hasPhoto && { icon: ImageIcon, label: 'مشاهده عکس', onClick: () => setPhotoOpen(true) },
            { icon: Camera, label: 'ویرایش عکس', onClick: () => avatarInput.current?.click() },
            { icon: Pencil, label: 'ویرایش اطلاعات پروفایل', onClick: editProfile },
          ]
            .filter((item): item is { icon: LucideIcon; label: string; onClick: () => void } => !!item)
            .map(({ icon: Icon, label, onClick }, index, all) => (
              <li key={label}>
                <button
                  type="button"
                  onClick={() => {
                    setAvatarMenuOpen(false);
                    onClick();
                  }}
                  className={classNames(
                    'flex w-full items-center gap-3 px-5 py-3.5 text-start active:bg-black/[0.04]',
                    index < all.length - 1 && 'border-b border-slate-100',
                  )}
                >
                  <Icon size={20} strokeWidth={1.9} className="text-[#6d7883]" aria-hidden />
                  <span className="min-w-0 flex-1 text-[15px] text-[#222]">{label}</span>
                </button>
              </li>
            ))}
        </ul>
      </DsDrawer>

      <SecretaryNumberSheet open={secretarySheetOpen} onOpenChange={setSecretarySheetOpen} current={secretaryNumber.data ?? ''} />

      <DoctorAvatarLightbox
        src={fullPhotoUrl}
        visible={photoOpen}
        onClose={() => setPhotoOpen(false)}
        displayName={fullName}
        onEdit={() => avatarInput.current?.click()}
      />

      <div className={classNames('min-h-[100dvh]', SETTINGS_PAGE_BG)}>
        <div className="mx-auto flex w-full max-w-lg select-none flex-col gap-3 px-3 pb-4 pt-2">
          <div className="-mb-1 flex flex-col items-center">
            <input
              ref={avatarInput}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={event => {
                pickAvatar(event.target.files?.[0]);
                event.target.value = '';
              }}
            />
            <div className="relative flex">
              {hasPro && (
                <div className="pointer-events-none absolute -inset-x-16 -inset-y-4">
                  <SparkField count={7} clear={46} />
                </div>
              )}
              <button type="button" onClick={() => setAvatarMenuOpen(true)} className="relative" aria-label="گزینه‌های عکس پروفایل">
                <Avatar src={avatarPreview ?? user.image ?? ''} name={fullName} width={84} height={84} alt={fullName} />
                <span className="absolute -bottom-0.5 -right-0.5 flex h-8 w-8 items-center justify-center rounded-full border-[3px] border-[#F2F2F2] bg-primary text-white">
                  <Camera size={15} strokeWidth={2.2} aria-hidden />
                </span>
              </button>
            </div>
            {/* Like Telegram Premium's star after the name: the Pro mark sits next to the name and opens the Pro page. */}
            <div className="mt-3 flex items-center gap-1.5">
              <button type="button" onClick={() => openScreen('account')} className="active:opacity-70">
                <span className="text-[20px] font-semibold leading-8 text-[#222]">{fullName}</span>
              </button>
              {hasPro && (
                <button
                  type="button"
                  onClick={() => openScreen('plus')}
                  aria-label="اشتراک پرو"
                  className="flex h-7 items-center active:opacity-70"
                >
                  <ProNameBadge />
                </button>
              )}
            </div>
            {loginMobile && (
              <button type="button" onClick={() => openScreen('account')} className="active:opacity-70">
                <span dir="ltr" className="text-[13px] leading-5 text-[#8a8a8a]">
                  {formatMobile(loginMobile)}
                </span>
              </button>
            )}
          </div>

          {/* a secretary's profile has none of the doctor's own settings: account, payment, chat tools, patient menu */}
          {!acting && (
            <>
              {/* Like Telegram Premium: its own card above the settings, for everyone — members open it, others are invited. */}
              <SettingsSection dividers={false}>
                <SettingsRow
                  icon={UserRound}
                  iconColor="bg-blue-500"
                  title="حساب کاربری"
                  subtitle="ویرایش اطلاعات پروفایل و شماره موبایل ورود"
                  onClick={() => openScreen('account')}
                />
                <SettingsRow
                  icon={Bell}
                  iconColor="bg-red-500"
                  title="اعلان‌ها و پیامک‌ها"
                  subtitle={isApp ? 'اعلان گوشی و پیامک نوبت‌ها برای بیمار، منشی و شما' : 'پیامک نوبت‌ها و گفت‌وگو برای بیمار، منشی و شما'}
                  onClick={() => openScreen('notifications')}
                />
                <SettingsRow
                  icon={KeyRound}
                  iconColor="bg-green-500"
                  title="حریم خصوصی و امنیت"
                  subtitle="ورود با رمز ثابت و تأیید دومرحله‌ای گفت‌وگو"
                  onClick={() => openScreen('security')}
                />
                {secretaryFeature && (
                  <SettingsRow
                    icon={UserRoundCog}
                    iconColor="bg-teal-500"
                    title="منشی‌ها"
                    subtitle="ورود منشی با شمارهٔ خودش، بدون دسترسی به امور مالی"
                    onClick={() => openScreen('secretaries')}
                  />
                )}
                {isApp && (
                  <SettingsRow
                    icon={PieChart}
                    iconColor="bg-indigo-500"
                    title="داده‌ها و ذخیره‌سازی"
                    subtitle="حافظهٔ موقت اپ و پاک کردن آن"
                    onClick={() => openScreen('storage')}
                  />
                )}
                <SettingsRow
                  icon={Wallet}
                  iconColor="bg-violet-500"
                  title="تنظیمات پرداخت"
                  subtitle="حساب بانکی و تسویهٔ خودکار"
                  onClick={() => openScreen('payment')}
                />
              </SettingsSection>

              {/* Pro: a plain row of its own between the first and the second section. */}
              {hasPro && (
                <SettingsSection dividers={false}>
                  <SettingsRow
                    icon={ProLogoIcon}
                    iconColor="bg-transparent"
                    title="اشتراک پرو"
                    subtitle="مشاهده اشتراک و امکانات پرو"
                    onClick={() => openScreen('plus')}
                  />
                </SettingsSection>
              )}

              <SettingsSection title="ابزارهای ویزیت" dividers={false}>
                <SettingsRow
                  icon={MessagesSquare}
                  iconColor="bg-teal-500"
                  title="گفت‌وگو"
                  subtitle="تماس امن، پاسخ‌های سریع و تنظیمات بستن گفت‌وگو"
                  onClick={() => openScreen('chat')}
                />
                {showPrescription && (
                  <SettingsRow
                    icon={FilePen}
                    iconColor="bg-cyan-600"
                    title="نسخهٔ الکترونیک"
                    subtitle="احراز تأمین اجتماعی و بیمه سلامت"
                    onClick={() => openScreen('prescription')}
                  />
                )}
              </SettingsSection>

              {/* Doctors get sick too (owner, 2026-10-14): the patient pages, same as the patient profile menu. */}
              <SettingsSection title="امکانات بیمار" dividers={false}>
                <SettingsRow
                  icon={CalendarDays}
                  iconColor="bg-blue-500"
                  title="نوبت‌های من"
                  subtitle="نوبت‌هایی که برای خودتان گرفته‌اید"
                  onClick={() => router.push('/patient/appointments?referrer=profile')}
                />
                <SettingsRow
                  icon={UserRoundPlus}
                  iconColor="bg-green-500"
                  title="کاربران زیرمجموعه"
                  subtitle="نوبت گرفتن برای خانواده و اطرافیان"
                  onClick={() => router.push('/patient/subuser?referrer=profile')}
                />
                {customize.bookMark && (
                  <SettingsRow
                    icon={Heart}
                    iconColor="bg-rose-500"
                    title="لیست پزشکان من"
                    subtitle="پزشکانی که ذخیره کرده‌اید"
                    onClick={() => router.push('/patient/bookmarks?referrer=profile')}
                  />
                )}
                <SettingsRow
                  icon={MessageSquareText}
                  iconColor="bg-amber-500"
                  title="نظرات من"
                  subtitle="نظرهایی که برای پزشکان ثبت کرده‌اید"
                  onClick={() => router.push('/patient/reviews?referrer=profile')}
                />
              </SettingsSection>
            </>
          )}

          <SettingsSection title="راهنمایی" dividers={false}>
            {customize.showSupport && (
              <SettingsRow
                icon={Headphones}
                iconColor="bg-orange-500"
                title="ارتباط با پشتیبانی"
                onClick={() => location.assign(supportLink)}
              />
            )}
            <SettingsRow icon={HelpCircle} iconColor="bg-sky-500" title="پرسش‌های متداول" onClick={() => router.push('/faq')} />
            {!acting && (
              <SettingsRow
                icon={FileText}
                iconColor="bg-slate-500"
                title="قوانین پذیرش۲۴ برای پزشکان"
                onClick={() => openScreen('rules')}
              />
            )}
            <SettingsRow
              icon={ShieldCheck}
              iconColor="bg-green-500"
              title="سیاست حریم خصوصی"
              onClick={() => router.push('/privacy-policy/')}
            />
          </SettingsSection>

          {/* API keys are a Pro feature: the row is there only for a doctor who has Pro running. */}
          {!acting && ((isApp && (customize.showShareApp || !!getRatingAppLink)) || hasPro) && (
            <SettingsSection dividers={false}>
              {isApp && customize.showShareApp && (
                <SettingsRow
                  icon={Users}
                  iconColor="bg-violet-500"
                  title="معرفی پذیرش۲۴ به همکاران"
                  subtitle="ارسال لینک اپ برای پزشکان دیگر"
                  onClick={() => share({ url: 'https://www.paziresh24.com/app' })}
                />
              )}
              {hasPro && (
                <SettingsRow
                  icon={Code2}
                  iconColor="bg-slate-600"
                  title="کلید API"
                  subtitle="اتصال نرم‌افزار خودتان به پذیرش۲۴"
                  onClick={() => openScreen('apiKey')}
                />
              )}
              {isApp && !!getRatingAppLink && (
                <SettingsRow
                  icon={Star}
                  iconColor="bg-amber-500"
                  title="امتیاز به برنامه"
                  subtitle="نظرتان دربارهٔ اپ پذیرش۲۴"
                  onClick={() => location.assign(getRatingAppLink as string)}
                />
              )}
            </SettingsSection>
          )}

          {appVersion && <p className="pt-2 text-center text-[12px] leading-5 text-[#8a8a8a]">پذیرش۲۴ برای اندروید {appVersion}</p>}
        </div>
      </div>

      {screen && (
        <SubScreen key={screen} title={SCREENS[screen].title} onBack={closeScreen}>
          {renderScreen(screen)}
        </SubScreen>
      )}
    </>
  );
};

export default DoctorProfileSettings;
