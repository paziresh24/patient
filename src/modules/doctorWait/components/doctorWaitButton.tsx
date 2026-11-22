import Button from '@/common/components/atom/button';
import Modal from '@/common/components/atom/modal';
import Text from '@/common/components/atom/text';
import BellIcon from '@/common/components/icons/bell';
import BellCheckIcon from '@/common/components/icons/bellCheck';
import Switch from '@/common/components/atom/switch';
import classNames from '@/common/utils/classNames';
import { APP_STORES } from '@/modules/appDownload/constants/stores';
import { useRouter } from 'next/router';
import { useEffect, useRef, useState } from 'react';
import { appInstalled, appIntentUrl, goTo } from '../appLink';
import { clearPendingWait, savePendingWait, useDoctorWaitSheet, waitPlatform, type WaitDoctor, type WaitPlatform } from '../pending';
import { sendWaitEvent, useDoctorWait } from '../useDoctorWait';

const doctorTitle = (name: string) => `دکتر ${name.replace(/^دکتر\s+/, '').trim()}`;

/** Takes `wait` off the address once it has done its job, so Back or a reload does not do it again. */
const useDropWaitParam = () => {
  const router = useRouter();
  return () => {
    const { wait: _wait, ...query } = router.query;
    void router.replace({ pathname: router.pathname, query }, undefined, { shallow: true, scroll: false });
  };
};

/** An Android in-app browser (WebView) cannot follow an intent link; only Chrome-like browsers try the app. */
const canOpenApp = () => typeof navigator !== 'undefined' && !/; wv\)/.test(navigator.userAgent);

/**
 * «وقتی نوبت داد خبرم کنید» under a doctor (a Paziresh24 member) who has no in-person booking now.
 * Only the app can tell the patient (notifications live there). On an Android phone's browser: if the app
 * is on the phone it opens this profile in the app and starts the wait there; if not, it invites to install
 * and leaves the doctor on the phone for the app's first open. Computers and iPhones see nothing.
 */
export const DoctorWaitButton = ({ doctor }: { doctor: WaitDoctor }) => {
  const [platform, setPlatform] = useState<WaitPlatform | null>(null);
  useEffect(() => setPlatform(waitPlatform()), []);

  useEffect(() => {
    if (platform === 'app' || platform === 'android') sendWaitEvent('shown', { slug: doctor.slug, platform });
  }, [platform, doctor.slug]);

  if (platform === 'app') return <AppWait doctor={doctor} />;
  if (platform === 'android') return <WebWait doctor={doctor} />;
  return null;
};

const WaitButton = ({ onClick, loading }: { onClick: () => void; loading?: boolean }) => (
  <Button block variant="secondary" loading={loading} icon={<BellIcon className="w-5 h-5" />} onClick={onClick}>
    وقتی نوبت داد خبرم کنید
  </Button>
);

/** Inside the app: one row with a switch — on means we tell the patient when the doctor opens booking. */
const AppWait = ({ doctor }: { doctor: WaitDoctor }) => {
  const wait = useDoctorWait(doctor.slug, doctor.name);
  const toggle = (on: boolean, via = 'app') => {
    if (on) {
      sendWaitEvent('click', { slug: doctor.slug, platform: via });
      void wait.start().then(ok => ok && clearPendingWait());
    } else void wait.stop();
  };

  // Opened from the website's button (`?wait=1`): start the wait once, as if the switch was turned on here.
  const router = useRouter();
  const dropWaitParam = useDropWaitParam();
  const autoStarted = useRef(false);
  useEffect(() => {
    if (autoStarted.current || router.query.wait !== '1' || wait.isLoading) return;
    autoStarted.current = true;
    dropWaitParam();
    if (!wait.isWaiting) toggle(true, 'app_from_site');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router.query.wait, wait.isLoading, wait.isWaiting]);

  return (
    <div
      className={classNames(
        'flex items-center gap-3 p-3 rounded-2xl border transition-colors',
        wait.isWaiting ? 'border-primary/20 bg-primary/5' : 'border-slate-200 bg-white',
      )}
    >
      <span
        className={classNames(
          'flex items-center justify-center w-10 h-10 rounded-full shrink-0',
          wait.isWaiting ? 'bg-primary text-white' : 'bg-slate-100 text-slate-600',
        )}
      >
        {wait.isWaiting ? <BellCheckIcon className="w-5 h-5" /> : <BellIcon className="w-5 h-5" />}
      </span>
      <Text fontSize="sm" fontWeight="semiBold" className="flex-1">
        {wait.isWaiting ? 'وقتی نوبت داد، خبرتان می‌کنیم' : 'وقتی نوبت داد خبرم کنید'}
      </Text>
      <Switch
        aria-label="وقتی نوبت داد خبرم کنید"
        checked={wait.isWaiting}
        disabled={wait.busy || wait.isLoading}
        onChange={e => toggle(e.target.checked)}
      />
    </div>
  );
};

