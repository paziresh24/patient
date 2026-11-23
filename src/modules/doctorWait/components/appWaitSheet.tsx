import { ServerStateKeysEnum } from '@/common/apis/serverStateKeysEnum';
import { samanDoctorAvailabilityStatus } from '@/common/apis/services/booking/samanDoctorAvailabilityStatus';
import { useSearch } from '@/common/apis/services/search/search';
import Avatar from '@/common/components/atom/avatar';
import Button from '@/common/components/atom/button';
import Modal from '@/common/components/atom/modal';
import Skeleton from '@/common/components/atom/skeleton';
import Text from '@/common/components/atom/text';
import BellIcon from '@/common/components/icons/bell';
import CheckIcon from '@/common/components/icons/check';
import { ChevronIcon } from '@/common/components/icons/chevron';
import { isNewAppShell } from '@/common/utils/newAppShell';
import { useQueries } from '@tanstack/react-query';
import { useRouter } from 'next/router';
import { useEffect, useMemo, useState } from 'react';
import { clearPendingWait, peekPendingWait, useDoctorWaitSheet, type WaitDoctor, type WaitSearch } from '../pending';
import { sendWaitEvent, useDoctorWait } from '../useDoctorWait';

const plain = (html?: string) => (html ?? '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
const doctorTitle = (name: string) => `دکتر ${name.replace(/^دکتر\s+/, '').trim()}`;
const NO_SEARCH: WaitSearch = { route: 'ir', query: {} };

/**
 * The app's first screen after the website asked it to: the website left the doctor on this phone
 * (shared storage), so the app offers to turn the wait on here, and shows doctors who have turns now.
 * Mounted once in the app; shows at most once per ask.
 */
export const AppWaitSheet = () => {
  const [doctor, setDoctor] = useState<WaitDoctor | null>(null);
  const setSheetOpen = useDoctorWaitSheet(state => state.setOpen);
  useEffect(() => {
    if (!isNewAppShell()) return;
    // the site opened a profile here to start the wait itself (?wait=1): that page does it, not this sheet
    if (/[?&]wait=1(&|$)/.test(window.location.search)) return void clearPendingWait();
    const pending = peekPendingWait();
    if (!pending) return;
    // one showing per ask: leaving the page any way at all must not bring it back
    clearPendingWait();
    setDoctor(pending);
    setSheetOpen(true);
    sendWaitEvent('app_sheet_shown', { slug: pending.slug });
  }, [setSheetOpen]);

  if (!doctor) return null;
  const close = (reason: string) => {
    sendWaitEvent('app_sheet_closed', { slug: doctor.slug, reason });
    setSheetOpen(false);
    setDoctor(null);
  };
  return <AppWaitSheetBody doctor={doctor} onClose={close} />;
};

type Hit = { url: string; slug: string; title: string; image?: string; expertise?: string; note?: string };

const CANDIDATES = 6;
const SHOWN = 3;
const slugOf = (url: string) => decodeURIComponent(url.match(/\/dr\/([^/?#]+)/)?.[1] ?? '');

/**
 * Doctors to book sooner: same city + same specialty with in-person turns (in-person visits only, owner
 * 2026-11-22). Search's own «اولین نوبت» line can be stale, so each candidate is confirmed with Saman (the
 * profile's own source) and only doctors whose in-person turns can really be booked are shown.
 */
const useSoonerDoctors = (doctor: WaitDoctor) => {
  const local = doctor.similar[0];
  const localSearch = useSearch(local ?? NO_SEARCH, { enabled: !!local });
  const candidates = useMemo(
    () =>
      ((localSearch.data?.search?.result ?? []) as any[])
        .filter(hit => !hit?.is_bulk && hit?.url && slugOf(hit.url) && slugOf(hit.url) !== doctor.slug)
        .map(hit => ({ hit, act: (hit.actions ?? []).find((a: any) => a?.title?.includes('نوبت') && a?.top_title) }))
        .filter(({ act }) => act)
        .slice(0, CANDIDATES)
        .map(({ hit, act }) => ({
          url: hit.url,
          slug: slugOf(hit.url),
          title: hit.title ?? hit.display_name ?? '',
          image: hit.image,
          expertise: hit.display_expertise,
          note: plain(act.top_title),
        })),
    [localSearch.data, doctor.slug],
  );
  const bookable = useBookable(candidates);
  return { hits: bookable.hits, loading: !!local && (!localSearch.isFetched || !bookable.done) };
};

/** Keeps the candidates Saman says can be booked in person now. */
const useBookable = (candidates: Hit[]) => {
  const answers = useQueries({
    queries: candidates.map(hit => ({
      queryKey: [ServerStateKeysEnum.SamanDoctorAvailabilityStatus, hit.slug],
      queryFn: () => samanDoctorAvailabilityStatus(hit.slug),
      staleTime: 60_000,
      retry: false,
    })),
  });
  const done = answers.every(a => a.isFetched);
  const hits = candidates
    .filter((_, i) => answers[i]?.data?.in_person_availability?.booking_available)
    .slice(0, SHOWN);
  return { hits, done };
};

const AppWaitSheetBody = ({ doctor, onClose }: { doctor: WaitDoctor; onClose: (reason: string) => void }) => {
  const router = useRouter();
  const wait = useDoctorWait(doctor.slug, doctor.name);
  const sooner = useSoonerDoctors(doctor);
  const [loginOpen, setLoginOpen] = useState(false);
  const [done, setDone] = useState(false);

  const subscribe = () => {
    sendWaitEvent('click', { slug: doctor.slug, platform: 'app_sheet' });
    void wait.start({ onLogin: setLoginOpen }).then(ok => ok && setDone(true));
  };

  return (
    <Modal
      name="doctor-wait-app"
      title={doctorTitle(doctor.name)}
      noHeader
      isOpen={!loginOpen}
      onClose={() => onClose(done ? 'done' : 'dismiss')}
      bodyClassName="px-4 pt-2"
    >
      {done ? (
        <div className="flex flex-col items-center text-center">
          <span className="flex items-center justify-center w-16 h-16 rounded-full bg-green-50 text-green-600">
            <CheckIcon className="w-8 h-8" />
          </span>
          <Text as="p" fontSize="lg" fontWeight="bold" className="mt-3 leading-8 text-balance">
            وقتی {doctorTitle(doctor.name)} نوبت داد، خبرتان می‌کنیم
          </Text>
        </div>
      ) : (
        <div className="flex flex-col items-center text-center">
          <span className="relative">
            <Avatar src={doctor.image ?? ''} width={72} height={72} alt={doctor.name} className="ring-4 ring-slate-50" />
            <span className="absolute -bottom-1 -left-1 flex items-center justify-center w-7 h-7 rounded-full bg-primary text-white ring-[3px] ring-white">
              <BellIcon className="w-4 h-4" />
            </span>
          </span>
          <Text fontWeight="bold" className="block mt-3">
            {doctorTitle(doctor.name)}
          </Text>
          {doctor.expertise && (
            <Text fontSize="sm" className="block text-slate-500">
              {doctor.expertise}
            </Text>
          )}
          <Text as="p" fontSize="lg" fontWeight="extraBold" className="mt-4">
            هر وقت نوبت داد، خبرتان کنیم؟
          </Text>
          <Button block className="mt-4 !h-12 !rounded-xl" loading={wait.busy} onClick={subscribe}>
            خبرم کنید
          </Button>
        </div>
      )}

      {(sooner.loading || sooner.hits.length > 0) && (
        <section className="mt-6">
          <Text fontWeight="bold" className="block">
            یا زودتر نوبت بگیرید
          </Text>
          <Text fontSize="xs" className="block mt-0.5 text-slate-500">
            {doctor.city ? `پزشکان هم‌تخصص در ${doctor.city}` : 'پزشکان هم‌تخصص با نوبت حضوری'}
          </Text>
          <ul className="flex flex-col gap-2 mt-3">
            {sooner.loading
              ? [0, 1].map(i => <Skeleton key={i} w="100%" h="4.5rem" rounded="lg" className="!rounded-2xl" />)
              : sooner.hits.map(hit => (
                  <li key={hit.url}>
                    <button
                      type="button"
                      className="press flex items-center w-full gap-3 p-3 text-right rounded-2xl bg-slate-50 active:bg-slate-100"
                      onClick={() => {
                        sendWaitEvent('similar_click', { slug: doctor.slug, to: hit.url });
                        onClose('similar');
                        void router.push(hit.url);
                      }}
                    >
                      <Avatar src={hit.image ?? ''} width={48} height={48} alt={hit.title} />
                      <span className="flex flex-col flex-1 min-w-0 gap-0.5">
                        <Text fontSize="sm" fontWeight="bold" className="block truncate">
                          {doctorTitle(hit.title)}
                        </Text>
                        {hit.expertise && (
                          <Text fontSize="xs" className="block truncate text-slate-500">
                            {hit.expertise}
                          </Text>
                        )}
                        {hit.note && (
                          <span className="self-start mt-1 px-2 py-0.5 rounded-full bg-green-50 text-green-700 text-[11px] font-semibold leading-5">
                            {hit.note}
                          </span>
                        )}
                      </span>
                      <ChevronIcon dir="left" className="shrink-0 text-slate-400" />
                    </button>
                  </li>
                ))}
          </ul>
        </section>
      )}

      {done && (
        <Button block variant="secondary" className="mt-5 !h-12 !rounded-xl" onClick={() => onClose('done')}>
          باشه
        </Button>
      )}
    </Modal>
  );
};

export default AppWaitSheet;
