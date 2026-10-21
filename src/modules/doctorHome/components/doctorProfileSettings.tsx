import { getDoctorMedicalCode } from '@/common/apis/services/doctor/getDoctorMedicalCode';
import Avatar from '@/common/components/atom/avatar';
import AppBar from '@/common/components/layouts/appBar';
import { SETTINGS_PAGE_BG, SettingsRow, SettingsSection } from '@/common/components/settings/settingsList';
import useCustomize from '@/common/hooks/useCustomize';
import usePwa from '@/common/hooks/usePwa';
import useShare from '@/common/hooks/useShare';
import classNames from '@/common/utils/classNames';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { useQuery } from '@tanstack/react-query';
import {
  Bell,
  Bookmark,
  CalendarDays,
  Camera,
  ExternalLink,
  FilePen,
  FileText,
  Headphones,
  HelpCircle,
  KeyRound,
  LogOut,
  type LucideIcon,
  MessageSquareText,
  MessagesSquare,
  MoreVertical,
  Pencil,
  Printer,
  QrCode,
  Share2,
  ShieldCheck,
  Smartphone,
  Star,
  UserRound,
  UserRoundPlus,
  Users,
} from 'lucide-react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/router';
import { ComponentType, ReactNode, useEffect, useRef, useState } from 'react';
import { useAuthMe } from '../apis/doctorAccount';
import { shouldShowPrescriptionInsuranceUi } from '../apis/prescriptionInsurances';
import { hasOnlineVisitCenter } from '../utils/centers';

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

type ScreenProps = { onClose: () => void; onOpenDeskKit?: () => void };