const WebWait = ({ doctor }: { doctor: WaitDoctor }) => {
  const [open, setOpenState] = useState(false);
  const setSheetOpen = useDoctorWaitSheet(state => state.setOpen);
  const setOpen = (value: boolean) => {
    setOpenState(value);
    setSheetOpen(value);
  };
  const invite = () => {
    savePendingWait(doctor);
    setOpen(true);
  };
  const begin = async () => {
    const installed = await appInstalled();
    sendWaitEvent('click', { slug: doctor.slug, platform: 'android', app_installed: installed });
    if (installed === false || (installed === null && !canOpenApp())) return invite();
    // The app is here (or Chrome cannot tell): open this profile in it and start the wait there.
    // Without the app, Chrome comes back to this page with ?wait=install, which opens the invite.
    const back = new URL(window.location.href);
    back.searchParams.set('wait', 'install');
    goTo(appIntentUrl(`/dr/${encodeURIComponent(doctor.slug)}/?wait=1`, back.toString()));
  };

  // Back from an intent link that found no app.
  const router = useRouter();
  const dropWaitParam = useDropWaitParam();
  const invited = useRef(false);
  useEffect(() => {
    if (invited.current || router.query.wait !== 'install') return;
    invited.current = true;
    dropWaitParam();
    sendWaitEvent('click', { slug: doctor.slug, platform: 'android', app_installed: false, via: 'intent_fallback' });
    invite();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router.query.wait]);

  return (
    <>
      <WaitButton onClick={() => void begin()} />
      <Modal name="doctor-wait" title="خبرش را در اپ می‌دهیم" noHeader isOpen={open} onClose={() => setOpen(false)} bodyClassName="px-4 pt-2 pb-5">
        <InstallInvite doctor={doctor} onLater={() => setOpen(false)} />
      </Modal>
    </>
  );
};

const Hero = () => (
  <span className="flex items-center justify-center mx-auto mb-3 rounded-full w-14 h-14 bg-primary/10 text-primary">
    <BellIcon className="w-7 h-7" />
  </span>
);

const InstallInvite = ({ doctor, onLater }: { doctor: WaitDoctor; onLater: () => void }) => {
  const [stores, setStores] = useState(false);
  return (
    <div className="flex flex-col items-center text-center">
      <Hero />
      <Text as="h2" fontSize="lg" fontWeight="bold">
        خبرش را در اپ می‌دهیم
      </Text>
      <Text fontSize="sm" className="mt-1 text-slate-500 leading-7">
        اپ پذیرش۲۴ را نصب کنید تا هر وقت {doctorTitle(doctor.name)} نوبت داد، روی گوشی‌تان ببینید.
      </Text>
      {stores ? (
        <ul className="flex flex-col w-full gap-2 mt-5">
          {APP_STORES.map(store => (
            <li key={store.id}>
              <a
                href={store.href}
                className="flex items-center gap-3 w-full h-12 px-4 rounded-lg border border-slate-200 text-sm font-medium text-slate-800"
                onClick={() => sendWaitEvent('install_click', { slug: doctor.slug, store: store.id })}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={store.icon} alt="" className="w-7 h-7 rounded-md object-contain" />
                {store.label}
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <Button
          block
          className="mt-5"
          onClick={() => {
            sendWaitEvent('install_stores', { slug: doctor.slug });
            setStores(true);
          }}
        >
          نصب اپ پذیرش۲۴
        </Button>
      )}
      <Button block variant="text" className="mt-1 !text-slate-500" onClick={onLater}>
        فعلاً نه
      </Button>
    </div>
  );
};

export default DoctorWaitButton;
