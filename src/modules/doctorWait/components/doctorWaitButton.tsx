import Button from '@/common/components/atom/button';
import Modal from '@/common/components/atom/modal';
import Text from '@/common/components/atom/text';
import BellIcon from '@/common/components/icons/bell';
import CheckIcon from '@/common/components/icons/check';
import { APP_STORES } from '@/modules/appDownload/constants/stores';
import { useEffect, useState } from 'react';
import { clearPendingWait, savePendingWait, useDoctorWaitSheet, waitPlatform, type WaitDoctor, type WaitPlatform } from '../pending';
import { sendWaitEvent, useDoctorWait } from '../useDoctorWait';

const doctorTitle = (name: string) => `دکتر ${name.replace(/^دکتر\s+/, '').trim()}`;

/**
 * «وقتی نوبت داد خبرم کنید» under a doctor (a Paziresh24 member) who has no online booking now.
 * Only the app can tell the patient (notifications live there): on an Android phone's browser it invites
 * to install the app and leaves the doctor on the phone. Computers and iPhones see nothing (owner 2026-11-22).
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

const AppWait = ({ doctor }: { doctor: WaitDoctor }) => {
  const wait = useDoctorWait(doctor.slug, doctor.name);
  const begin = () => {
    sendWaitEvent('click', { slug: doctor.slug, platform: 'app' });
    void wait.start().then(ok => ok && clearPendingWait());
  };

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

const WebWait = ({ doctor }: { doctor: WaitDoctor }) => {
  const [open, setOpenState] = useState(false);
  const setSheetOpen = useDoctorWaitSheet(state => state.setOpen);
  const setOpen = (value: boolean) => {
    setOpenState(value);
    setSheetOpen(value);
  };
  const begin = () => {
    sendWaitEvent('click', { slug: doctor.slug, platform: 'android' });
    savePendingWait(doctor);
    setOpen(true);
  };

  return (
    <>
      <WaitButton onClick={begin} />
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
