import Button from '@/common/components/atom/button';
import Modal from '@/common/components/atom/modal';
import Text from '@/common/components/atom/text';
import BellIcon from '@/common/components/icons/bell';
import CheckIcon from '@/common/components/icons/check';
import { APP_STORES } from '@/modules/appDownload/constants/stores';
import { useRouter } from 'next/router';
import { useEffect, useRef, useState } from 'react';
import { clearPendingWait, savePendingWait, useDoctorWaitSheet, waitPlatform, type WaitDoctor, type WaitPlatform } from '../pending';
import { sendWaitEvent, useDoctorWait } from '../useDoctorWait';

const BAZAAR = APP_STORES.find(store => store.id === 'bazaar')!.href;
const doctorTitle = (name: string) => `دکتر ${name.replace(/^دکتر\s+/, '').trim()}`;

/**
 * «وقتی نوبت داد خبرم کنید» under a doctor (a Paziresh24 member) who has no online booking now.
 * Only the app can tell the patient (notifications live there): on an Android browser it invites to
 * install the app and leaves the doctor on the phone; on a computer it shows a code to open on the
 * phone; on an iPhone there is no app, so nothing is shown.
 */
export const DoctorWaitButton = ({ doctor }: { doctor: WaitDoctor }) => {
  const [platform, setPlatform] = useState<WaitPlatform | null>(null);
  useEffect(() => setPlatform(waitPlatform()), []);

  useEffect(() => {
    if (platform && platform !== 'ios') sendWaitEvent('shown', { slug: doctor.slug, platform });
  }, [platform, doctor.slug]);

  if (!platform || platform === 'ios') return null;
  if (platform === 'app') return <AppWait doctor={doctor} />;
  return <WebWait doctor={doctor} platform={platform} />;
};

const WaitButton = ({ onClick, loading }: { onClick: () => void; loading?: boolean }) => (
  <Button block variant="secondary" loading={loading} icon={<BellIcon className="w-5 h-5" />} onClick={onClick}>
    وقتی نوبت داد خبرم کنید
  </Button>
);

/** Opens once by itself when the page was reached from the computer's code (`?wait=1`). */
const useAutoStart = (start: () => void) => {
  const router = useRouter();
  const done = useRef(false);
  useEffect(() => {
    if (done.current || router.query.wait !== '1') return;
    done.current = true;
    start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router.query.wait]);
};

const AppWait = ({ doctor }: { doctor: WaitDoctor }) => {
  const wait = useDoctorWait(doctor.slug, doctor.name);
  const begin = () => {
    sendWaitEvent('click', { slug: doctor.slug, platform: 'app' });
    void wait.start().then(ok => ok && clearPendingWait());
  };
  useAutoStart(begin);

  if (wait.isWaiting) {
    return (
      <div className="flex items-center gap-3 p-3 rounded-lg border border-green-200 bg-green-50">
        <span className="flex items-center justify-center w-8 h-8 rounded-full bg-white text-green-600 shrink-0">
          <CheckIcon className="w-4 h-4" />
        </span>
        <Text fontSize="sm" fontWeight="semiBold" className="flex-1">
          وقتی نوبت داد، خبرتان می‌کنیم
        </Text>
        <Button size="sm" variant="text" className="!text-slate-500" loading={wait.busy} onClick={() => void wait.stop()}>
          دیگر خبر نده
        </Button>
      </div>
    );
  }
  return <WaitButton loading={wait.busy} onClick={begin} />;
};

const WebWait = ({ doctor, platform }: { doctor: WaitDoctor; platform: 'android' | 'desktop' }) => {
  const [open, setOpenState] = useState(false);
  const setSheetOpen = useDoctorWaitSheet(state => state.setOpen);
  const setOpen = (value: boolean) => {
    setOpenState(value);
    setSheetOpen(value);
  };
  const begin = () => {
    sendWaitEvent('click', { slug: doctor.slug, platform });
    if (platform === 'android') savePendingWait(doctor);
    setOpen(true);
  };
  useAutoStart(begin);

  return (
    <>
      <WaitButton onClick={begin} />
      <Modal name="doctor-wait" title="" isOpen={open} onClose={() => setOpen(false)} bodyClassName="px-4 pb-5">
        {platform === 'android' ? (
          <InstallInvite doctor={doctor} onLater={() => setOpen(false)} />
        ) : (
          <PhoneCode doctor={doctor} />
        )}
      </Modal>
    </>
  );
};

const Hero = () => (
  <span className="flex items-center justify-center mx-auto mb-3 rounded-full w-14 h-14 bg-primary/10 text-primary">
    <BellIcon className="w-7 h-7" />
  </span>
);

const InstallInvite = ({ doctor, onLater }: { doctor: WaitDoctor; onLater: () => void }) => (
  <div className="flex flex-col items-center text-center">
    <Hero />
    <Text as="h2" fontSize="lg" fontWeight="bold">
      خبرش را در اپ می‌دهیم
    </Text>
    <Text fontSize="sm" className="mt-1 text-slate-500 leading-7">
      اپ پذیرش۲۴ را نصب کنید تا هر وقت {doctorTitle(doctor.name)} نوبت داد، روی گوشی‌تان ببینید.
    </Text>
    <Button
      block
      className="mt-5"
      onClick={() => {
        sendWaitEvent('install_click', { slug: doctor.slug, store: 'bazaar' });
        window.location.href = BAZAAR;
      }}
    >
      نصب اپ پذیرش۲۴
    </Button>
    <Button block variant="text" className="mt-1 !text-slate-500" onClick={onLater}>
      فعلاً نه
    </Button>
    <a
      href="/app/"
      className="mt-1 text-xs text-slate-400"
      onClick={() => sendWaitEvent('install_click', { slug: doctor.slug, store: 'other' })}
    >
      نصب از راه دیگر
    </a>
  </div>
);

/** On a computer: the same profile opens on the phone with `?wait=1`, which starts the ask there. */
const PhoneCode = ({ doctor }: { doctor: WaitDoctor }) => {
  const [src, setSrc] = useState('');
  useEffect(() => {
    const url = `https://www.paziresh24.com/dr/${encodeURIComponent(doctor.slug)}/?wait=1`;
    void import('qrcode').then(qr => qr.toDataURL(url, { margin: 1, width: 360 }).then(setSrc));
  }, [doctor.slug]);
  return (
    <div className="flex flex-col items-center text-center">
      <Text as="h2" fontSize="lg" fontWeight="bold">
        روی گوشی اندرویدتان باز کنید
      </Text>
      <Text fontSize="sm" className="mt-1 text-slate-500 leading-7">
        این کد را با دوربین گوشی بگیرید. هر وقت {doctorTitle(doctor.name)} نوبت داد، در اپ پذیرش۲۴ خبرتان می‌کنیم.
      </Text>
      <div className="mt-4 w-48 h-48 rounded-lg bg-slate-50">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {src && <img src={src} alt="کد باز کردن این صفحه روی گوشی" className="w-48 h-48" />}
      </div>
    </div>
  );
};

export default DoctorWaitButton;
