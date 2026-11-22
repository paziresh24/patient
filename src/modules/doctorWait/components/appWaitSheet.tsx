import { useSearch } from '@/common/apis/services/search/search';
import Avatar from '@/common/components/atom/avatar';
import Button from '@/common/components/atom/button';
import Modal from '@/common/components/atom/modal';
import Text from '@/common/components/atom/text';
import { isNewAppShell } from '@/common/utils/newAppShell';
import { useRouter } from 'next/router';
import { useEffect, useMemo, useState } from 'react';
import { clearPendingWait, peekPendingWait, useDoctorWaitSheet, type WaitDoctor } from '../pending';
import { sendWaitEvent, useDoctorWait } from '../useDoctorWait';

const plain = (html?: string) => (html ?? '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();

/**
 * The app's first screen after the website asked it to: the website left the doctor on this phone
 * (shared storage), so the app offers to turn the wait on here, and shows similar doctors who have turns now.
 * Mounted once in the app; shows at most once per ask.
 */
export const AppWaitSheet = () => {
  const [doctor, setDoctor] = useState<WaitDoctor | null>(null);
  const setSheetOpen = useDoctorWaitSheet(state => state.setOpen);
  useEffect(() => {
    if (!isNewAppShell()) return;
    const pending = peekPendingWait();
    if (!pending) return;
    setDoctor(pending);
    setSheetOpen(true);
    sendWaitEvent('app_sheet_shown', { slug: pending.slug });
  }, [setSheetOpen]);

  if (!doctor) return null;
  const close = (reason: string) => {
    sendWaitEvent('app_sheet_closed', { slug: doctor.slug, reason });
    clearPendingWait();
    setSheetOpen(false);
    setDoctor(null);
  };
  return <AppWaitSheetBody doctor={doctor} onClose={close} />;
};

const AppWaitSheetBody = ({ doctor, onClose }: { doctor: WaitDoctor; onClose: (reason: string) => void }) => {
  const router = useRouter();
  const wait = useDoctorWait(doctor.slug, doctor.name);
  const search = useSearch(doctor.similar[0] ?? { route: 'ir', query: {} }, { enabled: doctor.similar.length > 0 });
  const similar = useMemo(
    () =>
      ((search.data?.search?.result ?? []) as any[])
        .filter(hit => !hit?.is_bulk && hit?.url && !decodeURI(hit.url).includes(doctor.slug))
        .slice(0, 3),
    [search.data, doctor.slug],
  );

  return (
    <Modal name="doctor-wait-app" title="" fullScreen isOpen onClose={() => onClose('dismiss')} bodyClassName="px-4 pb-6">
      <div className="flex items-center gap-3">
        <Avatar src={doctor.image ?? ''} width={48} height={48} alt={doctor.name} />
        <div>
          <Text fontWeight="bold" className="block">
            دکتر {doctor.name.replace(/^دکتر\s+/, '')}
          </Text>
          {doctor.expertise && (
            <Text fontSize="sm" className="text-slate-500">
              {doctor.expertise}
            </Text>
          )}
        </div>
      </div>
      <Text as="p" fontSize="lg" fontWeight="extraBold" className="mt-5">
        هر وقت نوبت داد، خبرتان کنیم؟
      </Text>
      <Button
        block
        className="mt-3"
        loading={wait.busy}
        onClick={() => void wait.start().then(ok => ok && onClose('subscribed'))}
      >
        خبرم کنید
      </Button>

      {similar.length > 0 && (
        <div className="mt-6 pt-5 border-t border-slate-100">
          <Text fontWeight="bold" className="block">
            یا از پزشکان مشابه زودتر نوبت بگیرید
          </Text>
          <ul className="mt-2 divide-y divide-slate-100">
            {similar.map(hit => {
              const earliest = plain(hit.actions?.find((a: any) => a?.top_title)?.top_title);
              return (
                <li key={hit.url} className="flex items-center gap-3 py-3">
                  <Avatar src={hit.image ?? ''} width={44} height={44} alt={hit.title ?? hit.display_name ?? ''} />
                  <div className="flex-1 min-w-0">
                    <Text fontSize="sm" fontWeight="bold" className="block truncate">
                      دکتر {hit.title ?? hit.display_name}
                    </Text>
                    <Text fontSize="xs" className="block text-slate-500 truncate">
                      {hit.display_expertise}
                    </Text>
                    {earliest && (
                      <Text fontSize="xs" fontWeight="bold" className="block text-green-600">
                        {earliest.replace('اولین نوبت:', 'زودترین نوبت:')}
                      </Text>
                    )}
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      sendWaitEvent('similar_click', { slug: doctor.slug, to: hit.url });
                      onClose('similar');
                      void router.push(hit.url);
                    }}
                  >
                    دریافت نوبت
                  </Button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </Modal>
  );
};

export default AppWaitSheet;