const SCREENS = {
  account: { title: 'حساب کاربری' },
  notifications: {
    title: 'اعلان‌ها',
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
  password: {
    title: 'رمز عبور ثابت',
    Component: dynamic(() => import('./profileSettings/StaticPasswordPanel')) as ComponentType<ScreenProps>,
  },
  prescription: {
    title: 'نسخهٔ الکترونیک',
    Component: dynamic(() => import('./profileSettings/PrescriptionInsurancePanel')) as ComponentType<ScreenProps>,
  },
  onlineChannels: {
    title: 'راه‌های ارتباطی ویزیت آنلاین',
    Component: dynamic(() => import('./profileSettings/OnlineChannelsPanel')) as ComponentType<ScreenProps>,
  },
  rules: {
    title: 'قوانین پذیرش۲۴ برای پزشکان',
    Component: dynamic(() => import('./profileSettings/DoctorRulesPanel')) as ComponentType<ScreenProps>,
  },
};
type ScreenId = keyof typeof SCREENS;
const isScreenId = (value: unknown): value is ScreenId => typeof value === 'string' && value in SCREENS;

const IconButton = ({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) => (
  <button
    type="button"
    aria-label={label}
    onClick={onClick}
    className="-m-2 flex h-10 w-10 items-center justify-center rounded-full text-[#222] active:bg-black/[0.06]"
  >
    {children}
  </button>
);

/** Telegram-style pushed screen with the app's shared AppBar; covers the bottom nav. */
const SubScreen = ({ title, onBack, children }: { title: string; onBack: () => void; children: ReactNode }) => (
  <div
    role="dialog"
    aria-modal="true"
    aria-label={title}
    className={classNames(
      'fixed inset-0 z-50 flex flex-col overflow-y-auto overscroll-contain animate-[profileScreenIn_220ms_cubic-bezier(0.2,0,0,1)]',
      SETTINGS_PAGE_BG,
    )}
  >
    <AppBar title={title} backButton onBackClick={onBack} notification={false} className={classNames('shrink-0 !shadow-none', SETTINGS_PAGE_BG)} />
    <div className="mx-auto flex w-full max-w-lg flex-1 flex-col px-3 pb-6 pt-1">{children}</div>
  </div>
);

export const DoctorProfileSettings = () => {
  const router = useRouter();
  const user = useUserInfoStore(state => state.info);
  const logout = useUserInfoStore(state => state.logout);
  const customize = useCustomize(state => state.customize);
  const { getRatingAppLink } = usePwa();
  const share = useShare();
  const [menuOpen, setMenuOpen] = useState(false);
  const [appVersion, setAppVersion] = useState<string | null>(null);
  // Screens opened from this page push a history entry; a screen opened from a shared URL doesn't.
  const pushedScreens = useRef(0);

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

  const fullName = `${user.name ?? ''} ${user.family ?? ''}`.trim();
  const slug = user.provider?.slug;
  const profileUrl = slug ? `https://www.paziresh24.com/dr/${slug}/` : null;
  const editProfile = () => router.push('/dashboard/profile');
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
              title={loginMobile || 'شماره موبایل'}
              subtitle="برای تغییر شماره موبایل بزنید"
              onClick={() => openScreen('mobile')}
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
          <SettingsSection footer="نام، عکس، تخصص و اطلاعات مطب در صفحهٔ شما.">
            <SettingsRow icon={Pencil} iconColor="bg-sky-500" title="ویرایش اطلاعات صفحهٔ من" onClick={editProfile} />
          </SettingsSection>
        </div>
      );
    }
    const { Component } = SCREENS[id];
    return <Component onClose={closeScreen} onOpenDeskKit={() => openScreen('deskKit')} />;
  };

  return (
    <>
      <AppBar
        title="پروفایل"
        actionButton={
          <>
            {profileUrl && (
              <IconButton label="کد QR صفحهٔ من" onClick={() => openScreen('qr')}>
                <QrCode size={22} strokeWidth={2} aria-hidden />
              </IconButton>
            )}
            <IconButton label="گزینه‌های بیشتر" onClick={() => setMenuOpen(open => !open)}>
              <MoreVertical size={22} strokeWidth={2} aria-hidden />
            </IconButton>
          </>
        }
      />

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
                  className="flex h-11 w-full items-center gap-3 px-4 text-start text-[14px] text-[#222] active:bg-black/[0.06]"
                >
                  <Icon size={18} strokeWidth={2} className="text-[#6d7883]" aria-hidden />
                  {label}
                </button>
              ))}
          </div>
        </>
      )}

      <div className="mx-auto flex w-full max-w-lg select-none flex-col gap-3 px-3 pb-36 pt-6">
        <div className="flex flex-col items-center pb-3">
          <button type="button" onClick={editProfile} className="relative" aria-label="تغییر عکس">
            <Avatar src={user.image ?? ''} name={fullName} width={80} height={80} alt={fullName} />
            <span className="absolute -bottom-1 -left-1 flex h-8 w-8 items-center justify-center rounded-full border-[3px] border-[#F0F0F0] bg-primary text-white">
              <Camera size={15} strokeWidth={2.2} aria-hidden />
            </span>
          </button>
          <p className="mt-2.5 text-[17px] font-medium leading-7 text-[#222]">{fullName}</p>
          {loginMobile && <p className="text-[12px] leading-5 text-[#8a8a8a]">{loginMobile}</p>}
        </div>

        <SettingsSection dividers={false}>
          <SettingsRow
            icon={UserRound}
            iconColor="bg-sky-500"
            title="حساب کاربری"
            subtitle="شماره موبایل، رمز عبور، ویرایش اطلاعات"
            onClick={() => openScreen('account')}
          />
          <SettingsRow
            icon={Bell}
            iconColor="bg-red-500"
            title="اعلان‌ها"
            subtitle="ساعت سکوت، دسته‌ها، پیامک خودکار نوبت"
            onClick={() => openScreen('notifications')}
          />
          {showPrescription && (
            <SettingsRow
              icon={FilePen}
              iconColor="bg-teal-500"
              title="نسخهٔ الکترونیک"
              subtitle="احراز تأمین اجتماعی و بیمه سلامت"
              onClick={() => openScreen('prescription')}
            />
          )}
          {hasOnlineVisitCenter(user) && (
            <SettingsRow
              icon={MessagesSquare}
              iconColor="bg-blue-500"
              title="راه‌های ارتباطی ویزیت آنلاین"
              subtitle="پیام‌رسان‌ها و تماس با بیمار"
              onClick={() => openScreen('onlineChannels')}
            />
          )}
          {profileUrl && (
            <SettingsRow
              icon={QrCode}
              iconColor="bg-slate-600"
              title="کد QR صفحهٔ من"
              subtitle="برای اسکن بیماران در مطب"
              onClick={() => openScreen('qr')}
            />
          )}
          {profileUrl && (
            <SettingsRow
              icon={Printer}
              iconColor="bg-orange-500"
              title="نسخهٔ چاپی برای مطب"
              subtitle="پوستر و کارت آمادهٔ چاپ با کد QR"
              onClick={() => openScreen('deskKit')}
            />
          )}
          {customize.showShareApp && (
            <SettingsRow
              icon={Users}
              iconColor="bg-violet-500"
              title="معرفی پذیرش۲۴ به همکاران"
              subtitle="ارسال لینک اپ برای پزشکان دیگر"
              onClick={() => share({ url: 'https://www.paziresh24.com/app' })}
            />
          )}
          {!!getRatingAppLink && (
            <SettingsRow
              icon={Star}
              iconColor="bg-amber-500"
              title="امتیاز به برنامه"
              subtitle="نظرتان دربارهٔ اپ پذیرش۲۴"
              onClick={() => location.assign(getRatingAppLink as string)}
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
              icon={Bookmark}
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

        <SettingsSection title="راهنمایی" dividers={false}>
          {customize.showSupport && (
            <SettingsRow
              icon={Headphones}
              iconColor="bg-orange-500"
              title="ارتباط با پشتیبانی"
              onClick={() => location.assign('https://support.paziresh24.com/')}
            />
          )}
          <SettingsRow icon={HelpCircle} iconColor="bg-sky-500" title="سوالات متداول" onClick={() => router.push('/faq')} />
          <SettingsRow
            icon={FileText}
            iconColor="bg-slate-500"
            title="قوانین پذیرش۲۴ برای پزشکان"
            onClick={() => openScreen('rules')}
          />
          <SettingsRow
            icon={ShieldCheck}
            iconColor="bg-green-500"
            title="حریم خصوصی"
            onClick={() => router.push('/privacy-policy/')}
          />
        </SettingsSection>

        {appVersion && (
          <p className="pt-2 text-center text-[12px] leading-5 text-[#8a8a8a]">پذیرش۲۴ برای اندروید {appVersion}</p>
        )}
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
